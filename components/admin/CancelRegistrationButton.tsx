"use client";

import { useState } from "react";

interface Props {
  registrationId: string;
  camperName: string;
  depositPaid: boolean;
  status: string;
  sessionStartDate: string | null;
  amountPaidCents: number;
}

function refundInfo(sessionStartDate: string | null, amountPaidCents: number): { pct: number; dollars: string; label: string } {
  if (!sessionStartDate || amountPaidCents === 0) return { pct: 0, dollars: "$0", label: "No refund" };
  const start = new Date(sessionStartDate);
  const today = new Date();
  const daysUntil = Math.ceil((start.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (daysUntil > 30) return { pct: 100, dollars: `$${(amountPaidCents / 100).toFixed(2)}`, label: "Full refund (>30 days out)" };
  if (daysUntil >= 14) return { pct: 50, dollars: `$${(amountPaidCents / 100 * 0.5).toFixed(2)}`, label: "50% refund (14–30 days out)" };
  return { pct: 0, dollars: "$0", label: "No refund (less than 2 weeks out)" };
}

export default function CancelRegistrationButton({ registrationId, camperName, depositPaid, status, sessionStartDate, amountPaidCents }: Props) {
  const [loading, setLoading] = useState(false);

  if (status === "cancelled") {
    return <span className="text-xs text-gray-400">Cancelled</span>;
  }

  async function handleCancel() {
    let issueRefund = false;

    if (depositPaid) {
      const info = refundInfo(sessionStartDate, amountPaidCents);
      const msg = info.pct === 0
        ? `Cancel ${camperName}'s registration?\n\nCancellation policy: ${info.label}.\nNo refund will be issued.\n\nClick OK to cancel.`
        : `Cancel ${camperName}'s registration?\n\nCancellation policy: ${info.label}.\nRefund amount: ${info.dollars}\n\nClick OK to cancel and issue the refund.`;
      if (!confirm(msg)) return;
      issueRefund = info.pct > 0;
    } else {
      if (!confirm(`Cancel ${camperName}'s registration? No payment was made so no refund is needed.`)) return;
    }

    setLoading(true);
    const res = await fetch("/api/admin/registrations/cancel", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ registration_id: registrationId, issue_refund: issueRefund }),
    });
    const data = await res.json();
    setLoading(false);

    if (!res.ok) { alert(`Error: ${data.error}`); return; }

    if (data.refund?.success === false) {
      alert(`Registration cancelled.\n\nRefund note: ${data.refund.message}\n\nPlease handle the refund manually in Square if needed.`);
    } else if (data.refund?.success) {
      alert(`Registration cancelled and ${data.refund.message}.`);
    } else {
      alert("Registration cancelled.");
    }

    window.location.reload();
  }

  return (
    <button
      onClick={handleCancel}
      disabled={loading}
      className="text-xs px-3 py-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 transition-colors disabled:opacity-50 whitespace-nowrap"
    >
      {loading ? "..." : "Cancel Reg"}
    </button>
  );
}
