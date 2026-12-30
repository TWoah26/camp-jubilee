"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

function RecoveryInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [status, setStatus] = useState<"loading" | "error">("loading");
  const [debugInfo, setDebugInfo] = useState<string>("");

  useEffect(() => {
    const supabase = createClient();
    const timeout = setTimeout(() => setStatus("error"), 15000);

    async function handleRecovery() {
      const params: Record<string, string> = {};
      searchParams.forEach((v, k) => { params[k] = v; });
      const hash = window.location.hash;
      const info: string[] = [`params: ${JSON.stringify(params)}`, `hash: ${hash || "(none)"}`];

      // --- Case 1: token_hash flow ---
      const tokenHash = searchParams.get("token_hash");
      const type = searchParams.get("type");
      if (tokenHash && type === "recovery") {
        const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "recovery" });
        if (!error) { router.replace("/reset-password"); return; }
        info.push(`verifyOtp error: ${error.message}`);
        setDebugInfo(info.join(" | "));
        setStatus("error");
        return;
      }

      // --- Case 2: PKCE flow — ?code=xxx in query string ---
      const code = searchParams.get("code");
      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        if (!error) { router.replace("/reset-password"); return; }
        info.push(`exchangeCode error: ${error.message}`);
        setDebugInfo(info.join(" | "));
        setStatus("error");
        return;
      }

      // --- Case 3: Implicit / hash flow — #access_token=xxx in URL fragment ---
      if (hash) {
        const hashParams = new URLSearchParams(hash.replace("#", ""));
        const accessToken = hashParams.get("access_token");
        const refreshToken = hashParams.get("refresh_token") ?? "";
        const hashType = hashParams.get("type");

        if (accessToken && hashType === "recovery") {
          const { error } = await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
          if (!error) { router.replace("/reset-password"); return; }
          info.push(`setSession error: ${error.message}`);
        }
      }

      info.push("no matching case");
      setDebugInfo(info.join(" | "));
      setStatus("error");
    }

    handleRecovery().finally(() => clearTimeout(timeout));
  }, []);

  if (status === "error") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-jubilee-cream p-4">
        <div className="bg-white rounded-2xl shadow-lg p-8 text-center max-w-sm w-full">
          <div className="text-3xl mb-3">⚠️</div>
          <p className="text-jubilee-navy font-semibold mb-1">Link expired or already used</p>
          <p className="text-gray-500 text-sm mb-5">Password reset links can only be used once and expire after 1 hour.</p>
          {debugInfo && <p className="text-xs text-gray-400 mb-3 break-all">{debugInfo}</p>}
          <button
            onClick={() => router.replace("/forgot-password")}
            className="w-full bg-jubilee-navy text-white py-2.5 rounded-lg font-medium hover:bg-jubilee-gold transition-colors"
          >
            Request a new link
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-jubilee-cream p-4">
      <div className="bg-white rounded-2xl shadow-lg p-8 text-center max-w-sm w-full">
        <div className="text-3xl mb-3 animate-pulse">🔐</div>
        <p className="text-jubilee-navy font-semibold">Verifying your link…</p>
        <p className="text-gray-400 text-sm mt-1">You'll be redirected in a moment.</p>
      </div>
    </div>
  );
}

export default function RecoveryPage() {
  return (
    <Suspense>
      <RecoveryInner />
    </Suspense>
  );
}
