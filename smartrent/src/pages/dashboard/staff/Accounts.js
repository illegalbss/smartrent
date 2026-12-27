import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  FaBuilding,
  FaStore,
  FaDoorOpen,
  FaMoneyBillWave,
  FaCheckCircle,
  FaExclamationCircle,
  FaFilePdf,
  FaArrowRight,
  FaPlus,
  FaCalendarAlt,
  FaUserPlus,
  FaFileInvoice,
  FaHistory,
  FaUsers,
} from "react-icons/fa";
import DashboardShell from "../../../components/dashboard/DashboardShell";
import { EmptyState, formatNaira, formatDate } from "../../../components/dashboard/UiKit";
import { STAFF_NAV } from "../../../config/navigation";
import { accountsApi } from "../../../api/accounts";
import { propertiesApi } from "../../../api/properties";
import { useDocumentPreview } from "../../../components/documents/DocumentPreview";
import PageHero, { heroButton } from "../../../components/dashboard/PageHero";
import StatementCard from "../../../components/dashboard/StatementCard";
import Modal from "../../../components/Modal";

// One screen, three views of the same accounts:
//   mode="general"  — all properties and stores together
//   mode="property" — one property's account (?id=)
//   mode="stores"   — every store across all properties
// Figures come from the server's ledgers, so a property's numbers always
// add up into the general account.

const ring = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500";
const panel = "rounded-[18px] border border-[#EFE6D6] bg-white";
const STATUS = {
  PAID: { label: "Paid", cls: "bg-[#E3F2E7] text-[#1F6B3A]" },
  PARTIAL: { label: "Part-paid", cls: "bg-[#FFF1CC] text-[#6B4E00]" },
  OWING: { label: "Owing", cls: "bg-[#FBE6E6] text-[#8A1C1C]" },
  VACANT: { label: "Vacant", cls: "bg-[#EEEAE3] text-[#4A443D]" },
};
const FREQ = { MONTHLY: "month", QUARTERLY: "quarter", YEARLY: "year" };

const iso = (d) => d.toISOString().slice(0, 10);
function presetRange(key) {
  const now = new Date();
  if (key === "month") return { from: iso(new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1))), to: iso(now) };
  if (key === "12m") return { from: iso(new Date(Date.UTC(now.getFullYear() - 1, now.getMonth(), now.getDate() + 1))), to: iso(now) };
  if (key === "all") return { from: "2000-01-01", to: iso(now) };
  return { from: iso(new Date(Date.UTC(now.getFullYear(), 0, 1))), to: iso(now) }; // this year
}
const PRESETS = [
  ["year", "This year"],
  ["month", "This month"],
  ["12m", "Last 12 months"],
  ["all", "All time"],
  ["custom", "Custom"],
];

