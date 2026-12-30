"use client";
import { useState } from "react";

type Props = {
  registrationId: string;
  camperName: string;
  sessionName?: string;
  depositPaid: boolean;
  hasSquareOrder?: boolean;
  // legacy props from registrations page (unused — backend calculates refund)
  status?: string;
  sessionStartDate?: string | null;
  amountPaidCents?: number;
};

export default function CancelRegistrationButton({ registrationId, camperName, sessionName, depositPaid, hasSquareOrder, status }: Props) {
  if (status === "cancelled") return null;
  const [open, setOpen] = useState(false);
  const [issueRefund, setIssueRefund] = useState(depositPaid && hasSquareOrder);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ success: boolean; message: string } | null>(null);

  async function handleConfirm() {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/registrations/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ registration_id: registrationId, issue_refund: issueRefund }),
      });
      const data = await res.json();
      if (!res.ok) {
        setResult({ success: false, message: data.error ?? "Failed to cancel" });
      } else {
        const refundMsg = data.refund
          ? (data.refund.success ? ` ${data.refund.message}.` : ` Note: ${data.refund.message}.`)
          : "";
        setResult({ success: true, message: `Registration cancelled.${refundMsg} Reload the page to see the update.` });
      }
    } catch {
      setResult({ success: false, message: "Unexpected error. Please try again." });
    } finally {
      setLoading(false);
    }
  }

  if (result) {
    return (
      <div className={`text-xs px-3 py-2 rounded-lg ${result.success ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}>
        {result.message}
      </div>
    );
  }

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="text-xs text-red-500 hover:text-red-700 border border-red-200 hover:border-red-400 px-3 py-1 rounded-lg transition-colors"
      >
        Cancel Registration
      </button>

      {open && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4">
            <h3 className="font-bold text-jubilee-navy text-lg">Cancel Registration</h3>
            <p className="text-sm text-gray-600">
              You are about to cancel <span className="font-semibold">{camperName}</span>'s registration for <span className="font-semibold">{sessionName}</span>. This cannot be undone.
            </p>

            {depositPaid && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-sm text-amber-800">
                {hasSquareOrder ? (
                  <>
                    <p className="font-semibold mb-1">Refunds issued automatically:</p>
                    <ul className="list-disc list-inside space-y-0.5 text-xs">
                      <li><span className="font-medium">Registration deposit:</span> 100% if &gt;30 days out, 50% if 14–30 days, none if &lt;14 days</li>
                      <li><span className="font-medium">Store account balance:</span> 100% of all Square top-ups, regardless of timing</li>
                    </ul>
                  </>
                ) : (
                  <p>A deposit was paid but no Square order ID is on file. You'll need to issue the refund manually from Square Dashboard.</p>
                )}
              </div>
            )}

            {depositPaid && hasSquareOrder && (
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={issueRefund}
                  onChange={e => setIssueRefund(e.target.checked)}
                  className="rounded"
                />
                Issue Square refund automatically
              </label>
            )}

            <div className="flex gap-3 pt-2">
              <button
                onClick={() => setOpen(false)}
                className="flex-1 px-4 py-2 border border-gray-200 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-50"
              >
                Keep Registration
              </button>
              <button
                onClick={handleConfirm}
                disabled={loading}
                className="flex-1 px-4 py-2 bg-red-600 text-white rounded-xl text-sm font-medium hover:bg-red-700 disabled:opacity-50"
              >
                {loading ? "Processing…" : "Confirm Cancel"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
