"use client";

import { useState } from "react";

interface Props {
  registrationId: string;
  camperName: string;
  depositPaid: boolean;
  status: string;
}

export default function CancelRegistrationButton({ registrationId, camperName, depositPaid, status }: Props) {
  const [loading, setLoading] = useState(false);

  if (status === "cancelled") {
    return <span className="text-xs text-gray-400">Cancelled</span>;
  }

  async function handleCancel() {
    let issueRefund = false;

    if (depositPaid) {
      const choice = confirm(
        `Cancel ${camperName}'s registration?\n\nA $50 deposit was paid. Click OK to cancel AND issue a refund, or Cancel to go back.`
      );
      if (!choice) return;
      issueRefund = true;
    } else {
      const choice = confirm(`Cancel ${camperName}'s registration? No payment was made so no refund is needed.`);
      if (!choice) return;
    }

    setLoading(true);
    const res = await fetch("/api/admin/registrations/cancel", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ registration_id: registrationId, issue_refund: issueRefund }),
    });
    const data = await res.json();
    setLoading(false);

    if (!res.ok) {
      alert(`Error: ${data.error}`);
      return;
    }

    if (data.refund?.success === false) {
      alert(`Registration cancelled but refund failed: ${data.refund.message}\n\nPlease issue the refund manually in Square.`);
    } else if (data.refund?.success) {
      alert("Registration cancelled and refund issued.");
    } else {
      alert("Registration cancelled.");
    }

    window.location.reload();
  }

  return (
    <button
      onClick={handleCancel}
      disabled={loading}
      className="text-xs px-3 py-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 transition-colors disabled:opacity-50"
    >
      {loading ? "..." : "Cancel"}
    </button>
  );
}
