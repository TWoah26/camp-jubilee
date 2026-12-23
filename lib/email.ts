import nodemailer from "nodemailer";

const FROM_ADDRESS = "Camp Jubilee <office@campjubilee.org>";

function getTransporter() {
  if (!process.env.GMAIL_USER || !process.env.GMAIL_APP_PASSWORD) {
    throw new Error("GMAIL_USER or GMAIL_APP_PASSWORD is not configured");
  }
  return nodemailer.createTransport({
    service: "gmail",
    auth: {
      user: process.env.GMAIL_USER,
      pass: process.env.GMAIL_APP_PASSWORD,
    },
  });
}

export interface EmailVars {
  parent_name: string;
  camper_name: string;
  session_name: string;
  session_dates: string;
  tuition_commitment?: string;
  [key: string]: string | undefined;
}

function renderTemplate(template: string, vars: EmailVars): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => vars[key] ?? "");
}

export async function sendEmail({
  to,
  subject,
  body,
  vars,
}: {
  to: string;
  subject: string;
  body: string;
  vars: EmailVars;
}) {
  const renderedSubject = renderTemplate(subject, vars);
  const renderedBody = renderTemplate(body, vars);

  // Convert plain text with markdown-ish formatting to basic HTML
  const html = renderedBody
    .split("\n\n")
    .map(p => `<p>${p.replace(/\n/g, "<br>").replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")}</p>`)
    .join("\n");

  const fullHtml = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;max-width:600px;margin:0 auto;padding:24px;color:#1a1a1a">
  <div style="margin-bottom:24px">
    <span style="font-weight:900;font-size:20px">
      <span style="color:#c9a84c">camp</span>
      <span style="color:#1a2e4a"> jubilee</span>
    </span>
  </div>
  <div style="line-height:1.6">${html}</div>
  <hr style="margin:32px 0;border:none;border-top:1px solid #eee">
  <p style="font-size:12px;color:#999">
    Camp Jubilee · Visalia Christian Reformed Church<br>
    1030 S Linwood St, Visalia CA 93277
  </p>
</body>
</html>`;

  return getTransporter().sendMail({
    from: FROM_ADDRESS,
    to,
    subject: renderedSubject,
    html: fullHtml,
  });
}

// Schedule pre-camp emails for a registration.
// Any milestones already past are scheduled to send immediately (within 1 hour).
export function buildScheduledEmailDates(sessionStartDate: string): Record<string, Date> {
  const start = new Date(sessionStartDate);
  const now = new Date();

  const milestones: Record<string, Date> = {
    "60_day_reminder": new Date(start.getTime() - 60 * 24 * 60 * 60 * 1000),
    "30_day_reminder": new Date(start.getTime() - 30 * 24 * 60 * 60 * 1000),
    "2_week_reminder": new Date(start.getTime() - 14 * 24 * 60 * 60 * 1000),
    "1_week_reminder": new Date(start.getTime() - 7 * 24 * 60 * 60 * 1000),
  };

  // If a milestone is less than 7 days before the session, skip it (too late to be useful).
  // If it already passed but is still within the useful window, send within the next hour.
  // If ALL milestones are within 7 days (late registration), send a "camp_is_soon" email instead.
  const catchUpDate = new Date(now.getTime() + 60 * 60 * 1000);
  const sevenDaysCutoff = new Date(start.getTime() - 7 * 24 * 60 * 60 * 1000);
  for (const key of Object.keys(milestones)) {
    if (milestones[key] >= sevenDaysCutoff) {
      delete milestones[key];
    } else if (milestones[key] < now) {
      milestones[key] = catchUpDate;
    }
  }

  // If no reminders survived (registered within 7 days of camp), send one consolidated "camp is soon" email
  if (Object.keys(milestones).length === 0 && start > now) {
    milestones["camp_is_soon"] = catchUpDate;
  }

  return milestones;
}
