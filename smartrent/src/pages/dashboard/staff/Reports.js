import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FaChartBar, FaFilePdf, FaBuilding, FaStore, FaGlobeAfrica, FaExclamationCircle, FaCheckCircle, FaAdjust, FaUser, FaArrowRight } from "react-icons/fa";
import DashboardShell from "../../../components/dashboard/DashboardShell";
import { STAFF_NAV } from "../../../config/navigation";
import { accountsApi } from "../../../api/accounts";
import { propertiesApi } from "../../../api/properties";
import { tenantsApi } from "../../../api/tenants";
import { paymentsApi } from "../../../api/payments";
import PageHero from "../../../components/dashboard/PageHero";
import { useDocumentPreview } from "../../../components/documents/DocumentPreview";

// Every printable financial document in one place. Each opens the preview
// first; nothing downloads until "Download PDF".

const ring = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500";
const field = `min-h-[44px] w-full rounded-xl border-[1.5px] border-[#D9CFBD] bg-white px-3 text-sm text-site-text ${ring}`;
const iso = (d) => d.toISOString().slice(0, 10);

function ReportCard({ icon: Icon, title, body, children, onOpen, disabled }) {
  return (
    <div className="flex flex-col rounded-[18px] border border-[#EFE6D6] bg-white p-5">
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F6E7BC] text-brand-700">
          <Icon size={18} aria-hidden="true" />
        </span>
        <h2 className="m-0 font-display text-lg font-bold leading-tight">{title}</h2>
      </div>
      <p className="m-0 mt-2 flex-1 text-sm leading-relaxed text-site-muted">{body}</p>
      {children && <div className="mt-3">{children}</div>}
      <button
        onClick={onOpen}
        disabled={disabled}
        className={`mt-4 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-brand-700 px-4 text-sm font-bold text-white transition hover:bg-brand-800 disabled:opacity-50 ${ring}`}
      >
        <FaFilePdf size={13} aria-hidden="true" /> Preview PDF
      </button>
    </div>
  );
}

