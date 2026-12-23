import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: profile } = await supabase.from("users").select("role").eq("id", user.id).single();
  if (!profile || !["director", "administrator"].includes(profile.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  return NextResponse.json({
    SQUARE_ENVIRONMENT: process.env.SQUARE_ENVIRONMENT ?? "NOT SET",
    SQUARE_ACCESS_TOKEN: process.env.SQUARE_ACCESS_TOKEN ? "set" : "NOT SET",
    SQUARE_LOCATION_ID: process.env.SQUARE_LOCATION_ID ? "set" : "NOT SET",
    SQUARE_WEBHOOK_SIGNATURE_KEY: process.env.SQUARE_WEBHOOK_SIGNATURE_KEY ? "set" : "NOT SET",
    CRON_SECRET: process.env.CRON_SECRET ? "set" : "NOT SET",
    GMAIL_USER: process.env.GMAIL_USER ?? "NOT SET",
    GMAIL_APP_PASSWORD: process.env.GMAIL_APP_PASSWORD ? "set" : "NOT SET",
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL ?? "NOT SET",
  });
}
