"use client";

interface Session { id: string; name: string; }

export default function SessionFilter({
  sessions,
  value,
}: {
  sessions: Session[];
  value: string;
}) {
  return (
    <form method="GET">
      <select
        name="session_id"
        defaultValue={value}
        onChange={e => e.target.form!.submit()}
        className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-jubilee-gold"
      >
        <option value="">All Sessions</option>
        {sessions.map(s => (
          <option key={s.id} value={s.id}>{s.name}</option>
        ))}
      </select>
    </form>
  );
}
