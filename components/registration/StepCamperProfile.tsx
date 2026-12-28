"use client";
import { useEffect, useState } from "react";

interface Medication { name: string; dosage: string; frequency: string; is_temporary: boolean; notes: string; }

interface Props {
  parentId: string;
  camperProfileId?: string;
  onComplete: (profile: { id: string; first_name: string; last_name: string; gender: string }) => void;
  onBack: () => void;
}

const emptyMed = (): Medication => ({ name: "", dosage: "", frequency: "", is_temporary: false, notes: "" });

export default function StepCamperProfile({ parentId, camperProfileId, onComplete, onBack }: Props) {
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [dob, setDob] = useState("");
  const [gender, setGender] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [hasAllergies, setHasAllergies] = useState(false);
  const [allergyDetails, setAllergyDetails] = useState("");
  const [hasMedications, setHasMedications] = useState(false);
  const [medications, setMedications] = useState<Medication[]>([]);
  const [hasFoodNeeds, setHasFoodNeeds] = useState(false);
  const [foodNeedsDetails, setFoodNeedsDetails] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!camperProfileId) return;
    fetch("/api/register/camper").then(r => r.json()).then(d => {
      const p = (d.camper_profiles ?? []).find((c: any) => c.id === camperProfileId);
      if (!p) return;
      setFirstName(p.first_name ?? ""); setLastName(p.last_name ?? "");
      setDob(p.date_of_birth ?? ""); setGender(p.gender ?? "");
      setPhone(p.phone ?? ""); setEmail(p.email ?? "");
      setHasAllergies(p.has_allergies ?? false); setAllergyDetails(p.allergy_details ?? "");
      setHasMedications(p.has_medications ?? false); setHasFoodNeeds(p.has_food_needs ?? false);
      setFoodNeedsDetails(p.food_needs_details ?? "");
      setMedications((p.medications ?? []).map((m: any) => ({
        name: m.name, dosage: m.dosage ?? "", frequency: m.frequency ?? "",
        is_temporary: m.is_temporary ?? false, notes: m.notes ?? "",
      })));
    });
  }, [camperProfileId]);

  const inputCls = "w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-jubilee-gold";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!firstName || !lastName || !dob || !gender) { setError("Please fill in all required fields"); return; }
    setError(""); setLoading(true);
    const payload = {
      first_name: firstName, last_name: lastName, date_of_birth: dob, gender, phone, email,
      has_allergies: hasAllergies, allergy_details: allergyDetails,
      has_medications: hasMedications, has_food_needs: hasFoodNeeds,
      food_needs_details: foodNeedsDetails,
      medications: hasMedications ? medications : [],
    };
    try {
      const url = "/api/register/camper";
      const method = camperProfileId ? "PUT" : "POST";
      const body = camperProfileId ? { id: camperProfileId, ...payload } : payload;
      const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? "Failed to save"); return; }
      const profile = camperProfileId ? { id: camperProfileId, first_name: firstName, last_name: lastName, gender } : data.camper_profile;
      onComplete(profile);
    } catch {
      setError("An unexpected error occurred");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">First Name <span className="text-red-500">*</span></label>
          <input className={inputCls} value={firstName} onChange={e => setFirstName(e.target.value)} required />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Last Name <span className="text-red-500">*</span></label>
          <input className={inputCls} value={lastName} onChange={e => setLastName(e.target.value)} required />
        </div>
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Date of Birth <span className="text-red-500">*</span></label>
        <input className={inputCls} type="date" value={dob} onChange={e => setDob(e.target.value)} required />
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">Gender <span className="text-red-500">*</span></label>
        <div className="flex gap-4">
          {["male", "female"].map(g => (
            <label key={g} className="flex items-center gap-2 cursor-pointer">
              <input type="radio" name="gender" value={g} checked={gender === g} onChange={() => setGender(g)} className="accent-jubilee-navy" />
              <span className="text-sm capitalize">{g}</span>
            </label>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Camper Phone</label>
          <input className={inputCls} value={phone} onChange={e => setPhone(e.target.value)} />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Camper Email</label>
          <input className={inputCls} type="email" value={email} onChange={e => setEmail(e.target.value)} />
        </div>
      </div>

      <div className="border border-gray-200 rounded-xl p-4 space-y-3">
        <p className="text-sm font-semibold text-jubilee-navy">Allergies</p>
        <div className="flex gap-4">
          {[true, false].map(v => (
            <label key={String(v)} className="flex items-center gap-2 cursor-pointer">
              <input type="radio" name="has_allergies" checked={hasAllergies === v} onChange={() => setHasAllergies(v)} className="accent-jubilee-navy" />
              <span className="text-sm">{v ? "Yes" : "No"}</span>
            </label>
          ))}
        </div>
        {hasAllergies && (
          <textarea className={inputCls + " resize-none"} rows={2} placeholder="Describe allergies…" value={allergyDetails} onChange={e => setAllergyDetails(e.target.value)} />
        )}
      </div>

      <div className="border border-gray-200 rounded-xl p-4 space-y-3">
        <p className="text-sm font-semibold text-jubilee-navy">Medications</p>
        <div className="flex gap-4">
          {[true, false].map(v => (
            <label key={String(v)} className="flex items-center gap-2 cursor-pointer">
              <input type="radio" name="has_meds" checked={hasMedications === v} onChange={() => {
                setHasMedications(v);
                if (v && medications.length === 0) setMedications([emptyMed()]);
              }} className="accent-jubilee-navy" />
              <span className="text-sm">{v ? "Yes" : "No"}</span>
            </label>
          ))}
        </div>
        {hasMedications && (
          <div className="space-y-3">
            {medications.map((med, i) => (
              <div key={i} className="bg-gray-50 rounded-lg p-3 space-y-2">
                <div className="grid grid-cols-3 gap-2">
                  <input className={inputCls} placeholder="Medication name" value={med.name} onChange={e => setMedications(ms => ms.map((m, j) => j === i ? { ...m, name: e.target.value } : m))} />
                  <input className={inputCls} placeholder="Dosage" value={med.dosage} onChange={e => setMedications(ms => ms.map((m, j) => j === i ? { ...m, dosage: e.target.value } : m))} />
                  <input className={inputCls} placeholder="Frequency" value={med.frequency} onChange={e => setMedications(ms => ms.map((m, j) => j === i ? { ...m, frequency: e.target.value } : m))} />
                </div>
                <label className="flex items-center gap-2 text-sm text-gray-600">
                  <input type="checkbox" checked={med.is_temporary} onChange={e => setMedications(ms => ms.map((m, j) => j === i ? { ...m, is_temporary: e.target.checked } : m))} className="accent-jubilee-navy" />
                  Temporary — e.g. antibiotics, not a permanent medication
                </label>
                <input className={inputCls} placeholder="Notes (optional)" value={med.notes} onChange={e => setMedications(ms => ms.map((m, j) => j === i ? { ...m, notes: e.target.value } : m))} />
                <button type="button" onClick={() => setMedications(ms => ms.filter((_, j) => j !== i))} className="text-red-500 text-xs hover:underline">Remove</button>
              </div>
            ))}
            <button type="button" onClick={() => setMedications(ms => [...ms, emptyMed()])} className="text-jubilee-navy text-sm hover:underline">+ Add Medication</button>
          </div>
        )}
      </div>

      <div className="border border-gray-200 rounded-xl p-4 space-y-3">
        <p className="text-sm font-semibold text-jubilee-navy">Food Needs</p>
        <div className="flex gap-4">
          {[true, false].map(v => (
            <label key={String(v)} className="flex items-center gap-2 cursor-pointer">
              <input type="radio" name="has_food" checked={hasFoodNeeds === v} onChange={() => setHasFoodNeeds(v)} className="accent-jubilee-navy" />
              <span className="text-sm">{v ? "Yes" : "No"}</span>
            </label>
          ))}
        </div>
        {hasFoodNeeds && (
          <textarea className={inputCls + " resize-none"} rows={2} placeholder="Describe food needs…" value={foodNeedsDetails} onChange={e => setFoodNeedsDetails(e.target.value)} />
        )}
      </div>

      {error && <p className="text-red-600 text-sm">{error}</p>}
      <div className="flex gap-3">
        <button type="button" onClick={onBack} className="flex-1 border border-gray-300 text-gray-700 py-2.5 rounded-lg font-medium hover:bg-gray-50 transition-colors">← Back</button>
        <button type="submit" disabled={loading} className="flex-1 bg-jubilee-navy text-white py-2.5 rounded-lg font-medium hover:bg-jubilee-gold disabled:opacity-50 transition-colors">
          {loading ? "Saving…" : "Continue →"}
        </button>
      </div>
    </form>
  );
}
