"use client";
import { useEffect, useState } from "react";

interface Props {
  camperProfile: { id: string; first_name: string; last_name: string; gender: string };
  onComplete: (result: { registrationId: string; waitlisted: boolean; sessionName: string; tuitionCommitmentAmount: number }) => void;
  onBack: () => void;
}

export default function StepSessionDetails({ camperProfile, onComplete, onBack }: Props) {
  const [sessions, setSessions] = useState<any[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [gradeCompleted, setGradeCompleted] = useState("");
  const [tshirtSize, setTshirtSize] = useState("");
  const [cabinMateRequest, setCabinMateRequest] = useState("");
  const [tuitionCommitment, setTuitionCommitment] = useState("full");
  const [otherAmount, setOtherAmount] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/register/sessions")
      .then(r => r.json())
      .then(d => setSessions(d.sessions ?? []))
      .finally(() => setSessionsLoading(false));
  }, []);

  const inputCls = "w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-jubilee-gold";

  function spotsLabel(session: any) {
    if (session.waitlist_only) return { text: "Waitlist only — no spots available", color: "text-amber-600" };
    const isGirl = camperProfile.gender === "female";
    const capacity = isGirl ? session.girls_capacity : session.boys_capacity;
    const enrolled = isGirl ? session.girls_enrolled : session.boys_enrolled;
    if (capacity === null || capacity === undefined) return null;
    const spots = capacity - enrolled;
    if (spots <= 0) return { text: "Waitlist only", color: "text-amber-600" };
    return { text: `${spots} spot${spots !== 1 ? "s" : ""} available`, color: "text-green-600" };
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedSessionId || !gradeCompleted || !tshirtSize || !tuitionCommitment) {
      setSubmitError("Please complete all required fields"); return;
    }
    setSubmitError(null); setLoading(true);
    try {
      const res = await fetch("/api/register/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          camper_profile_id: camperProfile.id,
          session_id: selectedSessionId,
          grade_completed: parseInt(gradeCompleted),
          tshirt_size: tshirtSize,
          cabin_mate_request: cabinMateRequest,
          tuition_commitment: tuitionCommitment,
          tuition_commitment_amount:
            tuitionCommitment === "full" ? 575 :
            tuitionCommitment === "double" ? 1150 :
            tuitionCommitment === "deposit_only" ? 50 :
            tuitionCommitment === "other" ? (parseFloat(otherAmount) || null) :
            null,
        }),
      });
      const data = await res.json();
      if (!res.ok) { setSubmitError(data.error ?? "Failed to save"); return; }
      const session = sessions.find(s => s.id === selectedSessionId);
      const commitmentAmount =
        tuitionCommitment === "full" ? 575 :
        tuitionCommitment === "double" ? 1150 :
        tuitionCommitment === "deposit_only" ? 50 :
        parseFloat(otherAmount) || 575;
      onComplete({ registrationId: data.registration.id, waitlisted: data.waitlisted, sessionName: session?.name ?? "", tuitionCommitmentAmount: commitmentAmount });
    } catch {
      setSubmitError("An unexpected error occurred");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div>
        <p className="text-xs font-semibold text-jubilee-navy uppercase tracking-wider mb-3">Select a Session</p>
        {sessionsLoading ? (
          <div className="space-y-3">{[0, 1].map(i => <div key={i} className="h-20 bg-gray-100 rounded-xl animate-pulse" />)}</div>
        ) : (
          <div className="space-y-3">
            {sessions.map(session => {
              const spotsInfo = spotsLabel(session);
              const selected = selectedSessionId === session.id;
              return (
                <button
                  key={session.id}
                  type="button"
                  onClick={() => setSelectedSessionId(session.id)}
                  className={`w-full text-left p-4 rounded-xl border-2 transition-colors ${selected ? "border-jubilee-navy bg-jubilee-navy/5" : "border-gray-200 hover:border-jubilee-gold"}`}
                >
                  <p className="font-semibold text-jubilee-navy">{session.name}</p>
                  <p className="text-sm text-gray-500">{session.start_date} – {session.end_date}</p>
                  {spotsInfo && <p className={`text-xs font-medium mt-1 ${spotsInfo.color}`}>{spotsInfo.text}</p>}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {selectedSessionId && (() => {
        const session = sessions.find(s => s.id === selectedSessionId);
        if (!session) return null;
        const isGirl = camperProfile.gender === "female";
        const boysFull = session.boys_capacity !== null && session.boys_capacity !== undefined && session.boys_enrolled >= session.boys_capacity;
        const girlsFull = session.girls_capacity !== null && session.girls_capacity !== undefined && session.girls_enrolled >= session.girls_capacity;
        const myGenderFull = isGirl ? girlsFull : boysFull;
        const isWaitlist = session.waitlist_only || myGenderFull;
        if (!isWaitlist) return null;
        let detail = "You can still complete registration and your camper will be added to the waitlist. We'll contact you right away if a spot opens up. No payment is required now.";
        if (!session.waitlist_only && myGenderFull) {
          detail = `The ${isGirl ? "girls'" : "boys'"} spots are currently full. You can still register and ${camperProfile.first_name} will be added to the ${isGirl ? "girls'" : "boys'"} waitlist. We'll contact you right away if a spot opens up. No payment is required now.`;
        }
        return (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
            <p className="font-semibold text-amber-800 text-sm mb-1">This session is full</p>
            <p className="text-sm text-amber-700">{detail}</p>
          </div>
        );
      })()}

      {selectedSessionId && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Grade Completed <span className="text-red-500">*</span></label>
              <select className={inputCls} value={gradeCompleted} onChange={e => setGradeCompleted(e.target.value)} required>
                <option value="">Select…</option>
                <option value="6">6th Grade Completed</option>
                <option value="7">7th Grade Completed</option>
                <option value="8">8th Grade Completed</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">T-Shirt Size <span className="text-red-500">*</span></label>
              <select className={inputCls} value={tshirtSize} onChange={e => setTshirtSize(e.target.value)} required>
                <option value="">Select…</option>
                {["YS","YM","YL","AS","AM","AL","AXL"].map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Cabin Mate Request</label>
            <textarea className={inputCls + " resize-none"} rows={2} value={cabinMateRequest} onChange={e => setCabinMateRequest(e.target.value)} placeholder="Up to 3 names. They don't need to be registered yet — list them anyway." />
          </div>

          <div className="border border-gray-200 rounded-xl p-4">
            <p className="text-xs font-semibold text-jubilee-navy uppercase tracking-wider mb-3">Tuition</p>
            <div className="text-sm text-gray-600 space-y-2 mb-4">
              <p>Our goal is to make camp an accessible experience for all those who desire to come. At the risk of stating the obvious, camp costs money - $575 per camper, to be exact.</p>
              <p>If your finances allow, we ask that you cover the full cost of your camper.</p>
              <p>If some of your finances need a tax-free place to go, we are so grateful for donations to cover the cost of both your camper as well as other camper(s).</p>
              <p>If your finances do not allow for $575, you can secure your spot at camp with whatever you are able, even for $50 total.</p>
              <p>Regardless of your final payment/donation amount, $50 is what is required now to secure your camper&apos;s bunk at camp.</p>
            </div>
            <p className="text-sm font-medium text-gray-700 mb-2">I can pay:</p>
            <div className="space-y-2">
              {[
                { value: "full", label: "$575 (per camper)" },
                { value: "double", label: "$1,150 (my camper + a donation for a camper)" },
                { value: "deposit_only", label: "$50 Bunk Deposit (only)" },
                { value: "other", label: "Other" },
              ].map(opt => (
                <label key={opt.value} className="flex items-center gap-2 cursor-pointer">
                  <input type="radio" name="tuition" value={opt.value} checked={tuitionCommitment === opt.value} onChange={() => setTuitionCommitment(opt.value)} className="accent-jubilee-navy" />
                  <span className="text-sm">{opt.label}</span>
                </label>
              ))}
              {tuitionCommitment === "other" && (
                <input className={inputCls + " mt-2"} type="number" min="50" step="25" placeholder="Enter amount ($)" value={otherAmount} onChange={e => setOtherAmount(e.target.value)} />
              )}
            </div>
            <div className="mt-4 text-xs text-gray-500 space-y-1">
              <p>While your full balance is not due today, we do ask that you select above which amount your finances allow you to pay so that we can send appropriate payment reminders as camp draws closer.</p>
              <p>*If you can afford some but not all of the $575 fee, please utilize the &quot;Other&quot; selection. If you intend to donate a flat amount, please utilize the &quot;Other&quot; box. We are so grateful for each and every one of you!</p>
            </div>
          </div>
        </>
      )}

      {submitError && <p className="text-red-600 text-sm">{submitError}</p>}
      <div className="flex gap-3">
        <button type="button" onClick={onBack} className="flex-1 border border-gray-300 text-gray-700 py-2.5 rounded-lg font-medium hover:bg-gray-50 transition-colors">← Back</button>
        <button type="submit" disabled={loading || !selectedSessionId} className="flex-1 bg-jubilee-navy text-white py-2.5 rounded-lg font-medium hover:bg-jubilee-gold disabled:opacity-50 transition-colors">
          {loading ? "Saving…" : "Continue to Waivers →"}
        </button>
      </div>
    </form>
  );
}
