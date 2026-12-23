"use client";
import { useState } from "react";
import Link from "next/link";

interface Props {
  registrationId: string;
  camperName: string;
  sessionName: string;
  parentId: string;
  waitlisted: boolean;
  onBack: () => void;
  onComplete?: () => void;
}

export default function StepPayment({ registrationId, camperName, sessionName, parentId, waitlisted, onBack, onComplete }: Props) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [promoCode, setPromoCode] = useState("");
  const [promoLoading, setPromoLoading] = useState(false);

  if (waitlisted) {
    return (
      <div className="text-center py-8">
        <div className="text-4xl mb-4">🕐</div>
        <h2 className="text-xl font-bold text-jubilee-navy mb-2">You're on the Waitlist</h2>
        <p className="text-gray-600 mb-6 max-w-sm mx-auto">
          You have been added to the waitlist for <strong>{sessionName}</strong>. No payment is needed right now — we will contact you if a spot opens up.
        </p>
        <Link href="/dashboard" className="inline-block bg-jubilee-navy text-white px-6 py-2.5 rounded-lg font-medium hover:bg-jubilee-gold transition-colors">
          Back to Dashboard
        </Link>
      </div>
    );
  }

  async function handlePromo(e: React.FormEvent) {
    e.preventDefault();
    setError(null); setPromoLoading(true);
    try {
      const res = await fetch("/api/payments/apply-promo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: promoCode, registration_id: registrationId }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? "Invalid promo code"); return; }
      window.location.href = "/dashboard?registered=1";
    } catch {
      setError("An unexpected error occurred");
    } finally {
      setPromoLoading(false);
    }
  }

  async function handlePay() {
    setError(null); setLoading(true);
    try {
      const res = await fetch("/api/payments/registration-deposit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          registration_id: registrationId,
          parent_id: parentId,
          camper_name: camperName,
          session_name: sessionName,
        }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? "Failed to create payment link"); return; }
      window.location.href = data.payment_link;
    } catch {
      setError("An unexpected error occurred");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl shadow p-6">
        <h2 className="text-lg font-bold text-jubilee-navy mb-1">Secure {camperName}'s Spot</h2>
        <p className="text-sm text-gray-500 mb-4">{sessionName}</p>
        <div className="text-3xl font-black text-jubilee-gold mb-1">$50</div>
        <p className="text-sm text-gray-500 mb-3">deposit due today</p>
        <div className="text-sm text-gray-600 space-y-2 mb-5">
          <p>Your camper&apos;s spot(s) at camp will not be reserved until the deposit is received. This deposit is fully refundable until 2 weeks prior to the start of camp.</p>
          <p className="text-xs text-gray-400">*If you&apos;d prefer to pay in person and/or with a check, feel free to stop by the Visalia CRC office or mailed to 1030 S Linwood St. Visalia CA 93277 with &quot;Camp Jubilee Registration&quot; in the memo line.</p>
        </div>
        {error && <p className="text-red-600 text-sm mb-3">{error}</p>}
        <button
          onClick={handlePay}
          disabled={loading}
          className="w-full bg-jubilee-navy text-white py-3 rounded-lg font-semibold hover:bg-jubilee-gold disabled:opacity-50 transition-colors"
        >
          {loading ? "Redirecting…" : "Pay $50 with Square →"}
        </button>

        <form onSubmit={handlePromo} className="mt-4 flex gap-2">
          <input
            type="text"
            value={promoCode}
            onChange={e => setPromoCode(e.target.value)}
            placeholder="Promo code"
            className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-jubilee-gold uppercase"
          />
          <button
            type="submit"
            disabled={promoLoading || !promoCode}
            className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-200 disabled:opacity-50 transition-colors"
          >
            {promoLoading ? "…" : "Apply"}
          </button>
        </form>
      </div>
      <p className="text-sm text-center text-gray-500">
        Questions? Email us at{" "}
        <a href="mailto:office@campjubilee.org" className="text-jubilee-navy hover:underline">office@campjubilee.org</a>
      </p>
      <button type="button" onClick={onBack} className="w-full border border-gray-300 text-gray-700 py-2.5 rounded-lg font-medium hover:bg-gray-50 transition-colors">← Back</button>
    </div>
  );
}
