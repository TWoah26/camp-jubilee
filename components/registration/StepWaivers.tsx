"use client";
import { useState } from "react";

interface Props {
  registrationId: string;
  parentName: string;
  onComplete: () => void;
  onBack: () => void;
}

export default function StepWaivers({ registrationId, parentName, onComplete, onBack }: Props) {
  const [medicalAgreed, setMedicalAgreed] = useState(false);
  const [generalAgreed, setGeneralAgreed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleConfirm() {
    setError(null); setLoading(true);
    try {
      const res = await fetch("/api/register/waivers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ registration_id: registrationId }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? "Failed to save"); return; }
      onComplete();
    } catch {
      setError("An unexpected error occurred");
    } finally {
      setLoading(false);
    }
  }

  const waiverBox = "bg-gray-50 rounded-xl p-4 mb-3";

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-500">Signed by: <span className="font-medium text-gray-800">{parentName}</span></p>

      <div className={waiverBox}>
        <h3 className="font-semibold text-jubilee-navy mb-2">Medical Treatment Authorization</h3>
        <p className="text-sm text-gray-700 leading-relaxed mb-3">
          Should it be necessary for my student to receive medical treatment, I hereby give the adult sponsors permission to use reasonable judgement in obtaining medical services. I also give permission to the physician selected to render necessary and appropriate medical treatment. I will not hold Visalia Christian Reformed Church, Whisper Canyon Christian Camp, or the adult sponsors responsible for anything that happens to my child in activities associated with Camp Jubilee.
        </p>
        <label className="flex items-start gap-2 cursor-pointer">
          <input type="checkbox" checked={medicalAgreed} onChange={e => setMedicalAgreed(e.target.checked)} className="mt-0.5 accent-jubilee-navy" />
          <span className="text-sm font-medium text-gray-700">I agree to the Medical Treatment Authorization above</span>
        </label>
      </div>

      <div className={waiverBox}>
        <h3 className="font-semibold text-jubilee-navy mb-2">General Permission & Release</h3>
        <p className="text-sm text-gray-700 leading-relaxed mb-3">
          I hereby give permission for my child/children to participate in Visalia Christian Reformed Church's camp ministry, Camp Jubilee. Having read and understood all the information on this form, I hereby allow my child to attend camp this summer. I hereby authorize Camp Jubilee, its representatives, and employees the right to take photographs of my camper(s) and/or my property in connection with camp-related publications and websites. I authorize Camp Jubilee to use photographs of my camper(s) for any lawful purpose, including publicity, illustration, and web content. I also release Camp Jubilee and its employees from liability for any claims by me or any third party in connection with my participation or the participation of the undersigned minor children.
        </p>
        <label className="flex items-start gap-2 cursor-pointer">
          <input type="checkbox" checked={generalAgreed} onChange={e => setGeneralAgreed(e.target.checked)} className="mt-0.5 accent-jubilee-navy" />
          <span className="text-sm font-medium text-gray-700">I agree to the General Permission & Release above</span>
        </label>
      </div>

      {error && <p className="text-red-600 text-sm">{error}</p>}
      <div className="flex gap-3">
        <button type="button" onClick={onBack} className="flex-1 border border-gray-300 text-gray-700 py-2.5 rounded-lg font-medium hover:bg-gray-50 transition-colors">← Back</button>
        <button
          type="button"
          onClick={handleConfirm}
          disabled={!medicalAgreed || !generalAgreed || loading}
          className="flex-1 bg-jubilee-navy text-white py-2.5 rounded-lg font-medium hover:bg-jubilee-gold disabled:opacity-50 transition-colors"
        >
          {loading ? "Saving…" : "Confirm & Continue →"}
        </button>
      </div>
    </div>
  );
}
