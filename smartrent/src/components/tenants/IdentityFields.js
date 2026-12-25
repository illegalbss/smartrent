import FormField from "../FormField";

// Must match TENANT_ID_TYPES on the server (tenantController).
export const ID_TYPES = ["NIN", "Voter's card", "International passport", "Driver's licence", "Other"];

export const NIGERIAN_STATES = [
  "Abia", "Adamawa", "Akwa Ibom", "Anambra", "Bauchi", "Bayelsa", "Benue", "Borno", "Cross River", "Delta",
  "Ebonyi", "Edo", "Ekiti", "Enugu", "FCT (Abuja)", "Gombe", "Imo", "Jigawa", "Kaduna", "Kano", "Katsina",
  "Kebbi", "Kogi", "Kwara", "Lagos", "Nasarawa", "Niger", "Ogun", "Ondo", "Osun", "Oyo", "Plateau", "Rivers",
  "Sokoto", "Taraba", "Yobe", "Zamfara",
];

export const EMPTY_IDENTITY = { idType: "", idNumber: "", homeAddress: "", stateOfOrigin: "" };

export function identityFromTenant(tenant) {
  return {
    idType: tenant?.idType || "",
    idNumber: tenant?.idNumber || "",
    homeAddress: tenant?.homeAddress || "",
    stateOfOrigin: tenant?.stateOfOrigin || "",
  };
}

// Blank boxes are sent as null so a cleared value is really cleared.
export function identityPayload(form) {
  const clean = (v) => (v || "").trim() || null;
  return {
    idType: clean(form.idType),
    idNumber: clean(form.idNumber),
    homeAddress: clean(form.homeAddress),
    stateOfOrigin: clean(form.stateOfOrigin),
  };
}

const selectClass =
  "w-full rounded-xl border border-ink-200 bg-ink-50 px-3.5 py-3 text-sm text-ink-900 outline-none focus:border-brand-500 focus:bg-white focus:ring-2 focus:ring-brand-100";

// ID type & number, home address and state of origin — printed on the Tenant File.
export default function IdentityFields({ form, setForm }) {
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  // Keep an old value visible even if it isn't in today's list.
  const states = form.stateOfOrigin && !NIGERIAN_STATES.includes(form.stateOfOrigin) ? [form.stateOfOrigin, ...NIGERIAN_STATES] : NIGERIAN_STATES;
  return (
    <fieldset className="mb-4 rounded-2xl border border-gold-200 bg-gold-50/40 px-4 pt-3">
      <legend className="px-1.5 text-xs font-bold uppercase tracking-wide text-brand-600">ID & home address (optional)</legend>
      <div className="grid grid-cols-1 gap-x-3 sm:grid-cols-2">
        <div className="mb-4">
          <label htmlFor="idType" className="mb-1.5 block text-sm font-semibold text-ink-700">ID type</label>
          <select id="idType" value={form.idType} onChange={set("idType")} className={selectClass}>
            <option value="">Not provided</option>
            {ID_TYPES.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>
        <FormField label="ID number" name="idNumber" value={form.idNumber} onChange={set("idNumber")} placeholder="e.g. 12345678901" />
      </div>
      <FormField label="Home address" name="homeAddress" value={form.homeAddress} onChange={set("homeAddress")} placeholder="Permanent home address" />
      <div className="mb-4">
        <label htmlFor="stateOfOrigin" className="mb-1.5 block text-sm font-semibold text-ink-700">State of origin</label>
        <select id="stateOfOrigin" value={form.stateOfOrigin} onChange={set("stateOfOrigin")} className={selectClass}>
          <option value="">Not provided</option>
          {states.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>
    </fieldset>
  );
}
