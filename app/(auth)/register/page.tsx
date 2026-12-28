"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { getCart, addToCart, clearCart, type CartItem } from "@/lib/registration-cart";
import StepAccount from "@/components/registration/StepAccount";
import StepParentProfile from "@/components/registration/StepParentProfile";
import StepCamperSelect from "@/components/registration/StepCamperSelect";
import StepCamperProfile from "@/components/registration/StepCamperProfile";
import StepSessionDetails from "@/components/registration/StepSessionDetails";
import StepWaivers from "@/components/registration/StepWaivers";
import StepPayment from "@/components/registration/StepPayment";
import CartCheckout from "@/components/registration/CartCheckout";

const STEP_LABELS = ["Account", "Your Info", "Camper", "Session", "Waivers", "Review & Pay"];

export default function RegisterPage() {
  const [step, setStep] = useState(1);
  const [user, setUser] = useState<{ id: string; email: string; name: string } | null>(null);
  const [parentProfileData, setParentProfileData] = useState<any>(null);
  const [selectedCamperProfile, setSelectedCamperProfile] = useState<{ id: string; first_name: string; last_name: string; gender: string } | null>(null);
  const [registrationResult, setRegistrationResult] = useState<{ registrationId: string; waitlisted: boolean; sessionName: string; tuitionCommitmentAmount: number } | null>(null);
  const [addingNewCamper, setAddingNewCamper] = useState(false);
  const [cart, setCart] = useState<CartItem[]>([]);

  useEffect(() => { setCart(getCart()); }, []);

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
    const item = {
      registrationId: registrationResult.registrationId,
      camperName: selectedCamperProfile.first_name + " " + selectedCamperProfile.last_name,
      sessionName: registrationResult.sessionName,
      waitlisted: registrationResult.waitlisted,
    };
    addToCart({ ...item, tuitionCommitmentAmount: registrationResult.tuitionCommitmentAmount });
    setCart(getCart());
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
          {step === 1 && (
            <p className="text-gray-500 text-sm mt-3 max-w-sm mx-auto leading-relaxed">
              Your <strong className="text-jubilee-navy">Family Account</strong> keeps all your campers, payments, and camp communications in one place — and makes returning next year a one-click process.
            </p>
          )}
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
                  // Return to camper list so they can add another or click Register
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
            <CartCheckout parentId={user.id} onAddAnother={handleAddAnother} />
          )}
        </div>

        <p className="text-center text-xs text-gray-400 mt-4">
          Questions? <a href="mailto:office@campjubilee.org" className="hover:underline">office@campjubilee.org</a>
        </p>
      </div>
    </div>
  );
}

