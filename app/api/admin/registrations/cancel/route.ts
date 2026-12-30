import { createAdminClient, createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import { SquareClient, SquareEnvironment } from "square";

const squareClient = new SquareClient({
  token: process.env.SQUARE_ACCESS_TOKEN,
  environment: process.env.SQUARE_ENVIRONMENT === "production" ? SquareEnvironment.Production : SquareEnvironment.Sandbox,
});

function refundPercent(sessionStartDate: string): number {
  const start = new Date(sessionStartDate);
  const today = new Date();
  const daysUntil = Math.ceil((start.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (daysUntil > 30) return 100;
  if (daysUntil >= 14) return 50;
  return 0;
}

export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: profile } = await supabase.from("users").select("role").eq("id", user.id).single();
  if (!["director", "administrator"].includes(profile?.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { registration_id, issue_refund } = await req.json();
  if (!registration_id) return NextResponse.json({ error: "Missing registration_id" }, { status: 400 });

  const admin = await createAdminClient();

  const { data: reg, error: fetchErr } = await admin
    .from("registrations")
    .select("id, status, deposit_paid, square_order_id, session_id, session:sessions(start_date)")
    .eq("id", registration_id)
    .single();

  if (fetchErr || !reg) return NextResponse.json({ error: "Registration not found" }, { status: 404 });

  // Fall back to tuition_payments if the registration has no square_order_id
  // (older registrations stored the payment ID there instead)
  let squareOrderId = reg.square_order_id;
  let squarePaymentId: string | null = null;
  if (!squareOrderId && reg.deposit_paid) {
    const { data: linkedCamper } = await admin
      .from("campers").select("id").eq("registration_id", registration_id).maybeSingle();
    if (linkedCamper) {
      const { data: tp } = await admin
        .from("tuition_payments")
        .select("square_payment_id")
        .eq("camper_id", linkedCamper.id)
        .not("square_payment_id", "is", null)
        .order("paid_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      squarePaymentId = tp?.square_payment_id ?? null;
      if (squarePaymentId) squareOrderId = squarePaymentId; // treat payment ID like order ID
    }
  }

  let refundResult: { success: boolean; message: string; amount?: number } | null = null;

  if (issue_refund && reg.deposit_paid && !squareOrderId) {
    refundResult = { success: false, message: "No Square order ID on file — please issue the refund manually from your Square dashboard" };
  } else if (issue_refund && reg.deposit_paid && squareOrderId) {
    try {
      let paymentId: string | null = null;
      let paidAmountCents = 0;

      if (squarePaymentId) {
        // We have a direct payment ID — look it up
        const paymentRes = await squareClient.payments.get({ paymentId: squarePaymentId });
        const payment = (paymentRes as any)?.payment;
        paymentId = payment?.id ?? null;
        paidAmountCents = Number(payment?.amountMoney?.amount ?? 0);
      } else {
        // We have an order ID — get payment from tenders
        const orderRes = await squareClient.orders.get({ orderId: squareOrderId });
        const tenders = (orderRes as any)?.order?.tenders ?? [];
        const tender = tenders[0];
        paymentId = tender?.id ?? null;
        paidAmountCents = Number(tender?.amountMoney?.amount ?? 0);
      }

      if (!paymentId || !paidAmountCents) {
        refundResult = { success: false, message: "Could not find payment details in Square" };
      } else {
        const sessionStartDate = (reg.session as any)?.start_date;
        const pct = sessionStartDate ? refundPercent(sessionStartDate) : 100;
        const refundCents = Math.round(paidAmountCents * (pct / 100));

        if (refundCents === 0) {
          refundResult = { success: false, message: "No refund applicable based on cancellation policy (less than 2 weeks before session)" };
        } else {
          await squareClient.refunds.refundPayment({
            idempotencyKey: `refund-${registration_id}`,
            paymentId,
            amountMoney: { amount: BigInt(refundCents), currency: "USD" },
            reason: "Registration cancelled by admin",
          });
          refundResult = { success: true, message: `Refund of $${(refundCents / 100).toFixed(2)} issued`, amount: refundCents / 100 };
        }
      }
    } catch (err: any) {
      const msg = err?.errors?.[0]?.detail ?? err?.message ?? "Refund failed";
      refundResult = { success: false, message: msg };
    }
  }

  // Cancel the registration
  await admin.from("registrations").update({ status: "cancelled" }).eq("id", registration_id);

  // Remove linked legacy camper record — try by registration_id first,
  // fall back to name+session for older records where registration_id wasn't synced
  let legacyCamper: { id: string } | null = null;
  const { data: byRegId } = await admin
    .from("campers").select("id").eq("registration_id", registration_id).maybeSingle();
  legacyCamper = byRegId;

  if (!legacyCamper && reg.session_id) {
    const { data: fullReg } = await admin
      .from("registrations")
      .select("session_id, camper_profile:camper_profiles(first_name, last_name)")
      .eq("id", registration_id)
      .single();
    const cp = (fullReg as any)?.camper_profile;
    if (cp?.first_name && cp?.last_name && fullReg?.session_id) {
      const { data: byName } = await admin
        .from("campers")
        .select("id")
        .eq("first_name", cp.first_name)
        .eq("last_name", cp.last_name)
        .eq("session_id", fullReg.session_id)
        .maybeSingle();
      legacyCamper = byName;
    }
  }

  if (legacyCamper) {
    await admin.from("parent_camper_links").delete().eq("camper_id", legacyCamper.id);
    await admin.from("campers").delete().eq("id", legacyCamper.id);
  }

  return NextResponse.json({ success: true, refund: refundResult });
}
