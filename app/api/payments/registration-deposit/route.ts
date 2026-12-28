import { SquareClient, SquareEnvironment } from "square";
import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

const squareClient = new SquareClient({
  token: process.env.SQUARE_ACCESS_TOKEN,
  environment: process.env.SQUARE_ENVIRONMENT === "production" ? SquareEnvironment.Production : SquareEnvironment.Sandbox,
});

export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const { parent_id, registrations } = body;
  const MIN_DEPOSIT_CENTS = 5000;

  // Normalize: support both single (legacy) and multi-camper payloads
  const items: { registration_id: string; camper_name: string; session_name: string; amount_today: number }[] =
    registrations ?? [
      {
        registration_id: body.registration_id,
        camper_name: body.camper_name,
        session_name: body.session_name,
        amount_today: 50,
      },
    ];

  // Server-side enforce minimum $50 per camper
  const safeItems = items.map(i => ({
    ...i,
    amount_today: Math.max(50, Number(i.amount_today) || 50),
  }));

  const idempotencyKey = `${parent_id}-reg-${safeItems.map(i => i.registration_id).join("-")}`;
  const registrationIds = safeItems.map(i => i.registration_id).join(",");
  // Pass amounts (dollars) in callback URL so the callback can record exact amounts paid
  const regAmounts = safeItems.map(i => `${i.registration_id}:${i.amount_today}`).join(",");

  try {
    const response = await squareClient.checkout.paymentLinks.create({
      idempotencyKey,
      order: {
        locationId: process.env.SQUARE_LOCATION_ID!,
        lineItems: safeItems.map(item => ({
          name: item.amount_today === 50
            ? `Camp Jubilee Deposit – ${item.camper_name} (${item.session_name})`
            : `Camp Jubilee Registration – ${item.camper_name} (${item.session_name})`,
          quantity: "1",
          basePriceMoney: { amount: BigInt(Math.max(MIN_DEPOSIT_CENTS, item.amount_today * 100)), currency: "USD" },
        })),
        metadata: {
          type: "registration_deposit",
          registration_ids: registrationIds,
          parent_id,
        },
      },
      checkoutOptions: {
        redirectUrl: `${process.env.NEXT_PUBLIC_APP_URL}/api/payments/square-callback?type=registration_deposit_multi&registration_ids=${encodeURIComponent(registrationIds)}&reg_amounts=${encodeURIComponent(regAmounts)}&parent_id=${parent_id}`,
      },
    });
    return NextResponse.json({ payment_link: response.paymentLink?.url });
  } catch (err: any) {
    const detail = err?.errors?.[0]?.detail ?? err?.message ?? String(err);
    console.error("Registration deposit error:", err);
    return NextResponse.json({ error: `Failed to create payment link: ${detail}` }, { status: 500 });
  }
}