export default function Reports() {
  const preview = useDocumentPreview();
  const now = new Date();
  const [from, setFrom] = useState(iso(new Date(Date.UTC(now.getFullYear(), 0, 1))));
  const [to, setTo] = useState(iso(now));
  const [properties, setProperties] = useState([]);
  const [tenants, setTenants] = useState([]);
  const [propertyId, setPropertyId] = useState("");
  const [registerScope, setRegisterScope] = useState({ owing: "ALL", paid: "ALL", partial: "ALL" });
  const [tenantId, setTenantId] = useState("");

  useEffect(() => {
    propertiesApi
      .list()
      .then((res) => {
        setProperties(res.data);
        if (res.data[0]) setPropertyId(res.data[0].id);
      })
      .catch(() => {});
    tenantsApi
      .list({ limit: 500 })
      .then((res) => {
        const sorted = [...res.data].sort((a, b) => a.name.localeCompare(b.name));
        setTenants(sorted);
        if (sorted[0]) setTenantId(sorted[0].id);
      })
      .catch(() => {});
  }, []);

  const period = { from, to };
  const scopeFor = (scope) => (scope === "ALL" ? {} : scope === "STORES" ? { unitType: "COMMERCIAL" } : { propertyId: scope });
  const scopeName = (scope) => (scope === "ALL" ? "" : scope === "STORES" ? " — stores" : ` — ${properties.find((p) => p.id === scope)?.name || ""}`);
  const open = (type, title, extra = {}) => preview.open({ title, kind: "ACCOUNT_PDF", load: () => accountsApi.reportFile({ ...period, ...extra, type }) });

  const scopeSelect = (key) => (
    <select value={registerScope[key]} onChange={(e) => setRegisterScope((r) => ({ ...r, [key]: e.target.value }))} aria-label="Which properties" className={field}>
      <option value="ALL">All properties</option>
      <option value="STORES">Stores only</option>
      {properties.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name}
        </option>
      ))}
    </select>
  );

  return (
    <DashboardShell hideHeading navItems={STAFF_NAV} title="Financial Reports" subtitle="Every account and register as a print-ready A4 PDF">
      <PageHero icon={FaChartBar} eyebrow="Print-ready PDFs" title="Financial reports" subtitle="Every account and register as an A4 PDF, for any period" />
      <div className="flex flex-wrap items-end gap-3 rounded-[18px] border border-[#EFE6D6] bg-white p-4">
        <span className="w-full text-sm font-semibold text-site-text sm:w-auto sm:self-center">Reporting period</span>
        {[
          ["From", from, setFrom],
          ["To", to, setTo],
        ].map(([label, value, set]) => (
          <label key={label} className="flex flex-col gap-1 text-xs font-semibold uppercase tracking-wide text-site-muted">
            {label}
            <input type="date" value={value} onChange={(e) => e.target.value && set(e.target.value)} className={`${field} w-auto`} />
          </label>
        ))}
        <p className="m-0 w-full text-xs text-site-muted">
          Reports separate what was owed before the period (brought forward), rent charged in the period, and money received in it.
        </p>
      </div>

      <div className="mt-4 grid grid-cols-[repeat(auto-fit,minmax(min(100%,290px),1fr))] gap-4">
        <ReportCard
          icon={FaGlobeAfrica}
          title="General account – all properties"
          body="Consolidated position: totals, property-by-property breakdown, every tenant account and all payments received."
          onOpen={() => open("general", "General account – all properties")}
        />
        <ReportCard
          icon={FaBuilding}
          title="Property account"
          body="One property's summary, tenant account register, vacant units and payment history."
          onOpen={() => open("property", `Property account — ${properties.find((p) => p.id === propertyId)?.name || ""}`, { propertyId })}
          disabled={!propertyId}
        >
          <select value={propertyId} onChange={(e) => setPropertyId(e.target.value)} aria-label="Property" className={field}>
            {properties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </ReportCard>
        <ReportCard icon={FaStore} title="Stores account" body="Every commercial store across your properties: occupancy, rent, payments and balances." onOpen={() => open("stores", "Stores account")} />
        <ReportCard
          icon={FaExclamationCircle}
          title="Owing tenants register"
          body="Tenants who still owe, with brought-forward debt, rent charged, payments and balance."
          onOpen={() => open("owing", `Owing tenants register${scopeName(registerScope.owing)}`, scopeFor(registerScope.owing))}
        >
          {scopeSelect("owing")}
        </ReportCard>
        <ReportCard
          icon={FaCheckCircle}
          title="Fully paid tenants register"
          body="Tenants whose accounts are fully paid up."
          onOpen={() => open("paid", `Fully paid tenants register${scopeName(registerScope.paid)}`, scopeFor(registerScope.paid))}
        >
          {scopeSelect("paid")}
        </ReportCard>
        <ReportCard
          icon={FaAdjust}
          title="Part payment register"
          body="Tenants who have paid part of what is due."
          onOpen={() => open("partial", `Part payment register${scopeName(registerScope.partial)}`, scopeFor(registerScope.partial))}
        >
          {scopeSelect("partial")}
        </ReportCard>
        <ReportCard
          icon={FaUser}
          title="Individual tenant statement"
          body="One tenant's full statement: every charge and payment with a running balance."
          onOpen={() => {
            const tenant = tenants.find((x) => x.id === tenantId);
            preview.open({ title: `Statement — ${tenant?.name || ""}`, kind: "STATEMENT_PDF", load: () => paymentsApi.statementFile(tenantId) });
          }}
          disabled={!tenantId}
        >
          <select value={tenantId} onChange={(e) => setTenantId(e.target.value)} aria-label="Tenant" className={field}>
            {tenants.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
                {x.room ? ` — ${x.room.propertyName} ${x.room.roomNumber}` : ""}
              </option>
            ))}
          </select>
        </ReportCard>
      </div>

      <p className="mt-5 text-sm text-site-muted">
        Want to explore the figures first? Open the{" "}
        <Link to="/dashboard/staff/accounts" className="inline-flex items-center gap-1 font-semibold text-brand-700 hover:underline">
          General Account <FaArrowRight size={10} aria-hidden="true" />
        </Link>
      </p>
    </DashboardShell>
  );
}
