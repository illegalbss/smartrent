import { useEffect, useState } from "react";
import { FaBook, FaTrash } from "react-icons/fa";
import DashboardShell from "../../../components/dashboard/DashboardShell";
import { formatDate } from "../../../components/dashboard/UiKit";
import PageHero from "../../../components/dashboard/PageHero";
import ConfirmDialog from "../../../components/ConfirmDialog";
import { STAFF_NAV } from "../../../config/navigation";
import { houseRulesApi } from "../../../api/houseRules";
import { propertiesApi } from "../../../api/properties";

export default function HouseRules() {
  const [rules, setRules] = useState(null);
  const [properties, setProperties] = useState([]);
  const [target, setTarget] = useState(""); // "" = general
  const [content, setContent] = useState("");
  const [error, setError] = useState("");
  const [saveMsg, setSaveMsg] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  function load() {
    Promise.all([houseRulesApi.listForStaff(), propertiesApi.list()])
      .then(([rulesRes, propsRes]) => {
        setRules(rulesRes.data);
        setProperties(propsRes.data);
      })
      .catch((err) => setError(err.message));
  }

  useEffect(load, []);

  useEffect(() => {
    if (!rules) return;
    const match = rules.find((r) => (target ? r.propertyId === target : !r.propertyId));
    setContent(match?.content || "");
  }, [target, rules]);

  async function handleSave() {
    setSaving(true);
    setSaveMsg("");
    setError("");
    try {
      await houseRulesApi.upsert({ content, propertyId: target || undefined });
      setSaveMsg("Saved.");
      load();
      setTimeout(() => setSaveMsg(""), 3000);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    try {
      await houseRulesApi.remove(deleteTarget.id);
      setDeleteTarget(null);
      setContent("");
      load();
    } catch (err) {
      setError(err.message);
      setDeleteTarget(null);
    }
  }

  const currentRecord = rules?.find((r) => (target ? r.propertyId === target : !r.propertyId));

  const hasRules = (id) => !!rules?.some((r) => (id ? r.propertyId === id : !r.propertyId));
  const targetName = target ? properties.find((p) => p.id === target)?.name || "property" : "All properties";

  return (
    <DashboardShell navItems={STAFF_NAV} hideHeading title="House Rules" subtitle="Written rules tenants must follow">
      <PageHero
        icon={FaBook}
        eyebrow="For your tenants"
        title="House rules"
        subtitle="Rules tenants see on their dashboard. Set general rules, or different rules for one property."
        stats={[
          { label: "Rule sets", value: rules ? rules.length : "…" },
          { label: "Properties with own rules", value: rules ? rules.filter((r) => r.propertyId).length : "…" },
          { label: "General rules", value: rules ? (hasRules("") ? "Set" : "Not set") : "…" },
        ]}
      />

      {error && <div className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-600">{error}</div>}

      <div className="mb-4 flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Which rules to edit">
        {[{ id: "", name: "General (all)" }, ...properties].map((p) => {
          const on = target === p.id;
          return (
            <button
              key={p.id || "general"}
              role="tab"
              aria-selected={on}
              onClick={() => setTarget(p.id)}
              className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-4 text-sm font-semibold transition ${on ? "border-brand-700 bg-brand-700 text-white" : "border-[#E6D8BF] bg-white text-ink-700 hover:bg-[#FBF3E2]"}`}
            >
              {p.name}
              {hasRules(p.id) && <span className={`h-2 w-2 rounded-full ${on ? "bg-gold-400" : "bg-[#1F6B3A]"}`} aria-label="has rules" />}
            </button>
          );
        })}
      </div>

      <div className="anim-rise overflow-hidden rounded-[22px] border border-[#EFE6D6] bg-white shadow-[0_10px_30px_rgba(60,10,10,0.06)]">
        <div className="border-b border-[#F3ECDF] px-5 py-4 sm:px-6">
          <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-400">Editing rules for</div>
          <div className="break-words font-display text-xl font-bold text-ink-900">{targetName}</div>
          <p className="m-0 mt-1 text-xs text-ink-500">
            {target
              ? "These replace the general rules for tenants at this property only."
              : "Tenants at a property without its own rules will see these."}
          </p>
        </div>
        <div className="p-5 sm:p-6">
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={12}
            aria-label={`Rules for ${targetName}`}
            placeholder="e.g.&#10;1. No pets allowed.&#10;2. No loud music after 10pm.&#10;3. Visitors must sign in at the gate."
            className="w-full rounded-xl border border-ink-200 bg-site-cream px-3.5 py-3 text-sm leading-relaxed outline-none focus:border-brand-500 focus:bg-white focus:ring-2 focus:ring-brand-100"
          />
          <div className="mt-2 flex flex-wrap justify-between gap-2 text-xs text-ink-400">
            <span>Put each rule on its own line. Tenants see them numbered.</span>
            {currentRecord && <span>Last updated {formatDate(currentRecord.updatedAt)}</span>}
          </div>
          {saveMsg && <p className="mt-2 text-sm font-medium text-[#1F6B3A]">{saveMsg}</p>}
          <div className="mt-4 grid grid-cols-2 gap-3 sm:flex">
            <button
              onClick={handleSave}
              disabled={saving || !content.trim()}
              className={`${currentRecord ? "" : "col-span-2"} min-h-[44px] rounded-xl bg-brand-700 px-6 text-sm font-bold text-white shadow-card transition hover:bg-brand-800 disabled:opacity-60`}
            >
              {saving ? "Saving…" : "Save rules"}
            </button>
            {currentRecord && (
              <button
                onClick={() => setDeleteTarget(currentRecord)}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-red-200 px-4 text-sm font-bold text-red-600 hover:bg-red-50"
              >
                <FaTrash size={12} aria-hidden="true" /> Remove
              </button>
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Remove these rules?"
        body="Tenants covered by this rule set will fall back to the general rules (if any)."
        confirmLabel="Remove"
        danger
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </DashboardShell>
  );
}
