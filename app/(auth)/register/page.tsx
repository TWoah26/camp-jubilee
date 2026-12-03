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

const STEP_LABELS = ["Account", "Your Info", "Camper", "Session", "Waivers", "Payment"];

export default function RegisterPage() {
  const [step, setStep] = useState(1);
  const [user, setUser] = useState<{ id: string; email: string; name: string } | null>(null);
  const [parentProfileData, setParentProfileData] = useState<any>(null);
  const [selectedCamperProfile, setSelectedCamperProfile] = useState<{ id: string; first_name: string; last_name: string; gender: string } | null>(null);
  const [registrationResult, setRegistrationResult] = useState<{ registrationId: string; waitlisted: boolean; sessionName: string } | null>(null);
  const [addingNewCamper, setAddingNewCamper] = useState(false);

  async function handleAccountComplete(u: { id: string; email: string; name: string }) {
    setUser(u);
    try {
      const supabase = createClient();
      const { data } = await supabase.from("users").select("*").eq("id", u.id).single();
      setParentProfileData(data);
    } catch {}
    setStep(2);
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
              onComplete={() => setStep(6)}
              onBack={() => setStep(4)}
            />
          )}

          {step === 6 && registrationResult && user && selectedCamperProfile && (
            <StepPayment
              registrationId={registrationResult.registrationId}
              camperName={selectedCamperProfile.first_name}
              sessionName={registrationResult.sessionName}
              parentId={user.id}
              waitlisted={registrationResult.waitlisted}
              onBack={() => setStep(5)}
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
