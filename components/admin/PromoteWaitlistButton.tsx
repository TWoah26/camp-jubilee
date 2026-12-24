"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

interface Props {
  registrationId: string;
  camperName: string;
  status: string;
}

export default function PromoteWaitlistButton({ registrationId, camperName, status }: Props) {
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  if (status !== "waitlisted") return null;

  async function handlePromote() {
    if (!confirm(`Move ${camperName} off the waitlist and onto the main roster? They'll receive an email letting them know a spot opened up.`)) return;
    setLoading(true);
    try {
      const res = await fetch("/api/admin/registrations/promote-waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ registration_id: registrationId }),
      });
      const data = await res.json();
      if (!res.ok) { alert(data.error ?? "Failed to promote"); return; }
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <button
      onClick={handlePromote}
      disabled={loading}
      className="text-xs text-jubilee-navy hover:text-jubilee-gold font-semibold disabled:opacity-50"
    >
      {loading ? "…" : "Move to Roster →"}
    </button>
  );
}
