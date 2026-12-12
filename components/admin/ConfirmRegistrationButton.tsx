"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

interface Props {
  registrationId: string;
  camperName: string;
  status: string;
}

export default function ConfirmRegistrationButton({ registrationId, camperName, status }: Props) {
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  if (status !== "pending_payment") return null;

  async function handleConfirm() {
    if (!confirm(`Mark ${camperName}'s registration as paid? Use this for check payments or if Square callback failed.`)) return;
    setLoading(true);
    try {
      const res = await fetch("/api/admin/registrations/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ registration_id: registrationId }),
      });
      const data = await res.json();
      if (!res.ok) { alert(data.error ?? "Failed to confirm"); return; }
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <button
      onClick={handleConfirm}
      disabled={loading}
      className="text-xs text-green-600 hover:text-green-800 font-medium disabled:opacity-50"
    >
      {loading ? "…" : "Mark Paid"}
    </button>
  );
}
