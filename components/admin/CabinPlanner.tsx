"use client";

import { useState, useRef } from "react";

interface Cabin {
  id: string;
  session_id: string;
  name: string;
  counselor_name: string | null;
  created_at: string;
}

interface Camper {
  id: string;
  first_name: string;
  last_name: string;
  cabin: string | null;
  counselor_name: string | null;
}

interface Props {
  sessionId: string;
  initialCabins: Cabin[];
  initialCampers: Camper[];
}

export default function CabinPlanner({ sessionId, initialCabins, initialCampers }: Props) {
  const [cabins, setCabins] = useState<Cabin[]>(initialCabins);
  // Local assignment state: camperId → cabinId | null
  // null means explicitly unassigned; undefined means unchanged from server
  const [assignments, setAssignments] = useState<Map<string, string | null>>(() => {
    const map = new Map<string, string | null>();
    for (const c of initialCampers) {
      const cabinObj = initialCabins.find(cab => cab.name === c.cabin);
      map.set(c.id, cabinObj?.id ?? null);
    }
    return map;
  });
  const [savedAssignments, setSavedAssignments] = useState<Map<string, string | null>>(() => {
    const map = new Map<string, string | null>();
    for (const c of initialCampers) {
      const cabinObj = initialCabins.find(cab => cab.name === c.cabin);
      map.set(c.id, cabinObj?.id ?? null);
    }
    return map;
  });

  const [campers] = useState<Camper[]>(initialCampers);
  const [draggedCamperId, setDraggedCamperId] = useState<string | null>(null);
  const [dragOverTarget, setDragOverTarget] = useState<string | null>(null);
  const [addingCabin, setAddingCabin] = useState(false);
  const [newCabinName, setNewCabinName] = useState("");
  const [newCabinCounselor, setNewCabinCounselor] = useState("");
  const [saving, setSaving] = useState(false);
  const [cabinSaving, setCabinSaving] = useState(false);
  const [cabinError, setCabinError] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saved" | "error">("idle");

  const hasUnsavedChanges = (() => {
    for (const [camperId, cabinId] of assignments) {
      if (savedAssignments.get(camperId) !== cabinId) return true;
    }
    return false;
  })();

  function getCabinForCamper(camperId: string): string | null {
    return assignments.get(camperId) ?? null;
  }

  const unassigned = campers.filter(c => getCabinForCamper(c.id) === null);
  const campersInCabin = (cabinId: string) => campers.filter(c => getCabinForCamper(c.id) === cabinId);

  // --- Save all assignments ---
  async function saveAssignments() {
    setSaving(true);
    setSaveStatus("idle");
    try {
      // Find changed assignments
      const changed: { camper_id: string; cabin_id: string | null }[] = [];
      for (const [camperId, cabinId] of assignments) {
        if (savedAssignments.get(camperId) !== cabinId) {
          changed.push({ camper_id: camperId, cabin_id: cabinId });
        }
      }
      await Promise.all(
        changed.map(({ camper_id, cabin_id }) =>
          fetch("/api/admin/cabins/assign", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ camper_id, cabin_id }),
          })
        )
      );
      setSavedAssignments(new Map(assignments));
      setSaveStatus("saved");
      setTimeout(() => setSaveStatus("idle"), 2500);
    } catch {
      setSaveStatus("error");
    }
    setSaving(false);
  }

  // --- Cabin CRUD (immediate — needed to drag into) ---
  async function createCabin() {
    if (!newCabinName.trim()) return;
    setCabinSaving(true);
    setCabinError(null);
    try {
      const res = await fetch("/api/admin/cabins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session_id: sessionId, name: newCabinName.trim(), counselor_name: newCabinCounselor.trim() || null }),
      });
      const json = await res.json();
      if (res.ok) {
        setCabins(prev => [...prev, json]);
        setNewCabinName("");
        setNewCabinCounselor("");
        setAddingCabin(false);
      } else {
        setCabinError(json?.error ?? `Error ${res.status}`);
      }
    } catch (e) {
      setCabinError("Network error — check your connection");
    }
    setCabinSaving(false);
  }

  async function updateCabinField(cabinId: string, field: "name" | "counselor_name", value: string) {
    const cabin = cabins.find(c => c.id === cabinId);
    if (!cabin) return;
    const trimmed = value.trim();
    const current = field === "name" ? cabin.name : (cabin.counselor_name ?? "");
    if (trimmed === current) return;

    const res = await fetch("/api/admin/cabins", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: cabinId, [field]: trimmed || null }),
    });
    if (res.ok) {
      const updated = await res.json();
      setCabins(prev => prev.map(c => c.id === cabinId ? updated : c));
    }
  }

  async function deleteCabin(cabinId: string) {
    const cabin = cabins.find(c => c.id === cabinId);
    if (!cabin) return;
    if (!confirm(`Delete cabin "${cabin.name}"? All campers will be unassigned.`)) return;

    const res = await fetch("/api/admin/cabins", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: cabinId }),
    });
    if (res.ok) {
      setCabins(prev => prev.filter(c => c.id !== cabinId));
      // Move all campers from this cabin to unassigned in local state
      setAssignments(prev => {
        const next = new Map(prev);
        for (const [camperId, cid] of next) {
          if (cid === cabinId) next.set(camperId, null);
        }
        return next;
      });
      setSavedAssignments(prev => {
        const next = new Map(prev);
        for (const [camperId, cid] of next) {
          if (cid === cabinId) next.set(camperId, null);
        }
        return next;
      });
    }
  }

  // --- Drag and Drop (local state only) ---
  function onDragStart(camperId: string) {
    setDraggedCamperId(camperId);
  }

  function onDragEnd() {
    setDraggedCamperId(null);
    setDragOverTarget(null);
  }

  function onDrop(targetCabinId: string | null) {
    if (!draggedCamperId) return;
    setAssignments(prev => new Map(prev).set(draggedCamperId, targetCabinId));
    setDraggedCamperId(null);
    setDragOverTarget(null);
  }

  return (
    <div className="space-y-4">
      {/* Top bar */}
      <div className="flex items-center gap-3">
        <button
          onClick={saveAssignments}
          disabled={saving || !hasUnsavedChanges}
          className="px-4 py-2 bg-jubilee-green text-white text-sm font-semibold rounded-lg disabled:opacity-40 hover:bg-jubilee-green-dark transition-colors"
        >
          {saving ? "Saving…" : "Save Assignments"}
        </button>
        {hasUnsavedChanges && saveStatus === "idle" && (
          <span className="text-sm text-amber-500 font-medium">Unsaved changes</span>
        )}
        {saveStatus === "saved" && (
          <span className="text-sm text-jubilee-green font-medium">Saved!</span>
        )}
        {saveStatus === "error" && (
          <span className="text-sm text-red-500 font-medium">Save failed — try again</span>
        )}
      </div>

      {/* Board */}
      <div className="flex gap-4 overflow-x-auto pb-4 items-start">
        {/* Unassigned column */}
        <div
          className={`flex-shrink-0 w-56 bg-white rounded-2xl shadow p-4 transition-all ${
            dragOverTarget === "unassigned" ? "ring-2 ring-jubilee-green" : ""
          }`}
          onDragOver={e => { e.preventDefault(); setDragOverTarget("unassigned"); }}
          onDragLeave={() => setDragOverTarget(null)}
          onDrop={e => { e.preventDefault(); onDrop(null); }}
        >
          <h2 className="font-bold text-jubilee-navy text-sm uppercase tracking-wide mb-3">
            Unassigned ({unassigned.length})
          </h2>
          <div className="space-y-2 min-h-[40px]">
            {unassigned.map(camper => (
              <CamperCard
                key={camper.id}
                camper={camper}
                isDragging={draggedCamperId === camper.id}
                onDragStart={() => onDragStart(camper.id)}
                onDragEnd={onDragEnd}
              />
            ))}
            {unassigned.length === 0 && (
              <p className="text-xs text-gray-400 text-center py-2">All assigned</p>
            )}
          </div>
        </div>

        {/* Cabin columns */}
        {cabins.map(cabin => (
          <CabinColumn
            key={cabin.id}
            cabin={cabin}
            campers={campersInCabin(cabin.id)}
            isDragOver={dragOverTarget === cabin.id}
            draggingCamperId={draggedCamperId}
            onDragOver={() => setDragOverTarget(cabin.id)}
            onDragLeave={() => setDragOverTarget(null)}
            onDrop={() => onDrop(cabin.id)}
            onDragStart={onDragStart}
            onDragEnd={onDragEnd}
            onUpdateField={(field, value) => updateCabinField(cabin.id, field, value)}
            onDelete={() => deleteCabin(cabin.id)}
          />
        ))}

        {/* Add Cabin */}
        <div className="flex-shrink-0 w-56">
          {addingCabin ? (
            <div className="bg-white rounded-2xl shadow p-4 space-y-3">
              <h2 className="font-bold text-jubilee-navy text-sm uppercase tracking-wide">New Cabin</h2>
              <input
                autoFocus
                className="w-full border border-gray-200 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-jubilee-green"
                placeholder="Cabin name"
                value={newCabinName}
                onChange={e => setNewCabinName(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter") createCabin(); if (e.key === "Escape") setAddingCabin(false); }}
              />
              <input
                className="w-full border border-gray-200 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-jubilee-green"
                placeholder="Counselor name (optional)"
                value={newCabinCounselor}
                onChange={e => setNewCabinCounselor(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter") createCabin(); if (e.key === "Escape") setAddingCabin(false); }}
              />
              {cabinError && (
                <p className="text-xs text-red-500 bg-red-50 rounded px-2 py-1">{cabinError}</p>
              )}
              <div className="flex gap-2">
                <button
                  onClick={createCabin}
                  disabled={cabinSaving || !newCabinName.trim()}
                  className="flex-1 bg-jubilee-green text-white text-sm py-1.5 rounded-lg disabled:opacity-50 hover:bg-jubilee-green-dark transition-colors"
                >
                  {cabinSaving ? "Adding…" : "Add"}
                </button>
                <button
                  onClick={() => { setAddingCabin(false); setNewCabinName(""); setNewCabinCounselor(""); setCabinError(null); }}
                  className="flex-1 border border-gray-200 text-gray-500 text-sm py-1.5 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={() => setAddingCabin(true)}
              className="w-full border-2 border-dashed border-gray-200 rounded-2xl p-4 text-gray-400 hover:border-jubilee-green hover:text-jubilee-green transition-colors text-sm font-medium"
            >
              + Add Cabin
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function CabinColumn({
  cabin,
  campers,
  isDragOver,
  draggingCamperId,
  onDragOver,
  onDragLeave,
  onDrop,
  onDragStart,
  onDragEnd,
  onUpdateField,
  onDelete,
}: {
  cabin: Cabin;
  campers: Camper[];
  isDragOver: boolean;
  draggingCamperId: string | null;
  onDragOver: () => void;
  onDragLeave: () => void;
  onDrop: () => void;
  onDragStart: (id: string) => void;
  onDragEnd: () => void;
  onUpdateField: (field: "name" | "counselor_name", value: string) => void;
  onDelete: () => void;
}) {
  const nameRef = useRef<HTMLInputElement>(null);
  const counselorRef = useRef<HTMLInputElement>(null);

  return (
    <div
      className={`flex-shrink-0 w-56 bg-white rounded-2xl shadow p-4 transition-all ${
        isDragOver ? "ring-2 ring-jubilee-green" : ""
      }`}
      onDragOver={e => { e.preventDefault(); onDragOver(); }}
      onDragLeave={onDragLeave}
      onDrop={e => { e.preventDefault(); onDrop(); }}
    >
      <div className="mb-3 space-y-1.5">
        <div className="flex items-center gap-1">
          <input
            ref={nameRef}
            defaultValue={cabin.name}
            className="flex-1 font-bold text-jubilee-navy text-sm bg-transparent border-b border-transparent hover:border-gray-200 focus:border-jubilee-green focus:outline-none py-0.5"
            onBlur={e => onUpdateField("name", e.target.value)}
            onKeyDown={e => { if (e.key === "Enter") nameRef.current?.blur(); }}
          />
          <button
            onClick={onDelete}
            className="text-gray-300 hover:text-red-400 transition-colors text-xs flex-shrink-0"
            title="Delete cabin"
          >
            ✕
          </button>
        </div>
        <input
          ref={counselorRef}
          defaultValue={cabin.counselor_name ?? ""}
          placeholder="Counselor name"
          className="w-full text-xs text-gray-400 bg-transparent border-b border-transparent hover:border-gray-200 focus:border-jubilee-green focus:outline-none py-0.5 placeholder:text-gray-300"
          onBlur={e => onUpdateField("counselor_name", e.target.value)}
          onKeyDown={e => { if (e.key === "Enter") counselorRef.current?.blur(); }}
        />
        <p className="text-xs text-gray-300">{campers.length} camper{campers.length !== 1 ? "s" : ""}</p>
      </div>

      <div className="space-y-2 min-h-[40px]">
        {campers.map(camper => (
          <CamperCard
            key={camper.id}
            camper={camper}
            isDragging={draggingCamperId === camper.id}
            onDragStart={() => onDragStart(camper.id)}
            onDragEnd={onDragEnd}
          />
        ))}
        {campers.length === 0 && (
          <p className="text-xs text-gray-300 text-center py-3 border-2 border-dashed border-gray-100 rounded-lg">
            Drop here
          </p>
        )}
      </div>
    </div>
  );
}

function CamperCard({
  camper,
  isDragging,
  onDragStart,
  onDragEnd,
}: {
  camper: Camper;
  isDragging: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
}) {
  return (
    <div
      draggable
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      className={`bg-jubilee-sage/20 border border-jubilee-sage/30 rounded-lg px-3 py-2 cursor-grab active:cursor-grabbing select-none transition-opacity ${
        isDragging ? "opacity-40" : "hover:bg-jubilee-sage/30"
      }`}
    >
      <p className="text-sm font-medium text-jubilee-navy leading-tight">
        {camper.first_name} {camper.last_name}
      </p>
    </div>
  );
}
