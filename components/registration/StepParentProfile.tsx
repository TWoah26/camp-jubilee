"use client";
import { useState } from "react";

interface ParentProfile {
  phone: string; alternate_phone: string; address_line1: string; address_line2: string;
  city: string; state: string; zip: string; church: string; school: string;
  how_heard: string; referred_by: string; relationship_to_campers: string;
  ec_first_name: string; ec_last_name: string; ec_email: string;
  ec_phone: string; ec_alt_phone: string; ec_relationship: string;
  insurance_company: string; insurance_phone: string; insurance_subscriber_number: string;
  insurance_group_number: string; insurance_insured_name: string;
}

const REQUIRED: (keyof ParentProfile)[] = [
  "phone", "address_line1", "city", "state", "zip", "church", "school",
  "relationship_to_campers", "ec_first_name", "ec_last_name", "ec_phone", "ec_relationship",
  "insurance_company", "insurance_subscriber_number", "insurance_group_number", "insurance_insured_name",
];

const EMPTY: ParentProfile = {
  phone: "", alternate_phone: "", address_line1: "", address_line2: "",
  city: "", state: "", zip: "", church: "", school: "", how_heard: "", referred_by: "",
  relationship_to_campers: "", ec_first_name: "", ec_last_name: "", ec_email: "",
  ec_phone: "", ec_alt_phone: "", ec_relationship: "",
  insurance_company: "", insurance_phone: "", insurance_subscriber_number: "",
  insurance_group_number: "", insurance_insured_name: "",
};

interface Props {
  userId: string;
  initialData?: Partial<ParentProfile>;
  onComplete: (data: ParentProfile) => void;
}

