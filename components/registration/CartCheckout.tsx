"use client";
import { useState, useEffect } from "react";
import { getCart, clearCart, type CartItem } from "@/lib/registration-cart";
import Link from "next/link";

interface Props {
  parentId: string;
  onAddAnother?: () => void;
}

export default function CartCheckout({ parentId, onAddAnother }: Props) {
  const [cart, setCart] = useState<CartItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [promoCode, setPromoCode] = useState("");
  const [promoLoading, setPromoLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => { setCart(getCart()); }, []);

  const [payChoice, setPayChoice] = useState<"deposit" | "full">("deposit");

  const confirmed = cart.filter(c => !c.waitlisted);
  const waitlisted = cart.filter(c => c.waitlisted);
  const depositTotal = confirmed.length * 50;
  const fullCommitmentTotal = confirmed.reduce((sum, c) => sum + (c.tuitionCommitmentAmount ?? 575), 0);
  const showFullOption = fullCommitmentTotal > depositTotal;
  const payTotal = payChoice === "full" ? fullCommitmentTotal : depositTotal;

  async function handlePay() {
    setError(""); setLoading(true);
    try {
      const res = await fetch("/api/payments/registration-deposit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          parent_id: parentId,
          registrations: confirmed.map(c => ({
            registration_id: c.registrationId,
            camper_name: c.camperName,
            session_name: c.sessionName,
            amount_today: payChoice === "full" ? (c.tuitionCommitmentAmount ?? 575) : 50,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? "Failed to create payment link"); return; }
      clearCart();
      window.location.href = data.payment_link;
    } catch {
      setError("An unexpected error occurred");
    } finally {
      setLoading(false);
    }
  }

  async function handlePromo(e: React.FormEvent) {
    e.preventDefault();
    setError(""); setPromoLoading(true);
    try {
      const res = await fetch("/api/payments/apply-promo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: promoCode,
          registration_ids: confirmed.map(c => c.registrationId),
        }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? "Invalid promo code"); return; }
      clearCart();
      window.location.href = "/dashboard?registered=1";
    } catch {
      setError("An unexpected error occurred");
    } finally {
      setPromoLoading(false);
    }
  }

  if (cart.length === 0) {
    return (
      <div className="text-center py-10">
        <p className="text-gray-500 mb-4">Your cart is empty.</p>
        <Link href="/dashboard" className="bg-jubilee-navy text-white px-6 py-2.5 rounded-lg font-medium hover:bg-jubilee-gold transition-colors">
          Back to Dashboard
        </Link>
      </div>
    );
  }

  // All campers are waitlisted — no payment needed, show completion state
  if (confirmed.length === 0 && waitlisted.length > 0) {
    return (
      <div className="space-y-5">
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-5">
          <p className="font-semibold text-amber-800 mb-1">You're on the waitlist!</p>
          <p className="text-sm text-amber-700 mb-3">
            {waitlisted.length === 1
              ? `${waitlisted[0].camperName} has been added to the waitlist for ${waitlisted[0].sessionName}.`
              : `${waitlisted.map(w => w.camperName).join(" and ")} have been added to the waitlist.`}
          </p>
          <p className="text-sm text-amber-700">We'll contact you right away if a spot opens up. No payment is required unless a spot becomes available. Check your email for a confirmation.</p>
        </div>
        <Link href="/dashboard" className="block w-full text-center bg-jubilee-navy text-white py-3 rounded-lg font-semibold hover:bg-jubilee-gold transition-colors">
          Back to Dashboard
        </Link>
        {onAddAnother ? (
          <button onClick={() => { clearCart(); onAddAnother(); }} className="block w-full text-center border border-jubilee-navy text-jubilee-navy py-2.5 rounded-lg font-medium hover:bg-jubilee-navy/5 transition-colors">
            + Register Another Camper
          </button>
        ) : (
          <Link href="/register" onClick={() => clearCart()} className="block w-full text-center border border-jubilee-navy text-jubilee-navy py-2.5 rounded-lg font-medium hover:bg-jubilee-navy/5 transition-colors">
            + Register Another Camper
          </Link>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {confirmed.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-jubilee-navy uppercase tracking-wider mb-2">Registrations</p>
          <div className="space-y-2">
            {confirmed.map((item, i) => (
              <div key={i} className="flex items-center justify-between bg-gray-50 rounded-xl p-3">
                <div>
                  <p className="font-medium text-sm text-jubilee-navy">{item.camperName}</p>
                  <p className="text-xs text-gray-500">{item.sessionName}</p>
                </div>
                <span className="text-sm font-semibold text-jubilee-gold">$50</span>
              </div>
            ))}
          </div>
          {showFullOption && (
            <div className="mt-4 border border-gray-200 rounded-xl p-4 space-y-2">
              <p className="text-xs font-semibold text-jubilee-navy uppercase tracking-wider mb-2">How much would you like to pay today?</p>
              <label className="flex items-center gap-3 cursor-pointer">
                <input type="radio" name="payChoice" checked={payChoice === "deposit"} onChange={() => setPayChoice("deposit")} className="accent-jubilee-navy" />
                <div>
                  <span className="text-sm font-medium text-gray-800">${depositTotal} deposit only</span>
                  <span className="text-xs text-gray-500 ml-2">— holds your spot, pay the rest later</span>
                </div>
              </label>
              <label className="flex items-center gap-3 cursor-pointer">
                <input type="radio" name="payChoice" checked={payChoice === "full"} onChange={() => setPayChoice("full")} className="accent-jubilee-navy" />
                <div>
                  <span className="text-sm font-medium text-gray-800">${fullCommitmentTotal} full commitment</span>
                  <span className="text-xs text-gray-500 ml-2">— pay your total commitment now</span>
                </div>
              </label>
            </div>
          )}
          <div className="flex justify-between items-center mt-3 px-1">
            <span className="text-sm font-medium text-gray-600">{payChoice === "full" ? "Total due today" : "Deposit total"}</span>
            <span className="text-lg font-black text-jubilee-navy">${payTotal}</span>
          </div>
        </div>
      )}

      {waitlisted.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
          <p className="text-xs font-semibold text-amber-700 uppercase tracking-wider mb-2">Waitlisted (no payment needed now)</p>
          {waitlisted.map((item, i) => (
            <p key={i} className="text-sm text-amber-800">{item.camperName} — {item.sessionName}</p>
          ))}
        </div>
      )}

      {confirmed.length > 0 && (
        <div className="text-sm text-gray-600 space-y-1">
          <p>Your camper&apos;s spot(s) at camp will not be reserved until the deposit is received. This deposit is fully refundable until 2 weeks prior to the start of camp.</p>
          <p className="text-xs text-gray-400">*Prefer to pay by check or in person? Stop by the Visalia CRC office or mail to 1030 S Linwood St. Visalia CA 93277 with &quot;Camp Jubilee Registration&quot; in the memo line.</p>
        </div>
      )}

      {error && <p className="text-red-600 text-sm">{error}</p>}

      {confirmed.length > 0 && (
        <button onClick={handlePay} disabled={loading} className="w-full bg-jubilee-navy text-white py-3 rounded-lg font-semibold hover:bg-jubilee-gold disabled:opacity-50 transition-colors">
          {loading ? "Redirecting…" : `Pay $${payTotal} with Square →`}
        </button>
      )}

      {onAddAnother ? (
        <button onClick={onAddAnother} className="block w-full text-center border border-jubilee-navy text-jubilee-navy py-2.5 rounded-lg font-medium hover:bg-jubilee-navy/5 transition-colors">
          + Add Another Camper
        </button>
      ) : (
        <Link href="/register" className="block w-full text-center border border-jubilee-navy text-jubilee-navy py-2.5 rounded-lg font-medium hover:bg-jubilee-navy/5 transition-colors">
          + Add Another Camper
        </Link>
      )}

      {confirmed.length > 0 && (
        <form onSubmit={handlePromo} className="flex gap-2">
          <input
            type="text"
            value={promoCode}
            onChange={e => setPromoCode(e.target.value)}
            placeholder="Promo code"
            className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-jubilee-gold uppercase"
          />
          <button type="submit" disabled={promoLoading || !promoCode} className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-200 disabled:opacity-50 transition-colors">
            {promoLoading ? "…" : "Apply"}
          </button>
        </form>
      )}
    </div>
  );
}
