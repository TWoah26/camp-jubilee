import { createAdminClient, createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import AppShell from "@/components/AppShell";
import EmailTemplateEditor from "@/components/admin/EmailTemplateEditor";

export const dynamic = "force-dynamic";

const KEY_ORDER = [
  "registration_confirmed",
  "registration_waitlisted",
  "registration_waitlist_promoted",
  "60_day_reminder",
  "30_day_reminder",
  "2_week_reminder",
  "1_week_reminder",
  "camp_is_soon",
  "store_credit_added",
];

export default async function EmailsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase.from("users").select("*").eq("id", user.id).single();
  if (!profile || !["director", "administrator"].includes(profile.role)) redirect("/admin");

  const admin = await createAdminClient();
  const { data: templates } = await admin
    .from("email_templates")
    .select("key, name, subject, body")
    .order("key");

  const sorted = [...(templates ?? [])].sort((a, b) => {
    const ai = KEY_ORDER.indexOf(a.key);
    const bi = KEY_ORDER.indexOf(b.key);
    if (ai === -1 && bi === -1) return a.name.localeCompare(b.name);
    if (ai === -1) return 1;
    if (bi === -1) return -1;
    return ai - bi;
  });

  return (
    <AppShell role={profile.role} userName={profile.name}>
      <div className="max-w-3xl mx-auto px-4 py-6">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-jubilee-navy">Email Templates</h1>
          <p className="text-sm text-gray-500 mt-1">
            Edit the emails that go out automatically. Changes take effect immediately — the next time each email sends, it will use the updated content.
          </p>
        </div>
        <EmailTemplateEditor templates={sorted} />
      </div>
    </AppShell>
  );
}
