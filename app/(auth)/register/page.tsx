"use client";
import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import StepAccount from "@/components/registration/StepAccount";
import StepParentProfile from "@/components/registration/StepParentProfile";
import StepCamperSelect from "@/components/registration/StepCamperSelect";
import StepCamperProfile from "@/components/registration/StepCamperProfile";
import StepSessionDetails from "@/components/registration/StepSessionDetails";
import StepWaivers from "@/components/registration/StepWaivers";
import StepPayment from "@/components/registration/StepPayment";

interface CartItem {
  registrationId: string;
  camperName: string;
  sessionName: string;
  waitlisted: boolean;
}

const STEP_LABELS = ["Account", "Your Info", "Camper", "Session", "Waivers", "Review & Pay"];

export default function RegisterPage() {
  const [step, setStep] = useState(1);
  const [user, setUser] = useState<{ id: string; email: string; name: string } | null>(null);
  const [parentProfileData, setParentProfileData] = useState<any>(null);
  const [selectedCamperProfile, setSelectedCamperProfile] = useState<{ id: string; first_name: string; last_name: string; gender: string } | null>(null);
  const [registrationResult, setRegistrationResult] = useState<{ registrationId: string; waitlisted: boolean; sessionName: string } | null>(null);
  const [addingNewCamper, setAddingNewCamper] = useState(false);
  const [cart, setCart] = useState<CartItem[]>([]);

  async function handleAccountComplete(u: { id: string; email: string; name: string }) {
    setUser(u);
    try {
      const supabase = createClient();
      const { data } = await supabase.from("users").select("*").eq("id", u.id).single();
      setParentProfileData(data);
    } catch {}
    setStep(2);
  }

  function handleWaiversComplete() {
    if (!registrationResult || !selectedCamperProfile) return;
    setCart(prev => [
      ...prev,
      {
        registrationId: registrationResult.registrationId,
        camperName: selectedCamperProfile.first_name + " " + selectedCamperProfile.last_name,
        sessionName: registrationResult.sessionName,
        waitlisted: registrationResult.waitlisted,
      },
    ]);
    setStep(6);
  }

  function handleAddAnother() {
    setSelectedCamperProfile(null);
    setRegistrationResult(null);
    setAddingNewCamper(false);
    setStep(3);
  }

  return (
    <div className="min-h-screen bg-jubilee-cream">
      <div className="max-w-2xl mx-auto px-4 py-8">
        <div className="text-center mb-8">
          <Link href="/" className="inline-block">
            <span className="font-display font-black text-3xl">
              <span className="text-jubilee-gold">camp</span>
              <span className="text-jubilee-navy"> jubilee</span>
            </span>
          </Link>
          <p className="text-gray-500 text-sm mt-1">Camp Registration</p>
        </div>

        {/* Progress indicator */}
        <div className="flex items-center mb-8">
          {STEP_LABELS.map((label, i) => {
            const stepNum = i + 1;
            const isCompleted = step > stepNum;
            const isActive = step === stepNum;
            return (
              <div key={i} className="flex items-center flex-1 last:flex-none">
                <div className="flex flex-col items-center">
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold transition-colors ${isCompleted ? "bg-green-500 text-white" : isActive ? "bg-jubilee-navy text-white" : "bg-gray-200 text-gray-500"}`}>
                    {isCompleted ? "✓" : stepNum}
                  </div>
                  <span className="hidden md:block text-xs mt-1 font-medium text-gray-500 whitespace-nowrap">{label}</span>
                </div>
                {i < STEP_LABELS.length - 1 && (
                  <div className={`flex-1 h-0.5 mx-1 ${step > stepNum ? "bg-green-500" : "bg-gray-200"}`} />
                )}
              </div>
            );
          })}
        </div>

        {/* Cart badge — visible once something is in the cart */}
        {cart.length > 0 && step !== 6 && (
          <div className="mb-4 bg-jubilee-navy/10 border border-jubilee-navy/20 rounded-xl px-4 py-2 flex items-center justify-between">
            <span className="text-sm text-jubilee-navy font-medium">🛒 {cart.length} camper{cart.length !== 1 ? "s" : ""} in cart</span>
            <button onClick={() => setStep(6)} className="text-xs text-jubilee-navy underline">View cart</button>
          </div>
        )}

        <div className="bg-white rounded-2xl shadow-sm p-6">
          <h2 className="text-lg font-bold text-jubilee-navy mb-5">{STEP_LABELS[step - 1]}</h2>

          {step === 1 && (
            <StepAccount onComplete={handleAccountComplete} />
          )}

          {step === 2 && user && (
            <StepParentProfile
              userId={user.id}
              initialData={parentProfileData}
              onComplete={() => setStep(3)}
            />
          )}

          {step === 3 && user && (
            addingNewCamper ? (
              <StepCamperProfile
                parentId={user.id}
                onComplete={(p) => {
                  setSelectedCamperProfile(p);
                  setAddingNewCamper(false);
                  setStep(4);
                }}
                onBack={() => setAddingNewCamper(false)}
              />
            ) : (
              <StepCamperSelect
                parentId={user.id}
                onSelect={(p) => {
                  setSelectedCamperProfile(p);
                  setStep(4);
                }}
                onAddNew={() => setAddingNewCamper(true)}
              />
            )
          )}

          {step === 4 && selectedCamperProfile && (
            <StepSessionDetails
              camperProfile={selectedCamperProfile}
              onComplete={(r) => {
                setRegistrationResult(r);
                setStep(5);
              }}
              onBack={() => setStep(3)}
            />
          )}

          {step === 5 && registrationResult && user && (
            <StepWaivers
              registrationId={registrationResult.registrationId}
              parentName={user.name}
              onComplete={handleWaiversComplete}
              onBack={() => setStep(4)}
            />
          )}

          {step === 6 && user && (
            <StepCart
              cart={cart}
              parentId={user.id}
              parentName={user.name}
              onAddAnother={handleAddAnother}
            />
          )}
        </div>

        <p className="text-center text-xs text-gray-400 mt-4">
          Questions? <a href="mailto:info@campjubilee.org" className="hover:underline">info@campjubilee.org</a>
        </p>
      </div>
    </div>
  );
}

// ── Cart / checkout step ────────────────────────────────────────────────────

function StepCart({ cart, parentId, parentName, onAddAnother }: {
  cart: CartItem[];
  parentId: string;
  parentName: string;
  onAddAnother: () => void;
}) {
  const [loading, setLoading] = useState(false);
  const [promoCode, setPromoCode] = useState("");
  const [promoLoading, setPromoLoading] = useState(false);
  const [error, setError] = useState("");

  const confirmed = cart.filter(c => !c.waitlisted);
  const waitlisted = cart.filter(c => c.waitlisted);
  const depositTotal = confirmed.length * 50;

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
          })),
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
      window.location.href = "/dashboard?registered=1";
    } catch {
      setError("An unexpected error occurred");
    } finally {
      setPromoLoading(false);
    }
  }

  if (cart.length === 0) {
    return (
      <div className="text-center py-8">
        <p className="text-gray-500 mb-4">No campers added yet.</p>
        <button onClick={onAddAnother} className="bg-jubilee-navy text-white px-6 py-2.5 rounded-lg font-medium hover:bg-jubilee-gold transition-colors">
          Add a Camper →
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Confirmed campers */}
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
          <div className="flex justify-between items-center mt-3 px-1">
            <span className="text-sm font-medium text-gray-600">Deposit total</span>
            <span className="text-lg font-black text-jubilee-navy">${depositTotal}</span>
          </div>
        </div>
      )}

      {/* Waitlisted campers */}
      {waitlisted.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
          <p className="text-xs font-semibold text-amber-700 uppercase tracking-wider mb-2">Waitlisted (no payment needed now)</p>
          {waitlisted.map((item, i) => (
            <div key={i} className="text-sm text-amber-800">
              {item.camperName} — {item.sessionName}
            </div>
          ))}
        </div>
      )}

      {/* Copy */}
      <div className="text-sm text-gray-600 space-y-1">
        <p>Your camper&apos;s spot(s) at camp will not be reserved until the deposit is received. This deposit is fully refundable until 2 weeks prior to the start of camp.</p>
        <p className="text-xs text-gray-400">*Prefer to pay by check or in person? Stop by the Visalia CRC office or mail to 1030 S Linwood St. Visalia CA 93277 with &quot;Camp Jubilee Registration&quot; in the memo line.</p>
      </div>

      {error && <p className="text-red-600 text-sm">{error}</p>}

      {confirmed.length > 0 && (
        <button
          onClick={handlePay}
          disabled={loading}
          className="w-full bg-jubilee-navy text-white py-3 rounded-lg font-semibold hover:bg-jubilee-gold disabled:opacity-50 transition-colors"
        >
          {loading ? "Redirecting…" : `Pay $${depositTotal} with Square →`}
        </button>
      )}

      <button
        onClick={onAddAnother}
        className="w-full border border-jubilee-navy text-jubilee-navy py-2.5 rounded-lg font-medium hover:bg-jubilee-navy/5 transition-colors"
      >
        + Register Another Camper
      </button>

      {confirmed.length > 0 && (
        <form onSubmit={handlePromo} className="flex gap-2">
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
      )}
    </div>
  );
}
