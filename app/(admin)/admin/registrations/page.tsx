import { createAdminClient, createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import AppShell from "@/components/AppShell";
import SessionFilter from "@/components/admin/SessionFilter";
import CancelRegistrationButton from "@/components/admin/CancelRegistrationButton";
import ConfirmRegistrationButton from "@/components/admin/ConfirmRegistrationButton";
import PromoteWaitlistButton from "@/components/admin/PromoteWaitlistButton";
import Link from "next/link";

export const dynamic = "force-dynamic";

const statusChip = (status: string) => {
  const map: Record<string, string> = {
    confirmed: "bg-green-100 text-green-700",
    pending_payment: "bg-amber-100 text-amber-700",
    waitlisted: "bg-gray-100 text-gray-600",
    cancelled: "bg-red-100 text-red-700",
  };
  const labels: Record<string, string> = {
    confirmed: "Confirmed",
    pending_payment: "Pending Payment",
    waitlisted: "Waitlisted",
    cancelled: "Cancelled",
  };
  return { cls: map[status] ?? "bg-gray-100 text-gray-600", label: labels[status] ?? status };
};

const tuitionLabel: Record<string, string> = {
  full: "Full",
  double: "Full + Donation",
  deposit_only: "Deposit Only",
  other: "Other",
};

export default async function RegistrationsPage({
  searchParams,
}: {
  searchParams: Promise<{ session_id?: string }>;
}) {
  const { session_id: filterSessionId } = await searchParams;

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase.from("users").select("*").eq("id", user.id).single();
  if (!profile || !["director", "administrator"].includes(profile.role)) redirect("/admin");

  // All non-archived sessions for the filter dropdown
  const { data: sessions } = await supabase
    .from("sessions")
    .select("id, name")
    .eq("archived", false)
    .order("start_date", { ascending: false });

  const admin = await createAdminClient();

  // Get non-archived session IDs for filtering when no specific session is selected
  const { data: activeSessions } = await admin.from("sessions").select("id").eq("archived", false);
  const activeSessionIds = (activeSessions ?? []).map((s: any) => s.id);

  let query = admin
    .from("registrations")
    .select(`
      *,
      camper_profile:camper_profiles(first_name, last_name, gender),
      session:sessions(name, start_date),
      submitted_by_user:users!submitted_by(name, email),
      square_payment_amount_cents
    `)
    .order("created_at", { ascending: false });

  if (filterSessionId) {
    query = query.eq("session_id", filterSessionId) as any;
  } else {
    query = query.in("session_id", activeSessionIds.length > 0 ? activeSessionIds : ["none"]) as any;
  }

  const { data: registrations } = await query;

  const regs = registrations ?? [];
  const cancelledRegs = regs.filter((r: any) => r.status === "cancelled");
  const activeRegs_all = regs.filter((r: any) => r.status !== "cancelled");
  // Waitlist sorted ascending (oldest = first in line), others newest first
  const waitlistRegs = activeRegs_all
    .filter((r: any) => r.status === "waitlisted")
    .sort((a: any, b: any) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
  const activeRegs = activeRegs_all.filter((r: any) => r.status !== "waitlisted");
  const total = activeRegs_all.length;
  const confirmed = activeRegs_all.filter((r: any) => r.status === "confirmed").length;
  const pending = activeRegs_all.filter((r: any) => r.status === "pending_payment").length;
  const waitlisted = waitlistRegs.length;

  return (
    <AppShell role={profile.role} userName={profile.name}>
      <div className="max-w-6xl mx-auto px-4 py-6">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold text-jubilee-navy">Registrations</h1>
          <SessionFilter sessions={sessions ?? []} value={filterSessionId ?? ""} />
        </div>

        <div className="flex flex-wrap gap-3 mb-6">
          {[
            { label: "Total", value: total, cls: "bg-jubilee-navy text-white" },
            { label: "Confirmed", value: confirmed, cls: "bg-green-600 text-white" },
            { label: "Pending Payment", value: pending, cls: "bg-amber-500 text-white" },
            { label: "Waitlisted", value: waitlisted, cls: "bg-gray-500 text-white" },
          ].map(stat => (
            <div key={stat.label} className={`px-4 py-2 rounded-full text-sm font-semibold ${stat.cls}`}>
              {stat.label}: {stat.value}
            </div>
          ))}
        </div>

        {/* Waitlist section */}
        {waitlistRegs.length > 0 && (
          <div className="mb-8">
            <h2 className="text-lg font-semibold text-jubilee-navy mb-3">
              Waitlist <span className="text-sm font-normal text-gray-500">(in order — #1 is first to be promoted)</span>
            </h2>
            <div className="bg-white rounded-2xl shadow overflow-x-auto">
              <table className="w-full min-w-[800px] text-sm">
                <thead className="bg-amber-50 border-b border-amber-100">
                  <tr>
                    {["#", "Camper", "Parent", "Session", "Tuition", "Amount", "Registered", ""].map(h => (
                      <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-amber-700 uppercase tracking-wider">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {waitlistRegs.map((reg: any, i: number) => (
                    <tr key={reg.id} className="hover:bg-amber-50 transition-colors">
                      <td className="px-4 py-3 font-bold text-amber-600">#{i + 1}</td>
                      <td className="px-4 py-3 font-medium text-jubilee-navy">
                        {reg.camper_profile?.first_name} {reg.camper_profile?.last_name}
                      </td>
                      <td className="px-4 py-3">
                        <p>{reg.submitted_by_user?.name}</p>
                        <p className="text-xs text-gray-400">{reg.submitted_by_user?.email}</p>
                      </td>
                      <td className="px-4 py-3">{reg.session?.name}</td>
                      <td className="px-4 py-3 text-gray-600">
                        {reg.tuition_commitment ? tuitionLabel[reg.tuition_commitment] ?? reg.tuition_commitment : "—"}
                      </td>
                      <td className="px-4 py-3 text-gray-600">
                        {reg.tuition_commitment_amount != null ? `$${Number(reg.tuition_commitment_amount).toFixed(0)}` : "—"}
                      </td>
                      <td className="px-4 py-3 text-gray-400 text-xs">
                        {new Date(reg.created_at).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-1">
                          <Link href={`/admin/families/${reg.submitted_by}`} className="text-xs text-jubilee-navy hover:text-jubilee-gold font-medium">
                            View Family →
                          </Link>
                          <PromoteWaitlistButton
                            registrationId={reg.id}
                            camperName={`${reg.camper_profile?.first_name} ${reg.camper_profile?.last_name}`}
                            status={reg.status}
                          />
                          <CancelRegistrationButton
                            registrationId={reg.id}
                            camperName={`${reg.camper_profile?.first_name} ${reg.camper_profile?.last_name}`}
                            sessionName={reg.session?.name || "this session"}
                            depositPaid={!!reg.deposit_paid}
                            hasSquareOrder={true}
                            status={reg.status}
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Main roster */}
        <div className="bg-white rounded-2xl shadow overflow-x-auto">
          {activeRegs.length === 0 ? (
            <div className="text-center py-12 text-gray-400">No registrations yet.</div>
          ) : (
            <table className="w-full min-w-[800px] text-sm">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  {["Camper", "Parent", "Session", "Status", "Tuition", "Amount", "Deposit", "Date", ""].map(h => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {activeRegs.map((reg: any) => {
                  const chip = statusChip(reg.status);
                  return (
                    <tr key={reg.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-4 py-3 font-medium text-jubilee-navy">
                        {reg.camper_profile?.first_name} {reg.camper_profile?.last_name}
                      </td>
                      <td className="px-4 py-3">
                        <p>{reg.submitted_by_user?.name}</p>
                        <p className="text-xs text-gray-400">{reg.submitted_by_user?.email}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p>{reg.session?.name}</p>
                        <p className="text-xs text-gray-400">{reg.session?.start_date}</p>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-block text-xs px-2 py-0.5 rounded-full font-medium ${chip.cls}`}>{chip.label}</span>
                      </td>
                      <td className="px-4 py-3 text-gray-600">
                        {reg.tuition_commitment ? tuitionLabel[reg.tuition_commitment] ?? reg.tuition_commitment : "—"}
                      </td>
                      <td className="px-4 py-3 text-gray-600">
                        {reg.tuition_commitment_amount != null ? `$${Number(reg.tuition_commitment_amount).toFixed(0)}` : "—"}
                      </td>
                      <td className="px-4 py-3">
                        {reg.deposit_paid
                          ? <span className="text-green-600 font-semibold">✓ Paid</span>
                          : <span className="text-gray-400">Pending</span>}
                      </td>
                      <td className="px-4 py-3 text-gray-400 text-xs">
                        {new Date(reg.created_at).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-1">
                          <Link href={`/admin/families/${reg.submitted_by}`} className="text-xs text-jubilee-navy hover:text-jubilee-gold font-medium">
                            View Family →
                          </Link>
                          <ConfirmRegistrationButton
                            registrationId={reg.id}
                            camperName={`${reg.camper_profile?.first_name} ${reg.camper_profile?.last_name}`}
                            status={reg.status}
                          />
                          <CancelRegistrationButton
                            registrationId={reg.id}
                            camperName={`${reg.camper_profile?.first_name} ${reg.camper_profile?.last_name}`}
                            sessionName={reg.session?.name || "this session"}
                            depositPaid={!!reg.deposit_paid}
                            hasSquareOrder={true}
                            status={reg.status}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Cancelled registrations — collapsed by default */}
        {cancelledRegs.length > 0 && (
          <details className="mt-6">
            <summary className="cursor-pointer text-sm text-gray-400 hover:text-gray-600 font-medium select-none">
              {cancelledRegs.length} cancelled registration{cancelledRegs.length !== 1 ? "s" : ""} (hidden)
            </summary>
            <div className="bg-white rounded-2xl shadow overflow-x-auto mt-3 opacity-60">
              <table className="w-full min-w-[600px] text-sm">
                <tbody className="divide-y divide-gray-100">
                  {cancelledRegs.map((reg: any) => (
                    <tr key={reg.id} className="px-4 py-3">
                      <td className="px-4 py-3 text-gray-500">
                        {reg.camper_profile?.first_name} {reg.camper_profile?.last_name}
                      </td>
                      <td className="px-4 py-3 text-gray-400">{reg.session?.name}</td>
                      <td className="px-4 py-3 text-gray-400">{reg.submitted_by_user?.name}</td>
                      <td className="px-4 py-3">
                        <span className="text-xs bg-red-100 text-red-600 px-2 py-0.5 rounded-full font-medium">Cancelled</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        )}
      </div>
    </AppShell>
  );
}
