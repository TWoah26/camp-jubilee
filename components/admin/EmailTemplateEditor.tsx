"use client";
import { useState } from "react";

interface Template {
  key: string;
  name: string;
  subject: string;
  body: string;
}

const VARS_BY_KEY: Record<string, string[]> = {
  registration_confirmed:    ["parent_name", "camper_name", "session_name", "session_dates", "tuition_commitment"],
  registration_waitlisted:   ["parent_name", "camper_name", "session_name", "session_dates"],
  registration_waitlist_promoted: ["parent_name", "camper_name", "session_name", "session_dates"],
  "60_day_reminder":         ["parent_name", "camper_name", "session_name", "session_dates"],
  "30_day_reminder":         ["parent_name", "camper_name", "session_name", "session_dates"],
  "2_week_reminder":         ["parent_name", "camper_name", "session_name", "session_dates"],
  "1_week_reminder":         ["parent_name", "camper_name", "session_name", "session_dates"],
  camp_is_soon:              ["parent_name", "camper_name", "session_name", "session_dates"],
  store_credit_added:        ["parent_name", "camper_name", "amount_added", "new_balance"],
};

const SEND_TIMING: Record<string, string> = {
  registration_confirmed:    "Sent when deposit payment is received",
  registration_waitlisted:   "Sent when a camper is added to the waitlist",
  registration_waitlist_promoted: "Sent when you promote a camper off the waitlist",
  "60_day_reminder":         "Sent 60 days before camp starts",
  "30_day_reminder":         "Sent 30 days before camp starts",
  "2_week_reminder":         "Sent 2 weeks before camp starts",
  "1_week_reminder":         "Sent 1 week before camp starts",
  camp_is_soon:              "Sent when registered within 7 days of camp",
  store_credit_added:        "Sent when store credit is added to a camper's account",
};

export default function EmailTemplateEditor({ templates }: { templates: Template[] }) {
  const [editing, setEditing] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, { subject: string; body: string }>>({});
  const [saving, setSaving] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  function startEdit(t: Template) {
    setDrafts(d => ({ ...d, [t.key]: { subject: t.subject, body: t.body } }));
    setEditing(t.key);
  }

  function cancelEdit() {
    setEditing(null);
  }

  async function saveTemplate(key: string) {
    const draft = drafts[key];
    if (!draft) return;
    setSaving(key);
    try {
      const res = await fetch(`/api/admin/email-templates/${key}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      const data = await res.json();
      if (!res.ok) { alert(data.error ?? "Failed to save"); return; }
      setEditing(null);
      setSaved(key);
      setTimeout(() => setSaved(null), 3000);
    } finally {
      setSaving(null);
    }
  }

  // Merge saved drafts back so the displayed subject/body reflects local edits after save
  const merged = templates.map(t =>
    drafts[t.key] && t.key !== editing ? { ...t, ...drafts[t.key] } : t
  );

  return (
    <div className="space-y-4">
      {merged.map(t => (
        <div key={t.key} className="bg-white rounded-2xl shadow">
          <div className="p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="font-semibold text-jubilee-navy">{t.name}</h3>
                <p className="text-xs text-gray-400 mt-0.5">{SEND_TIMING[t.key] ?? "Automated email"}</p>
              </div>
              {saved === t.key ? (
                <span className="text-xs text-green-600 font-semibold mt-1">✓ Saved</span>
              ) : editing !== t.key ? (
                <button
                  onClick={() => startEdit(t)}
                  className="text-xs text-jubilee-navy hover:text-jubilee-gold font-semibold shrink-0"
                >
                  Edit
                </button>
              ) : null}
            </div>

            {editing === t.key ? (
              <div className="mt-4 space-y-3">
                {/* Variable chips */}
                <div className="flex flex-wrap gap-1.5">
                  {(VARS_BY_KEY[t.key] ?? []).map(v => (
                    <span key={v} className="text-xs bg-jubilee-gold/10 text-jubilee-gold border border-jubilee-gold/30 px-2 py-0.5 rounded font-mono">
                      {`{{${v}}}`}
                    </span>
                  ))}
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">Subject</label>
                  <input
                    type="text"
                    value={drafts[t.key]?.subject ?? ""}
                    onChange={e => setDrafts(d => ({ ...d, [t.key]: { ...d[t.key], subject: e.target.value } }))}
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-jubilee-gold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">Body</label>
                  <textarea
                    value={drafts[t.key]?.body ?? ""}
                    onChange={e => setDrafts(d => ({ ...d, [t.key]: { ...d[t.key], body: e.target.value } }))}
                    rows={10}
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-jubilee-gold"
                  />
                  <p className="text-xs text-gray-400 mt-1">Use **bold** for bold text. Variables above are replaced automatically when the email sends.</p>
                </div>

                <div className="flex gap-2">
                  <button
                    onClick={() => saveTemplate(t.key)}
                    disabled={saving === t.key}
                    className="px-4 py-2 bg-jubilee-navy text-white text-sm font-medium rounded-lg hover:bg-jubilee-navy/90 disabled:opacity-50"
                  >
                    {saving === t.key ? "Saving…" : "Save"}
                  </button>
                  <button
                    onClick={cancelEdit}
                    className="px-4 py-2 bg-gray-100 text-gray-600 text-sm font-medium rounded-lg hover:bg-gray-200"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-3 space-y-1">
                <p className="text-xs text-gray-500"><span className="font-medium">Subject:</span> {t.subject}</p>
                <p className="text-xs text-gray-400 whitespace-pre-line line-clamp-2">{t.body}</p>
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
