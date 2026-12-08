"use client";

import { useState } from "react";

interface StaffUser {
  id: string;
  name: string;
  email: string;
  role: string;
}

interface Session {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
}

interface Props {
  staffUsers: StaffUser[];
  enrolledIds: string[];
  activeSession: Session | null;
  sessions: Session[];
}

const ROLE_LABELS: Record<string, string> = {
  staff: "Staff",
  nurse: "Nurse",
  media: "Media",
  store: "Store",
  administrator: "Admin",
};

function fmtDate(d: string) {
  return `${d.slice(5,7)}/${d.slice(8,10)}/${d.slice(2,4)}`;
}

export default function StaffRoster({ staffUsers, enrolledIds, activeSession, sessions }: Props) {
  const [enrolled, setEnrolled] = useState<Set<string>>(new Set(enrolledIds));
  const [loading, setLoading] = useState<string | null>(null);
  const [selectedSessionId, setSelectedSessionId] = useState(activeSession?.id ?? "");
  const [showAdd, setShowAdd] = useState(false);

  const session = sessions.find(s => s.id === selectedSessionId) ?? activeSession;

  async function handleToggle(userId: string) {
    if (!selectedSessionId) return;
    const isEnrolled = enrolled.has(userId);
    setLoading(userId);

    const res = await fetch("/api/admin/staff-sessions", {
      method: isEnrolled ? "DELETE" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user_id: userId, session_id: selectedSessionId }),
    });

    if (res.ok) {
      setEnrolled(prev => {
        const next = new Set(prev);
        isEnrolled ? next.delete(userId) : next.add(userId);
        return next;
      });
    }
    setLoading(null);
  }

  async function handleSessionChange(sessionId: string) {
    setSelectedSessionId(sessionId);
    setShowAdd(false);
    if (!sessionId) { setEnrolled(new Set()); return; }

    const res = await fetch(`/api/admin/staff-sessions?session_id=${sessionId}`);
    if (res.ok) {
      const data = await res.json();
      setEnrolled(new Set((data.enrolled ?? []).map((r: any) => r.user_id)));
    }
  }

  const checkedIn = staffUsers.filter(u => enrolled.has(u.id));
  const notCheckedIn = staffUsers.filter(u => !enrolled.has(u.id));

  return (
    <div className="space-y-4">
      {/* Session selector */}
      <div className="bg-white rounded-2xl shadow p-4">
        <label className="block text-sm font-medium text-gray-700 mb-2">Viewing roster for</label>
        <select
          value={selectedSessionId}
          onChange={e => handleSessionChange(e.target.value)}
          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-jubilee-gold"
        >
          <option value="">— Select a session —</option>
          {sessions.map(s => (
            <option key={s.id} value={s.id}>
              {s.name} ({fmtDate(s.start_date)} – {fmtDate(s.end_date)})
            </option>
          ))}
        </select>
        {session && (
          <p className="text-xs text-gray-500 mt-1">
            {checkedIn.length} of {staffUsers.length} staff checked in for {session.name}
          </p>
        )}
      </div>

      {!selectedSessionId && (
        <p className="text-center text-gray-400 py-8 text-sm">Select a session above to manage its staff roster.</p>
      )}

      {selectedSessionId && (
        <>
          {/* Checked in */}
          {checkedIn.length > 0 && (
            <div className="bg-white rounded-2xl shadow p-5">
              <h3 className="font-semibold text-jubilee-navy mb-3">✅ Checked in ({checkedIn.length})</h3>
              <div className="space-y-2">
                {checkedIn.map(u => (
                  <div key={u.id} className="flex items-center justify-between py-2 border-b last:border-0">
                    <div>
                      <p className="font-medium text-sm text-jubilee-navy">{u.name}</p>
                      <p className="text-xs text-gray-400">{u.email} · <span className="capitalize">{ROLE_LABELS[u.role] ?? u.role}</span></p>
                    </div>
                    <button
                      onClick={() => handleToggle(u.id)}
                      disabled={loading === u.id}
                      className="text-xs px-3 py-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 transition-colors"
                    >
                      {loading === u.id ? "..." : "Remove"}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Add staff — collapsed by default */}
          {notCheckedIn.length > 0 && (
            <div>
              <button
                onClick={() => setShowAdd(v => !v)}
                className="w-full bg-white rounded-2xl shadow p-4 text-jubilee-navy font-medium hover:shadow-md transition-shadow text-left flex items-center justify-between"
              >
                <span>+ Add Staff to Roster ({notCheckedIn.length} not yet added)</span>
                <span>{showAdd ? "▲" : "▼"}</span>
              </button>
              {showAdd && (
                <div className="bg-white rounded-2xl shadow p-5 mt-2 space-y-2">
                  {notCheckedIn.map(u => (
                    <div key={u.id} className="flex items-center justify-between py-2 border-b last:border-0">
                      <div>
                        <p className="font-medium text-sm text-jubilee-navy">{u.name}</p>
                        <p className="text-xs text-gray-400">{u.email} · <span className="capitalize">{ROLE_LABELS[u.role] ?? u.role}</span></p>
                      </div>
                      <button
                        onClick={() => handleToggle(u.id)}
                        disabled={loading === u.id}
                        className="text-xs px-3 py-1.5 rounded-lg bg-jubilee-navy text-white hover:bg-jubilee-gold transition-colors"
                      >
                        {loading === u.id ? "..." : "Add to Roster"}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {staffUsers.length === 0 && (
            <p className="text-center text-gray-400 py-8 text-sm">No staff accounts found. Assign users the Staff role in User Management.</p>
          )}
        </>
      )}
    </div>
  );
}
