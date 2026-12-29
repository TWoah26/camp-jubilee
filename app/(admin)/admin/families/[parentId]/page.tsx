import { createAdminClient, createClient } from "@/lib/supabase/server";
import { redirect, notFound } from "next/navigation";
import AppShell from "@/components/AppShell";
import Link from "next/link";
import CancelRegistrationButton from "@/components/admin/CancelRegistrationButton";

export const dynamic = "force-dynamic";

function Field({ label, value }: { label: string; value?: string | null }) {
  if (!value) return null;
  return (
    <div>
      <p className="text-xs text-gray-400 uppercase tracking-wider">{label}</p>
      <p className="text-sm text-gray-800 mt-0.5">{value}</p>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-2xl shadow p-5">
      <h2 className="text-xs font-semibold text-jubilee-navy uppercase tracking-wider mb-4">{title}</h2>
      <div className="space-y-3">{children}</div>
    </div>
  );
}

const statusChip: Record<string, string> = {
  confirmed: "bg-green-100 text-green-700",
  pending_payment: "bg-amber-100 text-amber-700",
  waitlisted: "bg-gray-100 text-gray-600",
  cancelled: "bg-red-100 text-red-600",
};
const statusLabel: Record<string, string> = {
  confirmed: "Confirmed",
  pending_payment: "Pending Payment",
  waitlisted: "Waitlisted",
  cancelled: "Cancelled",
};
const tuitionLabel: Record<string, string> = {
  full: "Full ($575)",
  double: "Full + Donation ($1,150)",
  deposit_only: "Deposit Only ($50)",
  other: "Other",
};

