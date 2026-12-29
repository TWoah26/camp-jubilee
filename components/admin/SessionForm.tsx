"use client";

import { useState } from "react";
import type { Session } from "@/types";
import { formatCurrency } from "@/lib/utils";

interface SessionStat { revenue: number; camperCount: number; boys: number; girls: number }
interface Props {
  sessions: Session[];
  archivedSessions?: Session[];
  sessionStats?: Record<string, SessionStat>;
}

export default function SessionForm({ sessions, archivedSessions = [], sessionStats = {} }: Props) {
  const [loading, setLoading] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [showArchives, setShowArchives] = useState(false);
  const [form, setForm] = useState({ name: "", start_date: "", end_date: "", deposit_amount: "", tuition_amount: "", deposit_due_date: "", tuition_due_date: "", boys_capacity: "", girls_capacity: "" });
  const [depositDueWithReg, setDepositDueWithReg] = useState(true);
  const [editingCapacity, setEditingCapacity] = useState<string | null>(null);
  const [capacityForm, setCapacityForm] = useState<{ boys: string; girls: string }>({ boys: "", girls: "" });

  const handleToggle = async (sessionId: string, field: "is_active" | "show_cabin_info" | "waitlist_only", current: boolean) => {
    setLoading(`${sessionId}-${field}`);
    await fetch("/api/admin/session/toggle", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ session_id: sessionId, field, value: !current }),
    });
    setLoading(null);
    window.location.reload();
  };

  const handleReopen = async (sessionId: string) => {
    if (!confirm("Reopen this session? This will mark it as active again.")) return;
    setLoading(`${sessionId}-reopen`);
    await fetch("/api/admin/session/reopen", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ session_id: sessionId }),
    });
    setLoading(null);
    window.location.reload();
  };

  const handleArchive = async (sessionId: string, archive: boolean) => {
    const msg = archive
      ? "Archive this session? It will be hidden from the active list."
      : "Unarchive this session? It will appear in your active list again.";
    if (!confirm(msg)) return;
    setLoading(`${sessionId}-archive`);
    await fetch("/api/admin/session/archive", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ session_id: sessionId, archived: archive }),
    });
    setLoading(null);
    window.location.reload();
  };

  const handleSaveCapacity = async (sessionId: string) => {
    setLoading(`${sessionId}-capacity`);
    await fetch("/api/admin/session/update", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        session_id: sessionId,
        boys_capacity: capacityForm.boys ? parseInt(capacityForm.boys) : null,
        girls_capacity: capacityForm.girls ? parseInt(capacityForm.girls) : null,
      }),
    });
    setLoading(null);
    setEditingCapacity(null);
    window.location.reload();
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading("create");
    await fetch("/api/admin/session/create", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        deposit_amount: parseFloat(form.deposit_amount) || 0,
        tuition_amount: parseFloat(form.tuition_amount) || 0,
        deposit_due_date: depositDueWithReg ? null : form.deposit_due_date || null,
        boys_capacity: form.boys_capacity ? parseInt(form.boys_capacity) : null,
        girls_capacity: form.girls_capacity ? parseInt(form.girls_capacity) : null,
      }),
    });
    setLoading(null);
    window.location.reload();
  };

  return (
    <div className="space-y-4">
      {sessions.map(s => (
        <div key={s.id} className="bg-white rounded-2xl shadow p-5">
          <div className="flex justify-between items-start mb-4">
            <div>
              <h3 className="font-semibold text-jubilee-navy text-lg">{s.name}</h3>
              <p className="text-sm text-gray-500">{s.start_date} – {s.end_date}</p>
            </div>
            <div className="flex gap-2 items-center">
              {s.session_closed && <span className="bg-gray-200 text-gray-600 text-xs px-2 py-1 rounded-full">Closed</span>}
              {s.waitlist_only && !s.session_closed && <span className="bg-orange-100 text-orange-700 text-xs px-2 py-1 rounded-full">Waitlist Only</span>}
              {s.is_active && !s.session_closed && !s.waitlist_only && <span className="bg-jubilee-navy text-white text-xs px-2 py-1 rounded-full">Active</span>}
              {!s.is_active && !s.session_closed && <span className="bg-jubilee-gold/20 text-jubilee-brown text-xs px-2 py-1 rounded-full">Upcoming</span>}
            </div>
          </div>

          {/* Enrollment stats */}
          <div className="mb-4">
            <div className="flex gap-3 text-sm flex-wrap">
              <div className="bg-blue-50 rounded-lg px-3 py-2 min-w-[90px]">
                <p className="text-xs text-gray-500">Boys</p>
                <p className="font-semibold text-blue-700">
                  {sessionStats[s.id]?.boys ?? 0}
                  {s.boys_capacity != null && <span className="text-gray-400 font-normal"> / {s.boys_capacity}</span>}
                </p>
              </div>
              <div className="bg-pink-50 rounded-lg px-3 py-2 min-w-[90px]">
                <p className="text-xs text-gray-500">Girls</p>
                <p className="font-semibold text-pink-700">
                  {sessionStats[s.id]?.girls ?? 0}
                  {s.girls_capacity != null && <span className="text-gray-400 font-normal"> / {s.girls_capacity}</span>}
                </p>
              </div>
              {sessionStats[s.id] && (
                <div className="bg-jubilee-navy/10 rounded-lg px-3 py-2 min-w-[110px]">
                  <p className="text-xs text-gray-500">Fees Collected</p>
                  <p className="font-semibold text-jubilee-navy">{formatCurrency(sessionStats[s.id].revenue)}</p>
                </div>
              )}
              <button
                onClick={() => { setEditingCapacity(s.id); setCapacityForm({ boys: s.boys_capacity?.toString() ?? "", girls: s.girls_capacity?.toString() ?? "" }); }}
                className="text-xs text-jubilee-navy underline self-center"
              >
                {s.boys_capacity == null && s.girls_capacity == null ? "Set capacity limits" : "Edit limits"}
              </button>
            </div>
            {editingCapacity === s.id && (
              <div className="mt-3 flex gap-3 items-end">
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Boys capacity</label>
                  <input type="number" min="0" className="border border-gray-300 rounded-lg px-3 py-2 text-sm w-28 focus:outline-none focus:ring-2 focus:ring-jubilee-gold" value={capacityForm.boys} onChange={e => setCapacityForm(f => ({ ...f, boys: e.target.value }))} placeholder="No limit" />
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Girls capacity</label>
                  <input type="number" min="0" className="border border-gray-300 rounded-lg px-3 py-2 text-sm w-28 focus:outline-none focus:ring-2 focus:ring-jubilee-gold" value={capacityForm.girls} onChange={e => setCapacityForm(f => ({ ...f, girls: e.target.value }))} placeholder="No limit" />
                </div>
                <button onClick={() => handleSaveCapacity(s.id)} disabled={loading === `${s.id}-capacity`} className="px-4 py-2 bg-jubilee-navy text-white text-sm rounded-lg font-medium hover:bg-jubilee-gold disabled:opacity-50">
                  {loading === `${s.id}-capacity` ? "Saving…" : "Save"}
                </button>
                <button onClick={() => setEditingCapacity(null)} className="px-3 py-2 text-sm text-gray-500 hover:text-gray-700">Cancel</button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 mb-4 text-sm">
            <div className="bg-gray-50 rounded-lg p-3">
              <p className="text-gray-500">Deposit</p>
              <p className="font-semibold">{formatCurrency(s.deposit_amount)}</p>
              <p className="text-xs text-gray-400">{s.deposit_due_date ? `Due ${s.deposit_due_date}` : "Due with registration"}</p>
            </div>
            <div className="bg-gray-50 rounded-lg p-3">
              <p className="text-gray-500">Registration Fee</p>
              <p className="font-semibold">{formatCurrency(s.tuition_amount)}</p>
              {s.tuition_due_date && <p className="text-xs text-gray-400">Due {s.tuition_due_date}</p>}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {s.session_closed ? (
              <button
                onClick={() => handleReopen(s.id)}
                disabled={loading !== null}
                className="px-4 py-2 rounded-lg text-sm font-medium transition-colors bg-jubilee-navy text-white hover:bg-jubilee-gold"
              >
                {loading === `${s.id}-reopen` ? "..." : "Reopen Session"}
              </button>
            ) : (
              <button
                onClick={() => handleToggle(s.id, "is_active", s.is_active)}
                disabled={loading !== null}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${s.is_active ? "bg-red-100 text-red-700 hover:bg-red-200" : "bg-jubilee-navy text-white hover:bg-jubilee-gold"}`}
              >
                {loading === `${s.id}-is_active` ? "..." : s.is_active ? "Deactivate Session" : "Activate Session"}
              </button>
            )}
            <button
              onClick={() => handleToggle(s.id, "waitlist_only", s.waitlist_only)}
              disabled={loading !== null}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${s.waitlist_only ? "bg-orange-100 text-orange-700 hover:bg-orange-200" : "bg-gray-100 text-gray-600 hover:bg-gray-200"}`}
              title={s.waitlist_only ? "All new registrations go to waitlist. Click to allow normal registration again." : "Lock camp — all new registrations will go to waitlist instead of confirming."}
            >
              {loading === `${s.id}-waitlist_only` ? "..." : s.waitlist_only ? "Waitlist Mode ON" : "Lock to Waitlist"}
            </button>
            <button
              onClick={() => handleToggle(s.id, "show_cabin_info", s.show_cabin_info)}
              disabled={loading !== null}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${s.show_cabin_info ? "bg-yellow-100 text-yellow-700 hover:bg-yellow-200" : "bg-blue-100 text-blue-700 hover:bg-blue-200"}`}
            >
              {loading === `${s.id}-show_cabin_info` ? "..." : s.show_cabin_info ? "Hide Cabin Info" : "Reveal Cabin Info"}
            </button>
            <button
              onClick={() => handleArchive(s.id, true)}
              disabled={loading !== null}
              className="px-4 py-2 rounded-lg text-sm font-medium transition-colors bg-gray-100 text-gray-600 hover:bg-gray-200"
            >
              {loading === `${s.id}-archive` ? "..." : "Archive"}
            </button>
          </div>
        </div>
      ))}

      {archivedSessions.length > 0 && (
        <div>
          <button
            onClick={() => setShowArchives(!showArchives)}
            className="w-full bg-gray-100 rounded-2xl p-4 text-gray-600 font-medium hover:bg-gray-200 transition-colors text-left flex items-center justify-between"
          >
            <span>📦 Archived Sessions ({archivedSessions.length})</span>
            <span>{showArchives ? "▲" : "▼"}</span>
          </button>
          {showArchives && (
            <div className="mt-3 space-y-3">
              {archivedSessions.map(s => (
                <div key={s.id} className="bg-white rounded-2xl shadow p-5 opacity-70">
                  <div className="flex justify-between items-start mb-2">
                    <div>
                      <h3 className="font-semibold text-jubilee-navy text-lg">{s.name}</h3>
                      <p className="text-sm text-gray-500">{s.start_date} – {s.end_date}</p>
                    </div>
                    <span className="bg-gray-200 text-gray-500 text-xs px-2 py-1 rounded-full">Archived</span>
                  </div>
                  {sessionStats[s.id] && (
                    <div className="flex gap-4 mb-3 text-sm">
                      <div className="bg-jubilee-green/10 rounded-lg px-3 py-2">
                        <p className="text-xs text-gray-500">Enrolled</p>
                        <p className="font-semibold text-jubilee-green">{sessionStats[s.id].camperCount} camper{sessionStats[s.id].camperCount !== 1 ? "s" : ""}</p>
                      </div>
                      <div className="bg-jubilee-navy/10 rounded-lg px-3 py-2">
                        <p className="text-xs text-gray-500">Fees Collected</p>
                        <p className="font-semibold text-jubilee-navy">{formatCurrency(sessionStats[s.id].revenue)}</p>
                      </div>
                    </div>
                  )}
                  <button
                    onClick={() => handleArchive(s.id, false)}
                    disabled={loading !== null}
                    className="px-4 py-2 rounded-lg text-sm font-medium bg-jubilee-navy/10 text-jubilee-navy hover:bg-jubilee-navy/20 transition-colors"
                  >
                    {loading === `${s.id}-archive` ? "..." : "Unarchive"}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <button
        onClick={() => setShowNew(!showNew)}
        className="w-full bg-white rounded-2xl shadow p-4 text-jubilee-navy font-medium hover:shadow-md transition-shadow text-left"
      >
        + Create New Session
      </button>

      {showNew && (
        <form onSubmit={handleCreate} className="bg-white rounded-2xl shadow p-5 space-y-4">
          <h3 className="font-semibold text-jubilee-navy">New Session</h3>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Session Name</label>
            <input
              type="text"
              value={form.name}
              onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
              placeholder="Summer 2026"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-jubilee-gold"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Start Date</label>
              <input
                type="date"
                value={form.start_date}
                onChange={e => {
                  const start = e.target.value;
                  setForm(f => ({
                    ...f,
                    start_date: start,
                    end_date: f.end_date < start ? start : f.end_date,
                  }));
                }}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-jubilee-gold"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">End Date</label>
              <input
                type="date"
                value={form.end_date}
                min={form.start_date || undefined}
                onChange={e => setForm(f => ({ ...f, end_date: e.target.value }))}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-jubilee-gold"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Deposit Amount ($)</label>
            <input
              type="number"
              value={form.deposit_amount}
              onChange={e => setForm(f => ({ ...f, deposit_amount: e.target.value }))}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-jubilee-gold"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Deposit Due Date</label>
            <label className="flex items-center gap-2 mb-2 cursor-pointer">
              <input
                type="checkbox"
                checked={depositDueWithReg}
                onChange={e => setDepositDueWithReg(e.target.checked)}
                className="accent-jubilee-navy"
              />
              <span className="text-sm text-gray-600">Due with registration</span>
            </label>
            {!depositDueWithReg && (
              <input
                type="date"
                value={form.deposit_due_date}
                onChange={e => setForm(f => ({ ...f, deposit_due_date: e.target.value }))}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-jubilee-gold"
              />
            )}
          </div>

          {[
            { name: "tuition_amount", label: "Full Registration Fee ($)", type: "number" },
            { name: "tuition_due_date", label: "Registration Fee Due Date", type: "date" },
          ].map(field => (
            <div key={field.name}>
              <label className="block text-sm font-medium text-gray-700 mb-1">{field.label}</label>
              <input
                type={field.type}
                value={(form as any)[field.name]}
                onChange={e => setForm(f => ({ ...f, [field.name]: e.target.value }))}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-jubilee-gold"
              />
            </div>
          ))}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Boys Capacity</label>
              <input type="number" min="0" placeholder="No limit" value={form.boys_capacity} onChange={e => setForm(f => ({ ...f, boys_capacity: e.target.value }))} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-jubilee-gold" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Girls Capacity</label>
              <input type="number" min="0" placeholder="No limit" value={form.girls_capacity} onChange={e => setForm(f => ({ ...f, girls_capacity: e.target.value }))} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-jubilee-gold" />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading === "create"}
            className="bg-jubilee-navy text-white px-6 py-2.5 rounded-lg text-sm font-medium"
          >
            {loading === "create" ? "Creating..." : "Create Session"}
          </button>
        </form>
      )}
    </div>
  );
}