export default function StepParentProfile({ userId, initialData, onComplete }: Props) {
  const [form, setForm] = useState<ParentProfile>({ ...EMPTY, ...initialData });
  const [errors, setErrors] = useState<Partial<Record<keyof ParentProfile, boolean>>>({});
  const [loading, setLoading] = useState(false);
  const [submitError, setSubmitError] = useState("");

  const set = (key: keyof ParentProfile) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm(f => ({ ...f, [key]: e.target.value }));

  const inputCls = (key?: keyof ParentProfile) =>
    `w-full px-4 py-2.5 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-jubilee-gold ${key && errors[key] ? "border-red-400 bg-red-50" : "border-gray-300"}`;
  const sectionHead = "text-xs font-semibold text-jubilee-navy uppercase tracking-wider mb-3";
  const labelCls = "block text-sm font-medium text-gray-700 mb-1";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const newErrors: Partial<Record<keyof ParentProfile, boolean>> = {};
    REQUIRED.forEach(k => { if (!form[k]?.trim()) newErrors[k] = true; });
    if (Object.keys(newErrors).length > 0) { setErrors(newErrors); return; }
    setErrors({});
    setLoading(true);
    try {
      const res = await fetch("/api/register/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_id: userId, ...form }),
      });
      const data = await res.json();
      if (!res.ok) { setSubmitError(data.error ?? "Failed to save"); return; }
      onComplete(form);
    } catch {
      setSubmitError("An unexpected error occurred");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div>
        <p className={sectionHead}>Contact Information</p>
        <div className="space-y-3">
          <div>
            <label className={labelCls}>Relationship to Camper(s) <span className="text-red-500">*</span></label>
            <input className={inputCls("relationship_to_campers")} value={form.relationship_to_campers} onChange={set("relationship_to_campers")} placeholder="e.g. Parent, Guardian" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Phone <span className="text-red-500">*</span></label>
              <input className={inputCls("phone")} value={form.phone} onChange={set("phone")} placeholder="(559) 000-0000" />
            </div>
            <div>
              <label className={labelCls}>Alternate Phone</label>
              <input className={inputCls()} value={form.alternate_phone} onChange={set("alternate_phone")} placeholder="Optional" />
            </div>
          </div>
          <div>
            <label className={labelCls}>Address <span className="text-red-500">*</span></label>
            <input className={inputCls("address_line1")} value={form.address_line1} onChange={set("address_line1")} placeholder="Street address" />
          </div>
          <div>
            <input className={inputCls()} value={form.address_line2} onChange={set("address_line2")} placeholder="Apt, suite, etc. (optional)" />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-1">
              <label className={labelCls}>City <span className="text-red-500">*</span></label>
              <input className={inputCls("city")} value={form.city} onChange={set("city")} />
            </div>
            <div>
              <label className={labelCls}>State <span className="text-red-500">*</span></label>
              <input className={inputCls("state")} value={form.state} onChange={set("state")} placeholder="CA" maxLength={2} />
            </div>
            <div>
              <label className={labelCls}>ZIP <span className="text-red-500">*</span></label>
              <input className={inputCls("zip")} value={form.zip} onChange={set("zip")} placeholder="93277" />
            </div>
          </div>
        </div>
      </div>

      <div>
        <p className={sectionHead}>Church & School</p>
        <div className="space-y-3">
          <div>
            <label className={labelCls}>Church <span className="text-red-500">*</span></label>
            <input className={inputCls("church")} value={form.church} onChange={set("church")} placeholder="Church name" />
          </div>
          <div>
            <label className={labelCls}>School <span className="text-red-500">*</span></label>
            <input className={inputCls("school")} value={form.school} onChange={set("school")} placeholder="Camper's school" />
          </div>
          <div>
            <label className={labelCls}>How did you hear about us?</label>
            <select className={inputCls()} value={form.how_heard} onChange={set("how_heard")}>
              <option value="">Select…</option>
              <option value="Instagram">Instagram</option>
              <option value="Facebook">Facebook</option>
              <option value="Friend/Family">Friend / Family</option>
              <option value="Church">Church</option>
              <option value="Other">Other</option>
            </select>
          </div>
          {form.how_heard === "Friend/Family" && (
            <div>
              <label className={labelCls}>Who referred you? <span className="text-xs text-gray-400">(they'll receive store credit!)</span></label>
              <input className={inputCls()} value={form.referred_by} onChange={set("referred_by")} placeholder="Their name" />
            </div>
          )}
        </div>
      </div>

      <div>
        <p className={sectionHead}>Emergency Contact</p>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>First Name <span className="text-red-500">*</span></label>
              <input className={inputCls("ec_first_name")} value={form.ec_first_name} onChange={set("ec_first_name")} />
            </div>
            <div>
              <label className={labelCls}>Last Name <span className="text-red-500">*</span></label>
              <input className={inputCls("ec_last_name")} value={form.ec_last_name} onChange={set("ec_last_name")} />
            </div>
          </div>
          <div>
            <label className={labelCls}>Email</label>
            <input className={inputCls()} type="email" value={form.ec_email} onChange={set("ec_email")} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Phone <span className="text-red-500">*</span></label>
              <input className={inputCls("ec_phone")} value={form.ec_phone} onChange={set("ec_phone")} />
            </div>
            <div>
              <label className={labelCls}>Alternate Phone</label>
              <input className={inputCls()} value={form.ec_alt_phone} onChange={set("ec_alt_phone")} />
            </div>
          </div>
          <div>
            <label className={labelCls}>Relationship <span className="text-red-500">*</span></label>
            <input className={inputCls("ec_relationship")} value={form.ec_relationship} onChange={set("ec_relationship")} placeholder="e.g. Spouse, Parent, Sibling" />
          </div>
        </div>
      </div>

      <div>
        <p className={sectionHead}>Insurance Information</p>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Insurance Company <span className="text-red-500">*</span></label>
              <input className={inputCls("insurance_company")} value={form.insurance_company} onChange={set("insurance_company")} />
            </div>
            <div>
              <label className={labelCls}>Insurance Phone</label>
              <input className={inputCls()} value={form.insurance_phone} onChange={set("insurance_phone")} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Subscriber Number <span className="text-red-500">*</span></label>
              <input className={inputCls("insurance_subscriber_number")} value={form.insurance_subscriber_number} onChange={set("insurance_subscriber_number")} />
            </div>
            <div>
              <label className={labelCls}>Group Number <span className="text-red-500">*</span></label>
              <input className={inputCls("insurance_group_number")} value={form.insurance_group_number} onChange={set("insurance_group_number")} />
            </div>
          </div>
          <div>
            <label className={labelCls}>Insured Person's Name <span className="text-red-500">*</span></label>
            <input className={inputCls("insurance_insured_name")} value={form.insurance_insured_name} onChange={set("insurance_insured_name")} />
          </div>
        </div>
      </div>

      {submitError && <p className="text-red-600 text-sm">{submitError}</p>}
      <button type="submit" disabled={loading} className="w-full bg-jubilee-navy text-white py-2.5 rounded-lg font-medium hover:bg-jubilee-gold disabled:opacity-50 transition-colors">
        {loading ? "Saving…" : "Continue →"}
      </button>
    </form>
  );
}
