"use client";
import { useEffect, useState } from "react";

interface Props {
  parentId: string;
  onSelect: (profile: any) => void;
  onAddNew: () => void;
}

export default function StepCamperSelect({ parentId, onSelect, onAddNew }: Props) {
  const [profiles, setProfiles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/register/camper")
      .then(r => r.json())
      .then(d => setProfiles(d.camper_profiles ?? []))
      .catch(() => setError("Failed to load campers"))
      .finally(() => setLoading(false));
  }, [parentId]);

  if (loading) return (
    <div className="space-y-3">
      {[0, 1].map(i => <div key={i} className="h-20 bg-gray-100 rounded-2xl animate-pulse" />)}
    </div>
  );

  return (
    <div className="space-y-4">
      {error && <p className="text-red-600 text-sm">{error}</p>}
      {profiles.length === 0 ? (
        <div className="text-center py-8 text-gray-500">
          <p className="mb-4">No campers added yet. Add your first camper below.</p>
        </div>
      ) : (
        <>
          <p className="text-sm text-gray-500 mb-3">Select a camper to pick their session and complete their registration.</p>
          <div className="space-y-3">
            {profiles.map((profile: any) => (
              <div key={profile.id} className="bg-white rounded-2xl shadow p-4 flex items-center justify-between">
                <div>
                  <p className="font-semibold text-jubilee-navy">{profile.first_name} {profile.last_name}</p>
                  <p className="text-sm text-gray-500">{profile.date_of_birth} · {profile.gender}</p>
                </div>
                <button
                  onClick={() => onSelect(profile)}
                  className="bg-jubilee-navy text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-jubilee-gold transition-colors"
                >
                  Select →
                </button>
              </div>
            ))}
          </div>
        </>
      )}
      <button
        onClick={onAddNew}
        className="w-full border-2 border-dashed border-jubilee-gold text-jubilee-navy py-3 rounded-xl font-medium hover:bg-jubilee-gold/10 transition-colors"
      >
        + Add New Camper
      </button>
    </div>
  );
}
