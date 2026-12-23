"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

interface Props {
  onComplete: (user: { id: string; email: string; name: string }) => void;
}

export default function StepAccount({ onComplete }: Props) {
  const [mode, setMode] = useState<"create" | "login">("create");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const inputCls = "w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-jubilee-gold text-sm";
  const labelCls = "block text-sm font-medium text-gray-700 mb-1";

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (password !== confirmPassword) { setError("Passwords do not match"); return; }
    if (password.length < 8) { setError("Password must be at least 8 characters"); return; }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? "Registration failed"); return; }
      const supabase = createClient();
      const { data: signIn, error: signInError } = await supabase.auth.signInWithPassword({ email, password });
      if (signInError) { setError(signInError.message); return; }
      onComplete({ id: signIn.user!.id, email: signIn.user!.email!, name });
    } catch {
      setError("An unexpected error occurred");
    } finally {
      setLoading(false);
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const supabase = createClient();
      const { data, error: signInError } = await supabase.auth.signInWithPassword({ email, password });
      if (signInError) {
        if (signInError.message.includes("Email not confirmed")) {
          setError("Please check your email to confirm your account before signing in.");
        } else {
          setError(signInError.message);
        }
        return;
      }
      onComplete({
        id: data.user!.id,
        email: data.user!.email!,
        name: data.user!.user_metadata?.name ?? "",
      });
    } catch {
      setError("An unexpected error occurred");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>

      {mode === "create" && (
        <div className="bg-jubilee-navy/5 rounded-xl p-4 mb-5 space-y-2">
          <p className="text-xs font-semibold text-jubilee-navy uppercase tracking-wider">Your Family Account includes</p>
          {[
            ["One-click registration next year", "Your info and camper profiles are saved — no re-entering everything."],
            ["Camper store account", "Add funds before camp so your camper can shop during the week."],
            ["Photos & messages during camp", "Staff post updates and photos you can access any time from your account."],
          ].map(([title, detail]) => (
            <div key={title} className="flex gap-2">
              <span className="text-jubilee-gold font-bold mt-0.5">✓</span>
              <div>
                <p className="text-sm font-medium text-jubilee-navy">{title}</p>
                <p className="text-xs text-gray-500">{detail}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {mode === "create" ? (
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className={labelCls}>Full Name <span className="text-red-500">*</span></label>
            <input className={inputCls} value={name} onChange={e => setName(e.target.value)} required placeholder="Jane Smith" />
          </div>
          <div>
            <label className={labelCls}>Email <span className="text-red-500">*</span></label>
            <input className={inputCls} type="email" value={email} onChange={e => setEmail(e.target.value)} required placeholder="jane@example.com" />
          </div>
          <div>
            <label className={labelCls}>Password <span className="text-red-500">*</span></label>
            <input className={inputCls} type="password" value={password} onChange={e => setPassword(e.target.value)} required minLength={8} placeholder="At least 8 characters" />
          </div>
          <div>
            <label className={labelCls}>Confirm Password <span className="text-red-500">*</span></label>
            <input className={inputCls} type="password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} required placeholder="Repeat password" />
          </div>
          {error && <p className="text-red-600 text-sm">{error}</p>}
          <button type="submit" disabled={loading} className="w-full bg-jubilee-navy text-white py-2.5 rounded-lg font-medium hover:bg-jubilee-gold disabled:opacity-50 transition-colors">
            {loading ? "Creating account…" : "Create Account →"}
          </button>
          <p className="text-center text-sm text-gray-500 pt-1">
            Returning family?{" "}
            <button type="button" onClick={() => { setMode("login"); setError(""); }} className="text-jubilee-navy font-medium hover:underline">
              Sign in here
            </button>
          </p>
        </form>
      ) : (
        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className={labelCls}>Email <span className="text-red-500">*</span></label>
            <input className={inputCls} type="email" value={email} onChange={e => setEmail(e.target.value)} required placeholder="jane@example.com" />
          </div>
          <div>
            <label className={labelCls}>Password <span className="text-red-500">*</span></label>
            <input className={inputCls} type="password" value={password} onChange={e => setPassword(e.target.value)} required placeholder="Your password" />
          </div>
          {error && <p className="text-red-600 text-sm">{error}</p>}
          <button type="submit" disabled={loading} className="w-full bg-jubilee-navy text-white py-2.5 rounded-lg font-medium hover:bg-jubilee-gold disabled:opacity-50 transition-colors">
            {loading ? "Signing in…" : "Sign In →"}
          </button>
          <p className="text-center text-sm text-gray-500 pt-1">
            New family?{" "}
            <button type="button" onClick={() => { setMode("create"); setError(""); }} className="text-jubilee-navy font-medium hover:underline">
              Create an account
            </button>
          </p>
        </form>
      )}
    </div>
  );
}