export default async function FamilyDetailPage({ params }: { params: Promise<{ parentId: string }> }) {
  const { parentId } = await params;

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("users").select("*").eq("id", user.id).single();
  if (!profile || !["director", "administrator"].includes(profile.role)) redirect("/dashboard");

  const admin = await createAdminClient();

  // Parent user record
  const { data: parent } = await admin.from("users").select("*").eq("id", parentId).single();
  if (!parent) notFound();

  // Auth record for last sign-in
  const { data: authUser } = await admin.auth.admin.getUserById(parentId);

  // All camper profiles linked to this parent
  const { data: links } = await admin
    .from("parent_camper_profile_links")
    .select(`
      camper_profile:camper_profiles(
        id, first_name, last_name, date_of_birth, gender,
        has_allergies, allergy_details, has_medications, has_food_needs, food_needs_details,
        medications(name, dosage, frequency, notes),
        registrations(
          id, status, grade_completed, tshirt_size, cabin_mate_request,
          tuition_commitment, tuition_commitment_amount,
          deposit_paid, deposit_paid_at, square_order_id,
          medical_waiver_agreed, medical_waiver_signed_at,
          general_waiver_agreed, general_waiver_signed_at,
          notes, created_at,
          session:sessions(name, start_date, end_date)
        )
      )
    `)
    .eq("parent_id", parentId);

  const camperProfiles = (links ?? []).map((l: any) => l.camper_profile).filter(Boolean);

  const fmt = (d?: string | null) =>
    d ? new Date(d).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) : null;
  const fmtShort = (d?: string | null) =>
    d ? new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : null;

  return (
    <AppShell role={profile.role} userName={profile.name}>
      <div className="max-w-4xl mx-auto px-4 py-6 space-y-6">
        {/* Header */}
        <div className="flex items-center gap-4">
          <Link href="/admin/parents" className="text-sm text-gray-400 hover:text-jubilee-navy">← Families</Link>
          <h1 className="text-2xl font-bold text-jubilee-navy">{parent.name}</h1>
          <span className="text-xs bg-jubilee-navy/10 text-jubilee-navy px-2 py-0.5 rounded-full font-medium">{parent.role}</span>
        </div>

        {/* Account Info */}
        <Section title="Account">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <Field label="Email" value={parent.email} />
            <Field label="Phone" value={parent.phone} />
            <Field label="Alternate Phone" value={parent.alternate_phone} />
            <Field label="Account Created" value={fmt(authUser?.user?.created_at)} />
            <Field label="Last Sign-In" value={fmtShort(authUser?.user?.last_sign_in_at) ?? "Never"} />
            <Field label="Profile Complete" value={parent.profile_complete ? "Yes" : "Incomplete"} />
          </div>
        </Section>

        {/* Contact & Address */}
        {(parent.address_line1 || parent.city || parent.church || parent.school || parent.how_heard || parent.relationship_to_campers) && (
          <Section title="Contact & Background">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              <Field label="Address" value={[parent.address_line1, parent.address_line2, parent.city, parent.state, parent.zip].filter(Boolean).join(", ")} />
              <Field label="Church" value={parent.church} />
              <Field label="School" value={parent.school} />
              <Field label="How They Heard" value={parent.how_heard} />
              <Field label="Relationship to Campers" value={parent.relationship_to_campers} />
            </div>
          </Section>
        )}

        {/* Emergency Contact */}
        {(parent.ec_first_name || parent.ec_phone) && (
          <Section title="Emergency Contact">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              <Field label="Name" value={[parent.ec_first_name, parent.ec_last_name].filter(Boolean).join(" ")} />
              <Field label="Relationship" value={parent.ec_relationship} />
              <Field label="Phone" value={parent.ec_phone} />
              <Field label="Alt Phone" value={parent.ec_alt_phone} />
              <Field label="Email" value={parent.ec_email} />
            </div>
          </Section>
        )}

        {/* Insurance */}
        {parent.insurance_company && (
          <Section title="Insurance">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              <Field label="Company" value={parent.insurance_company} />
              <Field label="Phone" value={parent.insurance_phone} />
              <Field label="Subscriber #" value={parent.insurance_subscriber_number} />
              <Field label="Group #" value={parent.insurance_group_number} />
              <Field label="Insured Name" value={parent.insurance_insured_name} />
            </div>
          </Section>
        )}

        {/* Camper Profiles & Registrations */}
        {camperProfiles.length === 0 ? (
          <div className="bg-white rounded-2xl shadow p-5 text-sm text-gray-400">No camper profiles linked to this account.</div>
        ) : (
          camperProfiles.map((cp: any) => (
            <div key={cp.id} className="bg-white rounded-2xl shadow overflow-hidden">
              {/* Camper header */}
              <div className="bg-jubilee-navy/5 px-5 py-4 border-b border-gray-100">
                <h2 className="font-bold text-jubilee-navy text-lg">{cp.first_name} {cp.last_name}</h2>
                <div className="flex flex-wrap gap-4 mt-1 text-sm text-gray-500">
                  {cp.date_of_birth && <span>Born {fmt(cp.date_of_birth)}</span>}
                  {cp.gender && <span className="capitalize">{cp.gender}</span>}
                </div>
              </div>

              <div className="p-5 space-y-5">
                {/* Medical */}
                <div>
                  <p className="text-xs font-semibold text-jubilee-navy uppercase tracking-wider mb-2">Medical</p>
                  <div className="space-y-1 text-sm text-gray-700">
                    {cp.has_allergies
                      ? <p><span className="font-medium">Allergies:</span> {cp.allergy_details || "Yes (no details)"}</p>
                      : <p className="text-gray-400">No allergies</p>}
                    {cp.has_food_needs
                      ? <p><span className="font-medium">Food needs:</span> {cp.food_needs_details || "Yes (no details)"}</p>
                      : <p className="text-gray-400">No food needs</p>}
                    {cp.medications?.length > 0 ? (
                      <div>
                        <p className="font-medium mt-1">Medications:</p>
                        <ul className="ml-3 mt-0.5 space-y-0.5">
                          {cp.medications.map((m: any, i: number) => (
                            <li key={i} className="text-sm">
                              {m.name}{m.dosage ? ` — ${m.dosage}` : ""}{m.frequency ? `, ${m.frequency}` : ""}{m.notes ? ` (${m.notes})` : ""}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : (
                      <p className="text-gray-400">No medications</p>
                    )}
                  </div>
                </div>

                {/* Registrations */}
                {cp.registrations?.length > 0 ? (
                  <div>
                    <p className="text-xs font-semibold text-jubilee-navy uppercase tracking-wider mb-2">Registrations</p>
                    <div className="space-y-4">
                      {cp.registrations.map((reg: any) => (
                        <div key={reg.id} className="border border-gray-100 rounded-xl p-4 space-y-3">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="font-semibold text-gray-800">{reg.session?.name ?? "Unknown session"}</p>
                              {reg.session?.start_date && (
                                <p className="text-xs text-gray-400">{fmt(reg.session.start_date)} – {fmtShort(reg.session.end_date)}</p>
                              )}
                            </div>
                            <div className="flex items-center gap-2 flex-shrink-0">
                              <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${statusChip[reg.status] ?? "bg-gray-100 text-gray-600"}`}>
                                {statusLabel[reg.status] ?? reg.status}
                              </span>
                              {reg.status !== "cancelled" && (
                                <CancelRegistrationButton
                                  registrationId={reg.id}
                                  camperName={`${cp.first_name} ${cp.last_name}`}
                                  sessionName={reg.session?.name ?? "this session"}
                                  depositPaid={!!reg.deposit_paid}
                                  hasSquareOrder={!!reg.square_order_id}
                                />
                              )}
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-3 text-sm">
                            <div>
                              <p className="text-xs text-gray-400">Grade Completed</p>
                              <p>{reg.grade_completed ? `${reg.grade_completed}th` : "—"}</p>
                            </div>
                            <div>
                              <p className="text-xs text-gray-400">T-Shirt Size</p>
                              <p>{reg.tshirt_size ?? "—"}</p>
                            </div>
                            <div>
                              <p className="text-xs text-gray-400">Cabin Mate Request</p>
                              <p>{reg.cabin_mate_request || "None"}</p>
                            </div>
                            <div>
                              <p className="text-xs text-gray-400">Tuition Commitment</p>
                              <p>{reg.tuition_commitment ? (tuitionLabel[reg.tuition_commitment] ?? reg.tuition_commitment) : "—"}</p>
                            </div>
                            <div>
                              <p className="text-xs text-gray-400">Commitment Amount</p>
                              <p>{reg.tuition_commitment_amount != null ? `$${Number(reg.tuition_commitment_amount).toFixed(0)}` : "—"}</p>
                            </div>
                            <div>
                              <p className="text-xs text-gray-400">Deposit</p>
                              <p className={reg.deposit_paid ? "text-green-600 font-medium" : "text-gray-400"}>
                                {reg.deposit_paid ? `✓ Paid ${fmtShort(reg.deposit_paid_at) ?? ""}` : "Not paid"}
                              </p>
                            </div>
                            <div>
                              <p className="text-xs text-gray-400">Medical Waiver</p>
                              <p className={reg.medical_waiver_agreed ? "text-green-600" : "text-gray-400"}>
                                {reg.medical_waiver_agreed ? `✓ Signed ${fmtShort(reg.medical_waiver_signed_at) ?? ""}` : "Not signed"}
                              </p>
                            </div>
                            <div>
                              <p className="text-xs text-gray-400">General Waiver</p>
                              <p className={reg.general_waiver_agreed ? "text-green-600" : "text-gray-400"}>
                                {reg.general_waiver_agreed ? `✓ Signed ${fmtShort(reg.general_waiver_signed_at) ?? ""}` : "Not signed"}
                              </p>
                            </div>
                            <div>
                              <p className="text-xs text-gray-400">Registered On</p>
                              <p>{fmtShort(reg.created_at)}</p>
                            </div>
                          </div>
                          {reg.notes && (
                            <div>
                              <p className="text-xs text-gray-400">Notes</p>
                              <p className="text-sm text-gray-700">{reg.notes}</p>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-gray-400">No registrations yet.</p>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </AppShell>
  );
}