function Chip({ status }) {
  const s = STATUS[status] || STATUS.OWING;
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${s.cls}`}>{s.label}</span>;
}


export default function Accounts({ mode = "general" }) {
  const navigate = useNavigate();
  const preview = useDocumentPreview();
  const [params, setParams] = useSearchParams();
  const [preset, setPreset] = useState("year");
  const [range, setRange] = useState(() => presetRange("year"));
  const [properties, setProperties] = useState([]);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [propertyFilter, setPropertyFilter] = useState("ALL");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [showAllPayments, setShowAllPayments] = useState(false);
  const [pickStoreProperty, setPickStoreProperty] = useState(false);

  const propertyId = mode === "property" ? params.get("id") || "" : "";

  useEffect(() => {
    propertiesApi
      .list()
      .then((res) => {
        setProperties(res.data);
        if (mode === "property" && !params.get("id") && res.data[0]) setParams({ id: res.data[0].id }, { replace: true });
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  useEffect(() => {
    if (mode === "property" && !propertyId) return;
    setData(null);
    setError("");
    accountsApi
      .get({ ...range, propertyId: propertyId || undefined, unitType: mode === "stores" ? "COMMERCIAL" : undefined })
      .then((res) => setData(res.data))
      .catch((err) => setError(err.message));
  }, [mode, propertyId, range]);

  const scopeParams = { ...range, propertyId: propertyId || undefined, unitType: mode === "stores" ? "COMMERCIAL" : undefined };
  const periodText = data ? `${formatDate(data.period.from)} – ${formatDate(data.period.to)}` : "";

  function openDoc(type, title) {
    preview.open({ title, kind: "ACCOUNT_PDF", load: () => accountsApi.reportFile({ ...scopeParams, type: mode === "stores" && type === "general" ? "stores" : type }) });
  }

  // Register rows (+ vacant units as rows when that filter is used).
  const rows = useMemo(() => {
    if (!data) return [];
    let list = data.rows.map((r) => ({ ...r, key: `${r.tenantId}-${r.propertyId}` }));
    if (statusFilter === "VACANT") {
      list = data.vacant.map((v) => ({ ...v, key: `v-${v.roomId}`, vacant: true, status: "VACANT" }));
    } else if (statusFilter !== "ALL") list = list.filter((r) => r.status === statusFilter);
    if (propertyFilter !== "ALL") list = list.filter((r) => r.propertyId === propertyFilter);
    if (typeFilter !== "ALL") list = list.filter((r) => r.unitType === typeFilter);
    return list;
  }, [data, statusFilter, propertyFilter, typeFilter]);

  const t = data?.totals;
  const currentProperty = mode === "property" ? properties.find((p) => p.id === propertyId) : null;
  const title = mode === "general" ? "General Account" : mode === "stores" ? "Stores" : "Property Account";
  const subtitle =
    mode === "general"
      ? "All properties and stores together"
      : mode === "stores"
        ? "Every commercial store across your properties"
        : currentProperty
          ? `${currentProperty.name} · ${currentProperty.address}`
          : "Choose a property";

  const pillCls = (on) =>
    `min-h-[40px] rounded-full px-4 text-sm font-semibold transition ${ring} ${
      on ? "bg-brand-700 text-white" : "border-[1.5px] border-[#D9CFBD] bg-white text-site-text hover:border-brand-300"
    }`;

  return (
    <DashboardShell navItems={STAFF_NAV} hideHeading title={title} subtitle={subtitle}>
      <PageHero
        icon={mode === "stores" ? FaStore : mode === "general" ? FaMoneyBillWave : FaBuilding}
        eyebrow={mode === "stores" ? "Shops & stores" : mode === "general" ? "Everything together" : "One property"}
        title={title}
        subtitle={subtitle}
        action={
      mode === "stores" ? (
        properties.length === 1 ? (
          <Link
            to={`/dashboard/staff/properties/${properties[0].id}?add=store`}
            className={`${heroButton} w-full sm:w-auto`}
          >
            <FaPlus size={12} aria-hidden="true" /> Add store
          </Link>
        ) : properties.length === 0 ? (
          <Link
            to="/dashboard/staff/properties?add=1"
            className={`${heroButton} w-full sm:w-auto`}
          >
            <FaPlus size={12} aria-hidden="true" /> Add store
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => setPickStoreProperty(true)}
            className={`${heroButton} w-full sm:w-auto`}
          >
            <FaPlus size={12} aria-hidden="true" /> Add store
          </button>
        )
      ) : null
        }
      />
      {/* Controls: property (property mode), period, documents */}
      <div className={`${panel} flex flex-wrap items-end gap-3 p-4`}>
        {mode === "property" && (
          <label className="flex min-w-[220px] flex-1 flex-col gap-1 text-xs font-semibold uppercase tracking-wide text-site-muted">
            Property
            <select
              value={propertyId}
              onChange={(e) => setParams({ id: e.target.value })}
              className={`min-h-[44px] rounded-xl border-[1.5px] border-[#D9CFBD] bg-white px-3 text-sm font-semibold normal-case tracking-normal text-site-text ${ring}`}
            >
              {properties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="flex flex-col gap-1">
          <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-site-muted">
            <FaCalendarAlt size={11} aria-hidden="true" /> Reporting period
          </span>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Reporting period">
            {PRESETS.map(([key, label]) => (
              <button
                key={key}
                aria-pressed={preset === key}
                onClick={() => {
                  setPreset(key);
                  if (key !== "custom") setRange(presetRange(key));
                }}
                className={pillCls(preset === key)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        {preset === "custom" && (
          <div className="flex flex-wrap items-end gap-2">
            {["from", "to"].map((k) => (
              <label key={k} className="flex flex-col gap-1 text-xs font-semibold uppercase tracking-wide text-site-muted">
                {k}
                <input
                  type="date"
                  value={range[k]}
                  onChange={(e) => e.target.value && setRange((r) => ({ ...r, [k]: e.target.value }))}
                  className={`min-h-[44px] rounded-xl border-[1.5px] border-[#D9CFBD] bg-white px-3 text-sm text-site-text ${ring}`}
                />
              </label>
            ))}
          </div>
        )}
      </div>

      {error && <div className="mt-4 rounded-xl bg-[#FBE6E6] px-4 py-3 text-sm font-medium text-[#8A1C1C]">{error}</div>}
      {!data && !error && <p className="mt-6 text-sm text-site-muted">Loading accounts…</p>}

      {data && (
        <>
          {/* Headline figures, as one statement card */}
          <StatementCard
            className="mt-4"
            eyebrow={title}
            title={periodText}
            progress={t.collectionRate}
            badge={
              <>
                <div className="font-display text-2xl font-bold leading-none text-gold-300">{t.collectionRate}%</div>
                <div className="text-[11px] text-[#F3D9A0]">collected</div>
              </>
            }
            cols={4}
            figures={[
              mode === "stores"
                ? { icon: FaStore, label: "Stores", value: t.stores, sub: `in ${t.properties} propert${t.properties === 1 ? "y" : "ies"}` }
                : mode === "property"
                  ? { icon: FaBuilding, label: "Units", value: t.totalUnits, sub: `${t.residentialUnits} residential · ${t.stores} stores` }
                  : { icon: FaBuilding, label: "Properties", value: t.properties, sub: `${t.residentialUnits} residential · ${t.stores} stores` },
              { icon: FaDoorOpen, label: "Occupied / vacant", value: `${t.occupied} / ${t.vacant}`, sub: `${t.occupancyRate}% occupied` },
              { icon: FaMoneyBillWave, label: "Expected rent", value: formatNaira(t.expectedAnnual), sub: "per year, occupied units" },
              { icon: FaFileInvoice, label: "Rent charged", value: formatNaira(t.charged), sub: "in this period" },
              { icon: FaCheckCircle, label: "Collected", value: formatNaira(t.received), sub: `${t.collectionRate}% of amount due`, tone: "text-[#1F6B3A]" },
              {
                icon: FaExclamationCircle,
                label: "Outstanding",
                value: formatNaira(t.outstanding),
                sub: t.previousOutstanding ? "incl. brought forward" : "owed now",
                tone: Number(t.outstanding) > 0 ? "text-[#8A1C1C]" : "text-[#1F6B3A]",
              },
              { icon: FaHistory, label: "Brought forward", value: formatNaira(t.previousOutstanding), sub: "owed before the period" },
              mode === "stores"
                ? { icon: FaCalendarAlt, label: "Leases ending", value: t.leasesExpiringSoon, sub: "within 60 days" }
                : { icon: FaUsers, label: "Tenants", value: t.fullyPaid + t.partial + t.owing, sub: "on record in this period" },
            ]}
            footer={
              <div className="flex flex-wrap gap-2 text-xs font-bold">
                <span className="rounded-full bg-[#E3F2E7] px-3 py-1 text-[#1F6B3A]">{t.fullyPaid} fully paid</span>
                <span className="rounded-full bg-[#FFF1CC] px-3 py-1 text-[#6B4E00]">{t.partial} part-paid</span>
                <span className="rounded-full bg-[#FBE6E6] px-3 py-1 text-[#8A1C1C]">{t.owing} owing</span>
                <span className="rounded-full bg-[#EEEAE3] px-3 py-1 text-[#4A443D]">{t.vacant} vacant</span>
              </div>
            }
          />

          {/* Documents */}
          <div className={`${panel} mt-4 flex flex-wrap items-center gap-2 p-4`}>
            <span className="mr-1 text-sm font-semibold text-site-text">Documents for {periodText}:</span>
            {[
              ["general", mode === "general" ? "General account" : mode === "stores" ? "Stores account" : "Property account", mode === "property" ? "property" : "general"],
              ["owing", "Owing register", "owing"],
              ["paid", "Fully paid register", "paid"],
              ["partial", "Part payment register", "partial"],
            ].map(([key, label, type]) => (
              <button
                key={key}
                onClick={() => openDoc(type, `${label}${currentProperty ? ` — ${currentProperty.name}` : mode === "stores" && key !== "general" ? " — stores" : ""}`)}
                className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl border-[1.5px] border-brand-700 bg-white px-3.5 text-sm font-bold text-brand-700 hover:bg-[#FBF3E3] ${ring}`}
              >
                <FaFilePdf size={13} aria-hidden="true" /> {label}
              </button>
            ))}
          </div>

          {/* Property-by-property breakdown */}
          {mode !== "property" && data.properties.length > 0 && (
            <section className={`${panel} mt-4 p-4 sm:p-5`}>
              <h2 className="m-0 font-display text-lg font-bold">{mode === "stores" ? "Stores by property" : "Property-by-property breakdown"}</h2>
              <div className="mt-3 overflow-x-auto">
                <table className="stack-sm w-full sm:min-w-[720px] border-collapse text-sm">
                  <thead>
                    <tr className="text-left text-[13px] text-site-muted">
                      {["Property", "Units", "Occupancy", "Expected / yr", "Charged", "Collected", "Outstanding", ""].map((h) => (
                        <th key={h} className="border-b border-[#EEE6D8] px-2 py-2.5 font-medium">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.properties.map((p) => (
                      <tr key={p.id} className="border-b border-[#F3ECDF]">
                        <td className="px-2 py-3 font-semibold">{p.name}</td>
                        <td className="px-2 py-3 text-site-muted">
                          {p.totalUnits} <span className="text-xs">({p.residentialUnits} res · {p.stores} stores)</span>
                        </td>
                        <td className="px-2 py-3">
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 w-16 overflow-hidden rounded bg-[#EEE6D8]">
                              <div className="h-full bg-brand-700" style={{ width: `${p.occupancyRate}%` }} />
                            </div>
                            <span className="text-xs text-site-muted">{p.occupancyRate}%</span>
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-2 py-3">{formatNaira(p.expectedAnnual)}</td>
                        <td className="whitespace-nowrap px-2 py-3">{formatNaira(p.charged)}</td>
                        <td className="whitespace-nowrap px-2 py-3 text-[#1F6B3A]">{formatNaira(p.received)}</td>
                        <td className={`whitespace-nowrap px-2 py-3 font-semibold ${p.outstanding > 0 ? "text-[#8A1C1C]" : ""}`}>{formatNaira(p.outstanding)}</td>
                        <td className="px-2 py-3 text-right">
                          <Link to={`/dashboard/staff/accounts/property?id=${p.id}`} className={`inline-flex items-center gap-1 whitespace-nowrap text-sm font-semibold text-brand-700 hover:underline ${ring}`}>
                            Open account <FaArrowRight size={11} aria-hidden="true" />
                          </Link>
                        </td>
                      </tr>
                    ))}
                    <tr className="bg-[#F6EEDD] font-bold">
                      <td className="px-2 py-3">Total</td>
                      <td className="px-2 py-3">{t.totalUnits}</td>
                      <td className="px-2 py-3 text-xs">{t.occupancyRate}%</td>
                      <td className="whitespace-nowrap px-2 py-3">{formatNaira(t.expectedAnnual)}</td>
                      <td className="whitespace-nowrap px-2 py-3">{formatNaira(t.charged)}</td>
                      <td className="whitespace-nowrap px-2 py-3">{formatNaira(t.received)}</td>
                      <td className="whitespace-nowrap px-2 py-3">{formatNaira(t.outstanding)}</td>
                      <td />
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Account register */}
          <section className={`${panel} mt-4 p-4 sm:p-5`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="m-0 font-display text-lg font-bold">{mode === "general" ? "All tenants account register" : "Financial account register"}</h2>
              {mode === "stores" && (
                <Link to="/dashboard/staff/tenants" className={`inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline ${ring}`}>
                  <FaUserPlus size={13} aria-hidden="true" /> Assign a tenant to a store
                </Link>
              )}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {[
                ["ALL", "All"],
                ["PAID", "Fully paid"],
                ["PARTIAL", "Part-paid"],
                ["OWING", "Owing"],
                ["VACANT", "Vacant"],
              ].map(([key, label]) => (
                <button key={key} aria-pressed={statusFilter === key} onClick={() => setStatusFilter(key)} className={pillCls(statusFilter === key)}>
                  {label}
                </button>
              ))}
              {mode === "general" && (
                <>
                  <select
                    value={propertyFilter}
                    onChange={(e) => setPropertyFilter(e.target.value)}
                    aria-label="Filter by property"
                    className={`min-h-[40px] rounded-full border-[1.5px] border-[#D9CFBD] bg-white px-3 text-sm font-semibold ${ring}`}
                  >
                    <option value="ALL">All properties</option>
                    {data.properties.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={typeFilter}
                    onChange={(e) => setTypeFilter(e.target.value)}
                    aria-label="Filter by unit type"
                    className={`min-h-[40px] rounded-full border-[1.5px] border-[#D9CFBD] bg-white px-3 text-sm font-semibold ${ring}`}
                  >
                    <option value="ALL">Residential + commercial</option>
                    <option value="RESIDENTIAL">Residential only</option>
                    <option value="COMMERCIAL">Commercial (stores) only</option>
                  </select>
                </>
              )}
            </div>

            {rows.length === 0 ? (
              <div className="py-4">
                <EmptyState title="Nothing to show" body="No accounts match this filter for the period." />
              </div>
            ) : (
              <>
                {/* Phones: cards */}
                <ul className="m-0 mt-3 list-none space-y-2.5 p-0 lg:hidden">
                  {rows.map((r) => (
                    <li key={r.key} className="rounded-xl border border-[#F0E8DA] p-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold">{r.vacant ? `${r.roomNumber} (vacant)` : r.tenantName}</div>
                          <div className="text-xs text-site-muted">
                            {mode === "property" ? "" : `${r.propertyName} · `}
                            {r.roomNumber}
                            {r.unitType === "COMMERCIAL" ? " · store" : ""}
                            {r.former ? " · moved out" : ""}
                          </div>
                        </div>
                        <Chip status={r.status} />
                      </div>
                      {r.vacant ? (
                        <div className="mt-2 text-sm text-site-muted">
                          Rent {formatNaira(r.rent)} / {FREQ[r.rentFrequency]}
                        </div>
                      ) : (
                        <dl className="m-0 mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
                          <dt className="text-site-muted">Total due</dt>
                          <dd className="m-0 text-right">{formatNaira(r.totalDue)}</dd>
                          <dt className="text-site-muted">Paid</dt>
                          <dd className="m-0 text-right text-[#1F6B3A]">{formatNaira(r.paid)}</dd>
                          <dt className="text-site-muted">Balance</dt>
                          <dd className={`m-0 text-right font-semibold ${r.balance > 0 ? "text-[#8A1C1C]" : ""}`}>{formatNaira(r.balance)}</dd>
                          <dt className="text-site-muted">Next due</dt>
                          <dd className="m-0 text-right">{r.nextDueDate ? formatDate(r.nextDueDate) : "—"}</dd>
                        </dl>
                      )}
                    </li>
                  ))}
                </ul>

                {/* Larger screens: table */}
                <div className="mt-3 hidden overflow-x-auto lg:block">
                  <table className="w-full min-w-[1080px] border-collapse text-sm">
                    <thead>
                      <tr className="text-left text-[13px] text-site-muted">
                        {["Tenant", mode === "property" ? "Unit" : "Property · unit", "Rent", "Prev. outstanding", "Total due", "Paid", "Balance", "Status", "Next due"].map((h, i) => (
                          <th key={h} className={`border-b border-[#EEE6D8] px-2 py-2.5 font-medium ${i >= 2 && i <= 6 ? "text-right" : ""}`}>
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r) => (
                        <tr
                          key={r.key}
                          onClick={() => !r.vacant && navigate(`/dashboard/staff/tenants/${r.tenantId}`)}
                          className={`border-b border-[#F3ECDF] ${r.vacant ? "" : "cursor-pointer hover:bg-[#FBF7F0]"}`}
                        >
                          <td className="min-w-[150px] px-2 py-2.5">
                            {r.vacant ? (
                              <span className="text-site-muted">Vacant</span>
                            ) : (
                              <>
                                <span className="font-semibold">{r.tenantName}</span>
                                {r.businessName && <span className="block text-xs text-site-muted">{r.businessName}</span>}
                                {r.former && <span className="block text-xs text-site-muted">Moved out</span>}
                              </>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-2 py-2.5">
                            {mode === "property" ? "" : `${r.propertyName} · `}
                            {r.roomNumber}
                            {r.unitType === "COMMERCIAL" && <span className="ml-1 rounded bg-[#F6E7BC] px-1.5 text-[11px] font-semibold text-[#5A4100]">Store</span>}
                          </td>
                          <td className="whitespace-nowrap px-2 py-2.5 text-right">
                            {formatNaira(r.rent)}
                            <span className="text-xs text-site-muted"> /{FREQ[r.rentFrequency]?.slice(0, 2)}</span>
                          </td>
                          <td className="whitespace-nowrap px-2 py-2.5 text-right">{r.vacant ? "—" : formatNaira(r.previousOutstanding)}</td>
                          <td className="whitespace-nowrap px-2 py-2.5 text-right">{r.vacant ? "—" : formatNaira(r.totalDue)}</td>
                          <td className="whitespace-nowrap px-2 py-2.5 text-right text-[#1F6B3A]">{r.vacant ? "—" : formatNaira(r.paid)}</td>
                          <td className={`whitespace-nowrap px-2 py-2.5 text-right font-semibold ${r.balance > 0 ? "text-[#8A1C1C]" : ""}`}>
                            {r.vacant ? "—" : r.balance < 0 ? `${formatNaira(-r.balance)} CR` : formatNaira(r.balance)}
                          </td>
                          <td className="px-2 py-2.5">
                            <Chip status={r.status} />
                          </td>
                          <td className="whitespace-nowrap px-2 py-2.5">{r.nextDueDate ? formatDate(r.nextDueDate) : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>

          {/* Leases ending soon (stores) */}
          {mode === "stores" && data.leasesExpiring.length > 0 && (
            <section className={`${panel} mt-4 p-4 sm:p-5`}>
              <h2 className="m-0 font-display text-lg font-bold">Leases ending within 60 days</h2>
              <ul className="m-0 mt-2 list-none p-0">
                {data.leasesExpiring.map((l) => (
                  <li key={l.tenantId} className="flex flex-wrap justify-between gap-2 border-b border-[#F3ECDF] py-2.5 text-sm last:border-b-0">
                    <Link to={`/dashboard/staff/tenants/${l.tenantId}`} className="font-semibold text-brand-700 hover:underline">
                      {l.tenantName}
                    </Link>
                    <span className="text-site-muted">
                      {l.propertyName} · {l.roomNumber} — ends {formatDate(l.leaseEnds)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Payment history */}
          <section className={`${panel} mt-4 p-4 sm:p-5`}>
            <h2 className="m-0 font-display text-lg font-bold">Payment history</h2>
            <p className="m-0 mt-1 text-sm text-site-muted">
              {data.payments.filter((p) => p.counted).length} payments received, {periodText}
            </p>
            {data.payments.length === 0 ? (
              <p className="m-0 mt-3 text-sm text-site-muted">No payments in this period.</p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="stack-sm w-full sm:min-w-[720px] border-collapse text-sm">
                  <thead>
                    <tr className="text-left text-[13px] text-site-muted">
                      {["Date", "Tenant", mode === "property" ? "Unit" : "Property · unit", "Reference", "Method", "Recorded by", "Amount"].map((h) => (
                        <th key={h} className={`border-b border-[#EEE6D8] px-2 py-2.5 font-medium ${h === "Amount" ? "text-right" : ""}`}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {(showAllPayments ? data.payments : data.payments.slice(0, 12)).map((p) => (
                      <tr key={p.id} className="border-b border-[#F3ECDF]">
                        <td className="whitespace-nowrap px-2 py-2.5">{formatDate(p.date)}</td>
                        <td className="px-2 py-2.5">{p.tenantName}</td>
                        <td className="px-2 py-2.5">
                          {mode === "property" ? "" : `${p.propertyName} · `}
                          {p.roomNumber}
                        </td>
                        <td className="px-2 py-2.5 font-mono text-xs">{p.reference}</td>
                        <td className="px-2 py-2.5">{p.counted ? p.method : "Recorded as owing"}</td>
                        <td className="px-2 py-2.5 text-site-muted">{p.recordedBy}</td>
                        <td className={`whitespace-nowrap px-2 py-2.5 text-right font-semibold ${p.counted ? "text-[#1F6B3A]" : "text-site-muted line-through"}`}>{formatNaira(p.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {data.payments.length > 12 && (
                  <button onClick={() => setShowAllPayments((s) => !s)} className={`mt-3 text-sm font-semibold text-brand-700 hover:underline ${ring}`}>
                    {showAllPayments ? "Show fewer" : `Show all ${data.payments.length} payments`}
                  </button>
                )}
              </div>
            )}
          </section>
        </>
      )}
      {/* Which building is the new store in? Stores (commercial) buildings first. */}
      <Modal open={pickStoreProperty} title="Which property is the store in?" onClose={() => setPickStoreProperty(false)}>
        <p className="mb-3 text-sm text-ink-500">Choose the building, then fill in the store details.</p>
        <div className="space-y-2">
          {[...properties]
            .sort((a, b) => (b.propertyType === "COMMERCIAL") - (a.propertyType === "COMMERCIAL") || a.name.localeCompare(b.name))
            .map((p) => (
              <Link
                key={p.id}
                to={`/dashboard/staff/properties/${p.id}?add=store`}
                className={`flex min-h-[52px] items-center justify-between gap-3 rounded-xl border border-[#E6D8BF] bg-white px-4 py-2.5 hover:bg-[#FBF3E2] ${ring}`}
              >
                <span className="min-w-0">
                  <span className="block break-words font-semibold text-ink-900">{p.name}</span>
                  {p.address && <span className="block break-words text-xs text-ink-500">{p.address}</span>}
                </span>
                <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${p.propertyType === "COMMERCIAL" ? "bg-[#F6E7BC] text-brand-700" : "bg-[#EEEAE3] text-[#4A443D]"}`}>
                  {p.propertyType === "COMMERCIAL" ? "Shops" : "Rooms"}
                </span>
              </Link>
            ))}
          <Link
            to="/dashboard/staff/properties?add=1"
            className={`flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-dashed border-[#D9CFBD] text-sm font-bold text-brand-700 hover:bg-[#FBF3E2] ${ring}`}
          >
            <FaPlus size={11} aria-hidden="true" /> It is in a new building
          </Link>
        </div>
      </Modal>
    </DashboardShell>
  );
}
