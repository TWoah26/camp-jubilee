import { createAdminClient } from "@/lib/supabase/server";
import { sendEmail } from "@/lib/email";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const secret = req.headers.get("authorization")?.replace("Bearer ", "");
  if (secret !== process.env.CRON_SECRET) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = await createAdminClient();
  const now = new Date().toISOString();

  const { data: emails, error } = await admin
    .from("scheduled_emails")
    .select(`
      *,
      registration:registrations(
        *,
        camper_profile:camper_profiles(first_name, last_name),
        session:sessions(name, start_date, end_date),
        submitted_by_user:users!submitted_by(name, email)
      )
    `)
    .eq("status", "pending")
    .lte("send_at", now);

  if (error) {
    console.error("Failed to fetch scheduled emails:", error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  let successCount = 0;
  let failCount = 0;

  for (const emailRecord of emails ?? []) {
    const { data: template } = await admin
      .from("email_templates")
      .select("subject, body")
      .eq("key", emailRecord.template_key)
      .single();

    if (!template) {
      await admin.from("scheduled_emails").update({ status: "failed" }).eq("id", emailRecord.id);
      failCount++;
      continue;
    }

    const reg = emailRecord.registration;
    const vars = {
      parent_name: reg?.submitted_by_user?.name ?? "there",
      camper_name: `${reg?.camper_profile?.first_name ?? ""} ${reg?.camper_profile?.last_name ?? ""}`.trim(),
      session_name: reg?.session?.name ?? "",
      session_dates: reg?.session?.start_date
        ? `${reg.session.start_date}${reg.session.end_date ? ` to ${reg.session.end_date}` : ""}`
        : "",
      tuition_commitment: reg?.tuition_commitment ?? "",
    };

    try {
      await sendEmail({
        to: emailRecord.recipient_email,
        subject: template.subject,
        body: template.body,
        vars,
      });
      await admin.from("scheduled_emails").update({
        status: "sent",
        sent_at: new Date().toISOString(),
      }).eq("id", emailRecord.id);
      successCount++;
    } catch (err) {
      console.error(`Failed to send email ${emailRecord.id}:`, err);
      await admin.from("scheduled_emails").update({ status: "failed" }).eq("id", emailRecord.id);
      failCount++;
    }
  }

  return NextResponse.json({ ok: true, sent: successCount, failed: failCount });
}
