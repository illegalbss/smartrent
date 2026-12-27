import { useEffect, useState } from "react";
import { FaBook } from "react-icons/fa";
import DashboardShell from "../../../components/dashboard/DashboardShell";
import PageHero from "../../../components/dashboard/PageHero";
import { EmptyState, formatDate } from "../../../components/dashboard/UiKit";
import { TENANT_NAV } from "../../../config/navigation";
import { houseRulesApi } from "../../../api/houseRules";

// Each non-empty line becomes a numbered rule (leading "1." or "-" removed).
function splitRules(text) {
  return String(text || "")
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*(\d+[.)]|[-*•])\s*/, "").trim())
    .filter(Boolean);
}

export default function TenantHouseRules() {
  const [rules, setRules] = useState(undefined);
  const [error, setError] = useState("");

  useEffect(() => {
    houseRulesApi
      .getOwn()
      .then((res) => setRules(res.data))
      .catch((err) => setError(err.message));
  }, []);

  const items = rules ? splitRules(rules.content) : [];

  return (
    <DashboardShell navItems={TENANT_NAV} hideHeading title="House Rules" subtitle="Rules set by your landlord for your tenancy">
      <PageHero
        icon={FaBook}
        eyebrow="Your tenancy"
        title="House rules"
        subtitle={rules ? `Last updated ${formatDate(rules.updatedAt)}` : "Rules set by your landlord"}
        stats={rules ? [{ label: "Rules to follow", value: items.length }, { label: "Updated", value: new Date(rules.updatedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) }] : []}
      />

      {error && <div className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-600">{error}</div>}
      {rules === undefined && !error && <p className="text-sm text-site-muted">Loading rules…</p>}

      {rules === null && <EmptyState icon={FaBook} title="No house rules published yet" body="Your landlord or secretary hasn't posted any rules." />}

      {rules && (
        <ol className="m-0 list-none space-y-2.5 p-0">
          {items.map((r, i) => (
            <li
              key={i}
              className="anim-rise flex items-start gap-3 rounded-[18px] border border-[#EFE6D6] bg-white p-4"
              style={{ "--d": `${Math.min(i, 10) * 40}ms` }}
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-700 font-display text-sm font-bold text-gold-300">{i + 1}</span>
              <p className="m-0 pt-1 text-sm leading-relaxed text-ink-800">{r}</p>
            </li>
          ))}
        </ol>
      )}
    </DashboardShell>
  );
}
