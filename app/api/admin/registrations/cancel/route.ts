import { createAdminClient, createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import { SquareClient, SquareEnvironment } from "square";

const squareClient = new SquareClient({
  token: process.env.SQUARE_ACCESS_TOKEN,
  environment: process.env.SQUARE_ACCESS_TOKEN?.startsWith("EAAAl")
    ? SquareEnvironment.Production
    : SquareEnvironment.Sandbox,
});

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
    .select("id, status, deposit_paid, square_order_id, camper_profile:camper_profiles(first_name, last_name)")
    .eq("id", registration_id)
    .single();

  if (fetchErr || !reg) return NextResponse.json({ error: "Registration not found" }, { status: 404 });

  let refundResult: { success: boolean; message: string } | null = null;

  // Issue Square refund if requested and deposit was paid via Square
  if (issue_refund && reg.deposit_paid && reg.square_order_id) {
    try {
      // Look up the payment ID from the order
      const orderRes = await squareClient.orders.retrieve(reg.square_order_id);
      const tenders = (orderRes as any)?.order?.tenders ?? [];
      const paymentId = tenders[0]?.id;

      if (paymentId) {
        await squareClient.refunds.refundPayment({
          idempotencyKey: `refund-${registration_id}`,
          paymentId,
          reason: "Registration cancelled by admin",
          paymentVersionToken: undefined,
        });
        refundResult = { success: true, message: "Refund issued successfully" };
      } else {
        refundResult = { success: false, message: "Could not find payment to refund" };
      }
    } catch (err: any) {
      refundResult = { success: false, message: err?.message ?? "Refund failed" };
    }
  }

  // Cancel the registration
  await admin
    .from("registrations")
    .update({ status: "cancelled" })
    .eq("id", registration_id);

  // Remove linked legacy camper record if it exists
  const { data: legacyCamper } = await admin
    .from("campers")
    .select("id")
    .eq("registration_id", registration_id)
    .maybeSingle();

  if (legacyCamper) {
    // Remove parent links first, then the camper record
    await admin.from("parent_camper_links").delete().eq("camper_id", legacyCamper.id);
    await admin.from("campers").delete().eq("id", legacyCamper.id);
  }

  return NextResponse.json({ success: true, refund: refundResult });
}
