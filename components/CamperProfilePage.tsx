"use client";
import { useState } from "react";
import Link from "next/link";
import StepSessionDetails from "@/components/registration/StepSessionDetails";
import StepWaivers from "@/components/registration/StepWaivers";
import CartCheckout from "@/components/registration/CartCheckout";
import { addToCart } from "@/lib/registration-cart";

interface Props {
  camper: any;
  parentId: string;
  parentName: string;
  cabin?: string | null;
  counselorName?: string | null;
  showCabinInfo?: boolean;
}

type RegistrationStep = "idle" | "session" | "waivers" | "cart";

export default function CamperProfilePage({ camper, parentId, parentName, cabin, counselorName, showCabinInfo }: Props) {
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({
    first_name: camper.first_name,
    last_name: camper.last_name,
    date_of_birth: camper.date_of_birth ?? "",
    gender: camper.gender ?? "",
    phone: camper.phone ?? "",
    email: camper.email ?? "",
    has_allergies: camper.has_allergies ?? false,
    allergy_details: camper.allergy_details ?? "",
    has_medications: camper.has_medications ?? false,
    has_food_needs: camper.has_food_needs ?? false,
    food_needs_details: camper.food_needs_details ?? "",
  });
  const [medications, setMedications] = useState<{ name: string; dosage: string; frequency: string; is_temporary: boolean; notes: string }[]>(
    (camper.medications ?? []).map((m: any) => ({ name: m.name, dosage: m.dosage ?? "", frequency: m.frequency ?? "", is_temporary: m.is_temporary ?? false, notes: m.notes ?? "" }))
  );
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  const [regStep, setRegStep] = useState<RegistrationStep>("idle");
  const [regResult, setRegResult] = useState<{ registrationId: string; waitlisted: boolean; sessionName: string; tuitionCommitmentAmount: number } | null>(null);
  const [resumingPayment, setResumingPayment] = useState<string | null>(null);

  async function handleResumePayment(reg: any) {
    setResumingPayment(reg.id);
    try {
      const res = await fetch("/api/payments/registration-deposit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          parent_id: parentId,
          registrations: [{
            registration_id: reg.id,
            camper_name: `${camper.first_name} ${camper.last_name}`,
            session_name: reg.session?.name ?? "",
          }],
        }),
      });
      const data = await res.json();
      if (!res.ok) { alert(data.error ?? "Failed to create payment link"); return; }
      window.location.href = data.payment_link;
    } finally {
      setResumingPayment(null);
    }
  }

  function handleWaiversComplete() {
    if (!regResult) return;
    addToCart({
      registrationId: regResult.registrationId,
      camperName: `${camper.first_name} ${camper.last_name}`,
      sessionName: regResult.sessionName,
      waitlisted: regResult.waitlisted,
      tuitionCommitmentAmount: regResult.tuitionCommitmentAmount,
    });
    setRegStep("cart");
  }

  const inputCls = "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-jubilee-gold";
  const labelCls = "block text-xs font-medium text-gray-500 mb-1";

  async function handleSave() {
    setSaving(true); setSaveError("");
    const res = await fetch("/api/register/camper-profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: camper.id, ...form, medications: form.has_medications ? medications : [] }),
    });
    setSaving(false);
    if (!res.ok) { setSaveError("Failed to save. Please try again."); return; }
    setEditing(false);
    window.location.reload();
  }

  const registrations = camper.registrations ?? [];
  const activeReg = registrations.find((r: any) => r.status === "confirmed" || r.status === "pending_payment");

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Link href="/dashboard" className="text-gray-400 hover:text-jubilee-navy text-sm">← Dashboard</Link>
      </div>

      {/* Camper info card */}
      <div className="bg-white rounded-2xl shadow p-6">
        <div className="flex items-start justify-between mb-5">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-full bg-jubilee-green-light flex items-center justify-center text-2xl text-white font-bold">
              {camper.first_name[0]}{camper.last_name[0]}
            </div>
            <div>
              <h1 className="text-xl font-bold text-jubilee-navy">{camper.first_name} {camper.last_name}</h1>
              {camper.date_of_birth && (
                <p className="text-sm text-gray-500">Born {(() => { const [y,m,d] = camper.date_of_birth.split("-").map(Number); return new Date(y, m-1, d).toLocaleDateString(); })()}</p>
              )}
            </div>
          </div>
          <button
            onClick={() => setEditing(!editing)}
            className="text-sm text-jubilee-navy font-medium hover:text-jubilee-gold transition-colors"
          >
            {editing ? "Cancel" : "Edit"}
          </button>
        </div>

        {editing ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>First Name</label>
                <input className={inputCls} value={form.first_name} onChange={e => setForm(f => ({ ...f, first_name: e.target.value }))} />
              </div>
              <div>
                <label className={labelCls}>Last Name</label>
                <input className={inputCls} value={form.last_name} onChange={e => setForm(f => ({ ...f, last_name: e.target.value }))} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Date of Birth</label>
                <input type="date" className={inputCls} value={form.date_of_birth} onChange={e => setForm(f => ({ ...f, date_of_birth: e.target.value }))} />
              </div>
              <div>
                <label className={labelCls}>Gender</label>
                <select className={inputCls} value={form.gender} onChange={e => setForm(f => ({ ...f, gender: e.target.value }))}>
                  <option value="">Select…</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Phone</label>
                <input className={inputCls} value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} />
              </div>
              <div>
                <label className={labelCls}>Email</label>
                <input type="email" className={inputCls} value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} />
              </div>
            </div>

            <div className="space-y-3 pt-2 border-t border-gray-100">
              <p className="text-xs font-semibold text-jubilee-navy uppercase tracking-wider">Medical</p>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={form.has_allergies} onChange={e => setForm(f => ({ ...f, has_allergies: e.target.checked }))} className="accent-jubilee-navy" />
                <span className="text-sm">Has allergies</span>
              </label>
              {form.has_allergies && (
                <textarea className={inputCls + " resize-none"} rows={2} placeholder="Describe allergies…" value={form.allergy_details} onChange={e => setForm(f => ({ ...f, allergy_details: e.target.value }))} />
              )}
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={form.has_medications} onChange={e => {
                  const checked = e.target.checked;
                  setForm(f => ({ ...f, has_medications: checked }));
                  if (checked && medications.length === 0) setMedications([{ name: "", dosage: "", frequency: "", is_temporary: false, notes: "" }]);
                }} className="accent-jubilee-navy" />
                <span className="text-sm">Takes medications</span>
              </label>
              {form.has_medications && (
                <div className="space-y-3 ml-6">
                  {medications.map((med, i) => (
                    <div key={i} className="bg-gray-50 rounded-lg p-3 space-y-2">
                      <div className="grid grid-cols-3 gap-2">
                        <input className={inputCls} placeholder="Medication name" value={med.name} onChange={e => setMedications(ms => ms.map((m, j) => j === i ? { ...m, name: e.target.value } : m))} />
                        <input className={inputCls} placeholder="Dosage" value={med.dosage} onChange={e => setMedications(ms => ms.map((m, j) => j === i ? { ...m, dosage: e.target.value } : m))} />
                        <input className={inputCls} placeholder="Frequency" value={med.frequency} onChange={e => setMedications(ms => ms.map((m, j) => j === i ? { ...m, frequency: e.target.value } : m))} />
                      </div>
                      <label className="flex items-center gap-2 text-xs text-gray-600">
                        <input type="checkbox" checked={med.is_temporary} onChange={e => setMedications(ms => ms.map((m, j) => j === i ? { ...m, is_temporary: e.target.checked } : m))} className="accent-jubilee-navy" />
                        Temporary (e.g. antibiotics)
                      </label>
                      <input className={inputCls} placeholder="Notes (optional)" value={med.notes} onChange={e => setMedications(ms => ms.map((m, j) => j === i ? { ...m, notes: e.target.value } : m))} />
                      <button type="button" onClick={() => setMedications(ms => ms.filter((_, j) => j !== i))} className="text-red-500 text-xs hover:underline">Remove</button>
                    </div>
                  ))}
                  <button type="button" onClick={() => setMedications(ms => [...ms, { name: "", dosage: "", frequency: "", is_temporary: false, notes: "" }])} className="text-jubilee-navy text-xs hover:underline">+ Add Medication</button>
                </div>
              )}
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={form.has_food_needs} onChange={e => setForm(f => ({ ...f, has_food_needs: e.target.checked }))} className="accent-jubilee-navy" />
                <span className="text-sm">Has dietary needs</span>
              </label>
              {form.has_food_needs && (
                <textarea className={inputCls + " resize-none"} rows={2} placeholder="Describe dietary needs…" value={form.food_needs_details} onChange={e => setForm(f => ({ ...f, food_needs_details: e.target.value }))} />
              )}
            </div>

            {saveError && <p className="text-red-600 text-sm">{saveError}</p>}
            <button onClick={handleSave} disabled={saving} className="w-full bg-jubilee-navy text-white py-2.5 rounded-lg font-medium hover:bg-jubilee-gold disabled:opacity-50 transition-colors">
              {saving ? "Saving…" : "Save Changes"}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
            <div><p className="text-xs text-gray-400">Gender</p><p className="font-medium capitalize">{camper.gender ?? "—"}</p></div>
            <div><p className="text-xs text-gray-400">Phone</p><p className="font-medium">{camper.phone || "—"}</p></div>
            <div><p className="text-xs text-gray-400">Email</p><p className="font-medium">{camper.email || "—"}</p></div>
            <div><p className="text-xs text-gray-400">Allergies</p><p className="font-medium">{camper.has_allergies ? (camper.allergy_details || "Yes") : "None"}</p></div>
            <div><p className="text-xs text-gray-400">Medications</p><p className="font-medium">{camper.has_medications ? "Yes" : "None"}</p></div>
            <div><p className="text-xs text-gray-400">Dietary needs</p><p className="font-medium">{camper.has_food_needs ? (camper.food_needs_details || "Yes") : "None"}</p></div>
            {showCabinInfo && cabin && (
              <div><p className="text-xs text-gray-400">Cabin</p><p className="font-medium">{cabin}</p></div>
            )}
            {showCabinInfo && counselorName && (
              <div><p className="text-xs text-gray-400">Counselor</p><p className="font-medium">{counselorName}</p></div>
            )}
            {!showCabinInfo && (
              <div className="col-span-2"><p className="text-xs text-gray-400 italic">Cabin info will be revealed by the director</p></div>
            )}
          </div>
        )}
      </div>

      {/* Registration section */}
      {regStep === "idle" && (
        <div className="bg-white rounded-2xl shadow p-6">
          <h2 className="font-semibold text-jubilee-navy mb-4">Sessions</h2>
          {registrations.length > 0 ? (
            <div className="space-y-3 mb-4">
              {registrations.map((r: any) => (
                <div key={r.id} className="bg-gray-50 rounded-xl p-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-medium text-sm text-jubilee-navy">{r.session?.name ?? "Unknown session"}</p>
                      <p className="text-xs text-gray-500">{r.session?.start_date} – {r.session?.end_date}</p>
                    </div>
                    <span className={`text-xs font-medium px-2 py-1 rounded-full ${
                      r.status === "confirmed" ? "bg-green-100 text-green-700" :
                      r.status === "pending_payment" ? "bg-amber-100 text-amber-700" :
                      r.status === "waitlisted" ? "bg-blue-100 text-blue-700" :
                      "bg-gray-100 text-gray-600"
                    }`}>
                      {r.status === "confirmed" ? "Registered" :
                       r.status === "pending_payment" ? "Pending payment" :
                       r.status === "waitlisted" ? "Waitlisted" : r.status}
                    </span>
                  </div>
                  {r.status === "pending_payment" && (
                    <button
                      onClick={() => handleResumePayment(r)}
                      disabled={resumingPayment === r.id}
                      className="mt-2 w-full bg-jubilee-gold text-white py-2 rounded-lg text-sm font-semibold hover:opacity-90 disabled:opacity-50 transition-colors"
                    >
                      {resumingPayment === r.id ? "Loading…" : "Complete Payment →"}
                    </button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-gray-500 mb-4">{camper.first_name} hasn&apos;t been registered for any sessions yet.</p>
          )}
          <button
            onClick={() => setRegStep("session")}
            className="w-full bg-jubilee-navy text-white py-2.5 rounded-lg font-medium hover:bg-jubilee-gold transition-colors"
          >
            Register for a Session →
          </button>
        </div>
      )}

      {regStep === "session" && (
        <div className="bg-white rounded-2xl shadow p-6">
          <h2 className="font-semibold text-jubilee-navy mb-4">Select a Session</h2>
          <StepSessionDetails
            camperProfile={{ id: camper.id, first_name: camper.first_name, last_name: camper.last_name, gender: camper.gender }}
            onComplete={(r) => { setRegResult(r); setRegStep("waivers"); }}
            onBack={() => setRegStep("idle")}
          />
        </div>
      )}

      {regStep === "waivers" && regResult && (
        <div className="bg-white rounded-2xl shadow p-6">
          <h2 className="font-semibold text-jubilee-navy mb-4">Waivers</h2>
          <StepWaivers
            registrationId={regResult.registrationId}
            parentName={parentName}
            onComplete={handleWaiversComplete}
            onBack={() => setRegStep("session")}
          />
        </div>
      )}

      {regStep === "cart" && (
        <div className="bg-white rounded-2xl shadow p-6">
          <h2 className="font-semibold text-jubilee-navy mb-4">Review & Pay</h2>
          <CartCheckout parentId={parentId} />
        </div>
      )}
    </div>
  );
}
