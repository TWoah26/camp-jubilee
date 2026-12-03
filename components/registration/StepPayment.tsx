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
}

export default function StepPayment({ registrationId, camperName, sessionName, parentId, waitlisted, onBack }: Props) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
        <p className="text-sm text-gray-500 mb-5">deposit due today</p>
        <p className="text-xs text-gray-400 mb-5">Fully refundable until 2 weeks before camp.</p>
        {error && <p className="text-red-600 text-sm mb-3">{error}</p>}
        <button
          onClick={handlePay}
          disabled={loading}
          className="w-full bg-jubilee-navy text-white py-3 rounded-lg font-semibold hover:bg-jubilee-gold disabled:opacity-50 transition-colors"
        >
          {loading ? "Redirecting…" : "Pay $50 with Square →"}
        </button>
      </div>
      <p className="text-sm text-center text-gray-500">
        Prefer to pay by check or in person? Contact us at{" "}
        <a href="mailto:info@campjubilee.org" className="text-jubilee-navy hover:underline">info@campjubilee.org</a>{" "}
        or stop by the Visalia CRC office.
      </p>
      <button type="button" onClick={onBack} className="w-full border border-gray-300 text-gray-700 py-2.5 rounded-lg font-medium hover:bg-gray-50 transition-colors">← Back</button>
    </div>
  );
}
