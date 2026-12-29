import { useEffect, useState } from "react";
import {
  FaCrown,
  FaBuilding,
  FaMoneyBillWave,
  FaFileInvoiceDollar,
  FaPlus,
  FaEdit,
  FaBan,
  FaCheckCircle,
  FaSignOutAlt,
  FaTrash,
  FaChevronRight,
  FaStore,
  FaHome,
  FaHistory,
  FaChartBar,
  FaUsers,
  FaExclamationTriangle,
  FaHourglassHalf,
  FaTimesCircle,
  FaUniversity,
  FaHeadset,
  FaBars,
  FaTimes,
} from "react-icons/fa";
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";
import { superAdminApi } from "../../api/superAdmin";
import { api } from "../../api/client";
import { formatDate, formatNaira, formatNairaCompact } from "../../components/dashboard/UiKit";
import Modal from "../../components/Modal";
import ConfirmDialog from "../../components/ConfirmDialog";
import FormField from "../../components/FormField";
import { useAuth } from "../../context/AuthContext";
import { CountUp } from "../../hooks/useCountUp";
import BillingSection from "../../components/admin/BillingSection";
import SupportSection from "../../components/admin/SupportSection";
import { supportApi } from "../../api/support";
import PageHero, { heroButton } from "../../components/dashboard/PageHero";
import StatementCard from "../../components/dashboard/StatementCard";

const SECTIONS = [
  { key: "overview", label: "Overview", icon: FaChartBar },
  { key: "landlords", label: "Landlords", icon: FaBuilding },
  { key: "billing", label: "Billing", icon: FaUniversity },
  { key: "support", label: "Support", icon: FaHeadset },
  { key: "properties-detail", label: "Properties Detail", icon: FaHome },
  { key: "activity-logs", label: "Activity Logs", icon: FaHistory },
  { key: "revenue", label: "Revenue", icon: FaMoneyBillWave },
  { key: "transactions", label: "Transactions", icon: FaFileInvoiceDollar },
];

// One line of help under each section's title.
const SECTION_HELP = {
  landlords: "Every landlord account, their plan and what they manage",
  billing: "Bank details, prices and the payments landlords report",
  support: "Messages from landlords and secretaries",
  "properties-detail": "Each landlord's properties, rooms and shops",
  "activity-logs": "Logins and failed attempts on landlord accounts",
  revenue: "What RentaFlow has earned from plans",
  transactions: "Plan payments, newest first",
};

// Status chips in the design-spec colours (all pass 4.5:1).
const STATUS_TONE = {
  ACTIVE: "bg-[#E3F2E7] text-[#1F6B3A]",
  TRIAL: "bg-[#FFF1CC] text-[#6B4E00]",
  EXPIRED: "bg-[#FBE6E6] text-[#8A1C1C]",
  CANCELED: "bg-[#EEEAE3] text-[#4A443D]",
  FREE: "bg-[#EEEAE3] text-[#4A443D]",
};
const STATUS_LABEL = { ACTIVE: "Paid", TRIAL: "Trial", EXPIRED: "Payment due", CANCELED: "Deactivated", FREE: "Free" };

// RentaFlow billing state worked out by the server (falls back to the stored status).
const accessOf = (l) => l.access?.state || l.subscriptionStatus;
function AccessBadge({ l }) {
  const state = accessOf(l);
  const days = (state === "TRIAL" || state === "ACTIVE") && l.access?.daysLeft != null ? ` · ${l.access.daysLeft}d` : "";
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-xl px-2.5 py-1 text-xs font-semibold ${STATUS_TONE[state] || STATUS_TONE.FREE}`}>
      {STATUS_LABEL[state] || state}
      {days}
    </span>
  );
}

function Badge({ tone, children }) {
  return <span className={`inline-flex items-center whitespace-nowrap rounded-xl px-2.5 py-1 text-xs font-semibold ${tone}`}>{children}</span>;
}

// Current add-on price (server setting), shown beside the add-on switch.
function AddonPriceNote() {
  const [price, setPrice] = useState(null);
  useEffect(() => {
    api.get("/addons/pricing").then((res) => setPrice(res.data.onlinePayments)).catch(() => {});
  }, []);
  if (!price) return null;
  return (
    <span className="mt-1 block font-semibold text-brand-700">
      Price: ₦{price.monthly.toLocaleString("en-NG")}/month or ₦{price.yearly.toLocaleString("en-NG")}/year. Paystack's fee on rent comes out of the landlord's
      payouts.
    </span>
  );
}

function Initials({ name }) {
  const letters = String(name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#F6E7BC] to-[#E6C26A] text-xs font-bold text-brand-700" aria-hidden="true">
      {letters || "?"}
    </span>
  );
}

function greetingNow() {
  const h = Number(new Date().toLocaleString("en-GB", { hour: "numeric", hour12: false, timeZone: "Africa/Lagos" }));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

const WEEK_MS = 7 * 86400000;
const adminRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500";

// Landing view for the Super Admin, built from data the other sections
// already load (landlords, revenue, storage, login logs).
function OverviewSection({ landlords, revenue, storageUsage, logs, onOpenLandlords }) {
  const count = (status) => landlords.filter((l) => accessOf(l) === status).length;
  const now = Date.now();
  const trialsEndingSoon = landlords.filter(
    (l) => accessOf(l) === "TRIAL" && l.access?.paidUntil && new Date(l.access.paidUntil).getTime() - now <= WEEK_MS
  ).length;
  const failedLogins24h = (logs || []).filter((g) => g.action === "LOGIN_FAILED" && now - new Date(g.createdAt).getTime() <= 86400000).length;

  // New landlords per week, oldest first.
  const weeks = Array.from({ length: 6 }, (_, i) => {
    const end = now - (5 - i) * WEEK_MS;
    const start = end - WEEK_MS;
    return landlords.filter((l) => {
      const t = new Date(l.createdAt).getTime();
      return t > start && t <= end;
    }).length;
  });
  const maxWeek = Math.max(...weeks, 1);
  const recent = [...landlords].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 5);
  const storage = storageUsage?.data;

  return (
    <div className="space-y-4">
      <StatementCard
        eyebrow="RentaFlow"
        title="Platform at a glance"
        cols={4}
        progress={landlords.length ? (count("ACTIVE") / landlords.length) * 100 : 0}
        badge={
          <div>
            <div className="font-display text-xl font-bold leading-none">{landlords.length ? Math.round((count("ACTIVE") / landlords.length) * 100) : 0}%</div>
            <div className="mt-0.5 text-[11px] text-[#F3D9A0]">paying</div>
          </div>
        }
        figures={[
          { icon: FaUsers, label: "Landlords", value: <CountUp value={landlords.length} />, sub: `${count("ACTIVE")} paid · ${count("TRIAL")} trial` },
          {
            icon: FaMoneyBillWave,
            label: "This month",
            value: revenue ? formatNairaCompact(revenue.monthlyRevenue || 0) : "…",
            sub: revenue ? `${formatNairaCompact(revenue.totalRevenue)} all time` : null,
            tone: "text-[#1F6B3A]",
          },
          { icon: FaTimesCircle, label: "Payment due", value: count("EXPIRED"), tone: count("EXPIRED") ? "text-[#8A1C1C]" : "" },
          { icon: FaHourglassHalf, label: "On trial", value: count("TRIAL"), sub: `${trialsEndingSoon} end within 7 days` },
        ]}
      />

      <div className="anim-rise flex flex-wrap gap-4" style={{ "--d": "260ms" }}>
        <div className="min-w-0 flex-[2_1_460px] rounded-[18px] border border-[#EFE6D6] bg-white px-5 pb-3 pt-1 sm:px-6">
          <div className="flex items-center justify-between py-3.5">
            <h2 className="m-0 font-display text-xl font-bold">Newest landlords</h2>
            <button onClick={onOpenLandlords} className="min-h-[44px] px-1 text-sm font-semibold text-brand-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500">
              View all
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="stack-sm w-full border-collapse text-sm">
              <thead>
                <tr className="text-left text-[13px] text-site-muted">
                  <th className="border-b border-[#EEE6D8] py-2 pr-2 font-medium">Landlord</th>
                  <th className="border-b border-[#EEE6D8] py-2 pr-2 font-medium">Rooms</th>
                  <th className="border-b border-[#EEE6D8] py-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((l, i) => (
                  <tr key={l.id} className="anim-fade border-b border-[#F3ECDF] transition-colors last:border-b-0 hover:bg-site-cream" style={{ "--d": `${400 + i * 70}ms` }}>
                    <td className="py-3 pr-2">
                      <div className="flex items-center gap-3">
                        <Initials name={l.name} />
                        <div className="min-w-0">
                          <div className="font-semibold">{l.name}</div>
                          <div className="text-xs text-site-muted">Joined {formatDate(l.createdAt)}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 pr-2">{l.totalRooms}</td>
                    <td className="py-3">
                      <AccessBadge l={l} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="flex min-w-0 flex-[1_1_280px] flex-col gap-4">
          <div className="rounded-[18px] border border-[#EFE6D6] bg-white p-5">
            <h2 className="m-0 font-display text-xl font-bold">New landlords, last 6 weeks</h2>
            <div
              className="mt-4 flex h-[110px] items-end gap-2.5 border-b border-site-border"
              role="img"
              aria-label={`New landlord sign-ups per week, oldest to newest: ${weeks.join(", ")}`}
            >
              {weeks.map((n, i) => (
                <div key={i} className="flex h-full flex-1 flex-col items-center justify-end">
                  <span className="mb-1 text-[11px] text-site-muted">{n}</span>
                  <div
                    className={`anim-grow w-full rounded-t-md transition-[filter] duration-200 hover:brightness-110 ${i === 5 ? "bg-gradient-to-t from-brand-700 to-brand-500" : "bg-gradient-to-t from-[#D4A017] to-[#EBCB78]"}`}
                    style={{ height: `${Math.max((n / maxWeek) * 80, 3)}px`, "--d": `${450 + i * 60}ms` }}
                    title={`${n} new`}
                  />
                </div>
              ))}
            </div>
            <div className="mt-1.5 flex justify-between text-[11px] text-site-muted" aria-hidden="true">
              <span>6 weeks ago</span>
              <span>This week</span>
            </div>
          </div>

          <div className="rounded-[18px] border border-[#EFE6D6] bg-white p-5">
            <h2 className="m-0 font-display text-xl font-bold">Platform health</h2>
            <dl className="m-0 mt-3 space-y-2.5 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="flex items-center gap-2">
                  <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
                    {failedLogins24h > 10 && <span className="absolute inline-flex h-full w-full rounded-full bg-[#C0392B] opacity-60 motion-safe:animate-ping" />}
                    <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${failedLogins24h > 10 ? "bg-[#C0392B]" : "bg-[#1F6B3A]"}`} />
                  </span>
                  Failed logins, last 24h
                </dt>
                <dd className={`m-0 font-semibold tabular-nums ${failedLogins24h > 10 ? "text-[#8A1C1C]" : ""}`}>{logs ? <CountUp value={failedLogins24h} delay={500} /> : "…"}</dd>
              </div>
              <div>
                <div className="flex justify-between gap-3">
                  <dt>File storage used</dt>
                  <dd className={`m-0 font-semibold tabular-nums ${storage?.warning ? "text-[#8A1C1C]" : "text-[#1F6B3A]"}`}>
                    {storage ? `${storage.usedPercent}%` : "…"}
                  </dd>
                </div>
                {storage && (
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#EEE6D8]">
                    <div
                      className={`anim-fill h-full rounded-full ${storage.warning ? "bg-[#C0392B]" : "bg-[#1F6B3A]"}`}
                      style={{ width: `${Math.min(storage.usedPercent, 100)}%`, "--d": "600ms" }}
                    />
                  </div>
                )}
              </div>
            </dl>
          </div>

          <p className="m-0 rounded-[14px] bg-[#F6E7BC] px-4 py-3.5 text-[13px] leading-relaxed text-[#5A4100]">
            Super admin sees landlords, billing and counts only. Tenant records and private documents are never shown here.
          </p>
        </div>
      </div>
    </div>
  );
}

function LandlordForm({ initial, onSubmit, onCancel, submitting, error }) {
  const [form, setForm] = useState(
    initial || { name: "", email: "", password: "", phone: "", subscriptionStatus: "ACTIVE", nextBillingDate: "" }
  );
  const isEdit = !!initial;

  return (
    <form onSubmit={(e) => { e.preventDefault(); onSubmit(form); }}>
      <FormField label="Landlord's Name" name="name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} required />
      <FormField label="Email Address" name="email" type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} required disabled={isEdit} />
      {!isEdit && (
        <FormField label="Password" name="password" type="password" value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} required />
      )}
      <FormField label="Phone (optional)" name="phone" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} />

      {isEdit && (
        <>
          <div className="mb-4">
            <label className="mb-1.5 block text-sm font-semibold text-ink-700">Subscription Status</label>
            <select
              value={form.subscriptionStatus}
              onChange={(e) => setForm((f) => ({ ...f, subscriptionStatus: e.target.value }))}
              className="w-full rounded-xl border border-ink-200 bg-ink-50 px-3.5 py-3 text-sm text-ink-900 outline-none focus:border-brand-700 focus:bg-white"
            >
              {["TRIAL", "ACTIVE", "EXPIRED", "CANCELED"].map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
          <FormField
            label="Next Billing Date"
            name="nextBillingDate"
            type="date"
            value={form.nextBillingDate}
            onChange={(e) => setForm((f) => ({ ...f, nextBillingDate: e.target.value }))}
          />
          <label className="mb-4 flex cursor-pointer items-start gap-2.5 rounded-lg bg-ink-50 px-3.5 py-3">
            <input
              type="checkbox"
              checked={form.automaticPaymentsEnabled}
              onChange={(e) => setForm((f) => ({ ...f, automaticPaymentsEnabled: e.target.checked }))}
              className="mt-0.5 h-4 w-4 rounded border-ink-300 text-brand-700 focus:ring-gold-500"
            />
            <span className="text-xs text-ink-600">
              <span className="block font-semibold text-ink-800">Automatic Payments add-on</span>
              Lets this landlord's tenants/shop owners pay rent online through Paystack. Enable only once they've
              requested and paid for the add-on.
              <AddonPriceNote />
            </span>
          </label>
        </>
      )}

      {error && <p className="mb-4 text-sm font-medium text-red-500">{error}</p>}
      <div className="flex gap-3">
        <button type="button" onClick={onCancel} className="flex-1 rounded-xl border border-ink-200 py-2.5 text-sm font-bold text-ink-600 hover:bg-ink-50">Cancel</button>
        <button type="submit" disabled={submitting} className="flex-1 rounded-xl bg-brand-700 py-2.5 text-sm font-bold text-white hover:bg-brand-800 disabled:opacity-60">
          {submitting ? "Saving…" : isEdit ? "Save Changes" : "Create Landlord"}
        </button>
      </div>
    </form>
  );
}


function PropertiesDetailSection({ landlords }) {
  const [expanded, setExpanded] = useState({});
  const [search, setSearch] = useState("");

  const term = search.trim().toLowerCase();
  const filtered = term
    ? landlords.filter(
        (l) => l.name.toLowerCase().includes(term) || l.properties.some((p) => p.name.toLowerCase().includes(term))
      )
    : landlords;

  return (
    <div>
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="m-0 font-display text-lg font-bold text-ink-900">Landlords &amp; their properties</h2>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          data-no-dirty
          placeholder="Search landlord or property…"
          className="w-full rounded-lg border border-ink-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-700 sm:w-64"
        />
      </div>

      <div className="space-y-3">
        {filtered.map((l) => {
          const isOpen = !!expanded[l.id];
          return (
            <div key={l.id} className="overflow-hidden rounded-[18px] border border-[#EFE6D6] bg-white transition-shadow duration-300 hover:shadow-[0_10px_24px_rgba(60,10,10,0.10)]">
              <button
                onClick={() => setExpanded((e) => ({ ...e, [l.id]: !e[l.id] }))}
                className="flex w-full flex-col gap-2.5 p-4 text-left sm:flex-row sm:items-center sm:justify-between sm:gap-3"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F6E7BC] text-sm font-bold text-brand-700">
                    {l.name.slice(0, 2).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-ink-900">{l.name}</div>
                    <div className="break-words text-xs text-ink-400 [overflow-wrap:anywhere]">
                      {l.email} · {l.accountType || "—"}
                    </div>
                  </div>
                </div>
                {/* On phones the figures sit on their own line under the name. */}
                <div className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 pl-[52px] text-xs text-ink-500 sm:w-auto sm:shrink-0 sm:pl-0">
                  <span>Properties: <b className="text-ink-800">{l.totalProperties}</b></span>
                  <span>Rooms: <b className="text-ink-800">{l.totalRooms}</b></span>
                  <span>Stores: <b className="text-ink-800">{l.totalStores}</b></span>
                  <span className="ml-auto sm:ml-0">
                    <FaChevronRight size={11} className={`transition-transform duration-300 ${isOpen ? "rotate-90" : ""}`} aria-hidden="true" />
                  </span>
                </div>
              </button>

              {isOpen && (
                <div className="anim-rise divide-y divide-[#F3ECDF] border-t border-[#F3ECDF]">
                  {l.properties.length === 0 ? (
                    <p className="px-4 py-3 text-xs text-ink-400">No properties yet.</p>
                  ) : (
                    l.properties.map((p) => (
                      <div key={p.id} className="flex items-center justify-between gap-3 px-4 py-2.5 pl-14">
                        <div className="flex items-center gap-2.5">
                          {p.propertyType === "COMMERCIAL" ? (
                            <FaStore size={12} className="text-ink-400" />
                          ) : (
                            <FaHome size={12} className="text-ink-400" />
                          )}
                          <span className="text-sm font-semibold text-ink-800">{p.name}</span>
                          <Badge tone={p.propertyType === "COMMERCIAL" ? "bg-ink-200 text-ink-700" : "bg-[#EEEAE3] text-[#4A443D]"}>
                            {p.propertyType === "COMMERCIAL" ? "Commercial" : "Residential"}
                          </Badge>
                        </div>
                        <div className="text-xs text-ink-500">
                          {p.totalRooms} {p.propertyType === "COMMERCIAL" ? "units" : "rooms"} · {p.occupiedRooms} occupied
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function LandlordsSection({ landlords, onCreate, onEdit, onToggleActive, onDelete }) {
  const paidCount = landlords.filter((l) => accessOf(l) === "ACTIVE").length;
  const trialCount = landlords.filter((l) => accessOf(l) === "TRIAL").length;
  const totalRooms = landlords.reduce((sum, l) => sum + l.totalRooms, 0);

  return (
    <div>
      <StatementCard
        className="mb-5"
        eyebrow="Accounts"
        title="Landlords on RentaFlow"
        cols={4}
        badge={
          <button onClick={onCreate} className={`${heroButton} min-h-[40px] px-4`}>
            <FaPlus size={11} aria-hidden="true" /> Add landlord
          </button>
        }
        figures={[
          { icon: FaBuilding, label: "Signed up", value: landlords.length },
          { icon: FaCheckCircle, label: "Paid", value: paidCount, tone: "text-[#1F6B3A]" },
          { icon: FaHourglassHalf, label: "On free trial", value: trialCount },
          { icon: FaHome, label: "Rooms managed", value: totalRooms },
        ]}
      />

      <h2 className="mb-3 font-display text-lg font-bold text-ink-900">Landlord accounts</h2>

      {/* Phones and tablets: one card per landlord. */}
      <div className="space-y-3 lg:hidden">
        {landlords.map((l, i) => {
          const off = l.subscriptionStatus === "CANCELED";
          return (
            <div key={l.id} className="anim-rise rounded-[18px] border border-[#EFE6D6] bg-white p-4" style={{ "--d": `${Math.min(i, 8) * 50}ms` }}>
              <div className="flex items-start gap-3">
                <Initials name={l.name} />
                <div className="min-w-0 flex-1">
                  <div className="break-words font-display text-[17px] font-bold leading-tight text-ink-900">{l.name}</div>
                  <div className="break-words text-xs text-ink-500 [overflow-wrap:anywhere]">{l.email}</div>
                </div>
                <AccessBadge l={l} />
              </div>
              <dl className="m-0 mt-3 grid grid-cols-2 gap-2 text-sm">
                {[
                  ["Rooms", l.totalRooms],
                  ["Tenants", l.totalTenants],
                  ["Online rent", (l.addonActive ?? l.automaticPaymentsEnabled) ? "On" : "Off"],
                  ["Next billing", l.nextBillingDate ? formatDate(l.nextBillingDate) : "—"],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-xl bg-site-cream px-3 py-2">
                    <dt className="text-[11px] font-semibold uppercase tracking-wide text-ink-400">{k}</dt>
                    <dd className="m-0 font-semibold text-ink-900">{v}</dd>
                  </div>
                ))}
              </dl>
              <p className="m-0 mt-2 text-xs text-ink-400">Signed up {formatDate(l.createdAt)}</p>
              <div className="mt-3 grid grid-cols-3 gap-2 border-t border-[#F3ECDF] pt-3">
                <button onClick={() => onEdit(l)} className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#E6D8BF] text-xs font-bold text-brand-700 hover:bg-site-cream">
                  <FaEdit size={12} aria-hidden="true" /> Edit
                </button>
                <button
                  onClick={() => onToggleActive(l)}
                  className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border text-xs font-bold ${off ? "border-[#BFE0C9] text-[#1F6B3A] hover:bg-[#E3F2E7]" : "border-[#E6D8BF] text-ink-700 hover:bg-site-cream"}`}
                >
                  {off ? <FaCheckCircle size={12} aria-hidden="true" /> : <FaBan size={12} aria-hidden="true" />} {off ? "Reactivate" : "Block"}
                </button>
                <button onClick={() => onDelete(l)} className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#F3C7C7] text-xs font-bold text-[#8A1C1C] hover:bg-[#FBE6E6]">
                  <FaTrash size={11} aria-hidden="true" /> Delete
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="hidden overflow-x-auto rounded-[18px] border border-[#EFE6D6] bg-white lg:block">
        <table className="stack-sm w-full sm:min-w-[820px] text-left text-sm">
          <thead>
            <tr className="text-xs font-bold uppercase text-ink-400">
              <th className="px-4 py-3">Landlord</th>
              <th className="px-4 py-3">Rooms</th>
              <th className="px-4 py-3">Tenants</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Auto-Pay</th>
              <th className="px-4 py-3">Next Billing</th>
              <th className="px-4 py-3">Signed Up</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F3ECDF]">
            {landlords.map((l) => (
              <tr key={l.id} className="transition-colors hover:bg-site-cream">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <Initials name={l.name} />
                    <div className="min-w-0">
                      <div className="font-semibold text-ink-800">{l.name}</div>
                      <div className="text-xs text-ink-400">{l.email}</div>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3 text-ink-600">{l.totalRooms}</td>
                <td className="px-4 py-3 text-ink-600">{l.totalTenants}</td>
                <td className="px-4 py-3"><AccessBadge l={l} /></td>
                <td className="px-4 py-3">
                  {(l.addonActive ?? l.automaticPaymentsEnabled) ? <Badge tone="bg-green-100 text-green-700">Enabled</Badge> : <span className="text-ink-300">Off</span>}
                </td>
                <td className="px-4 py-3 text-ink-600">{l.nextBillingDate ? formatDate(l.nextBillingDate) : "—"}</td>
                <td className="px-4 py-3 text-ink-600">{formatDate(l.createdAt)}</td>
                <td className="px-4 py-3">
                  <div className="flex gap-3">
                    <button onClick={() => onEdit(l)} className="text-ink-400 hover:text-brand-700" title="Edit">
                      <FaEdit size={13} />
                    </button>
                    <button
                      onClick={() => onToggleActive(l)}
                      className={l.subscriptionStatus === "CANCELED" ? "text-ink-400 hover:text-green-600" : "text-ink-400 hover:text-red-600"}
                      title={l.subscriptionStatus === "CANCELED" ? "Reactivate" : "Deactivate"}
                    >
                      {l.subscriptionStatus === "CANCELED" ? <FaCheckCircle size={13} /> : <FaBan size={13} />}
                    </button>
                    <button onClick={() => onDelete(l)} className="text-ink-400 hover:text-red-600" title="Delete permanently">
                      <FaTrash size={13} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function formatBytes(bytes) {
  if (bytes === null || bytes === undefined) return "—";
  const gb = bytes / 1024 ** 3;
  if (gb >= 1) return `${gb.toFixed(2)} GB`;
  return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
}

function StorageUsageCard({ usage }) {
  if (!usage) return null;
  if (!usage.data) {
    return <div className="rounded-[18px] border border-[#EFE6D6] bg-white p-5 text-sm text-ink-500">{usage.error || "Storage usage unavailable."}</div>;
  }
  const d = usage.data;
  return (
    <div className={`rounded-[18px] border p-5 ${d.warning ? "border-[#F2D27A] bg-[#FFF1CC]" : "border-[#EFE6D6] bg-white"}`}>
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-bold text-ink-900">Cloudinary Storage ({d.plan} plan)</h3>
        {d.warning && <span className="text-xs font-bold text-amber-700">⚠ Approaching monthly limit</span>}
      </div>
      <div className="mb-2 h-2 w-full overflow-hidden rounded-full bg-white">
        <div
          className={`anim-fill h-full rounded-full ${d.warning ? "bg-amber-500" : "bg-[#1F6B3A]"}`}
          style={{ width: `${Math.min(d.usedPercent, 100)}%` }}
        />
      </div>
      <p className="text-xs text-ink-500">
        {d.creditsUsed} / {d.creditsLimit} credits used ({d.usedPercent}%) — {formatBytes(d.storageBytes)} stored, {d.objectCount} files.
        Free tier suspends uploads (no overage billing) once credits run out for the month.
      </p>
    </div>
  );
}

function RevenueSection({ revenue, storageUsage }) {
  if (!revenue) return null;
  return (
    <div>
      <StatementCard
        className="mb-5"
        eyebrow="Plan payments"
        title="Revenue"
        cols={2}
        figures={[
          { icon: FaMoneyBillWave, label: "This month", value: formatNaira(revenue.monthlyRevenue || 0), tone: "text-[#1F6B3A]" },
          { icon: FaFileInvoiceDollar, label: "All time", value: formatNaira(revenue.totalRevenue || 0) },
        ]}
      />
      <div className="mb-6 rounded-[18px] border border-[#EFE6D6] bg-white p-5">
        <h3 className="mb-3 text-sm font-bold text-ink-900">Monthly Revenue (last 12 months)</h3>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={revenue.monthlySeries} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="revenueFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#5C1010" stopOpacity={0.35} />
                  <stop offset="100%" stopColor="#5C1010" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#8792a2" }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: "#8792a2" }} axisLine={false} tickLine={false} tickFormatter={(v) => (v >= 1000 ? `₦${(v / 1000).toFixed(0)}k` : `₦${v}`)} width={50} />
              <Tooltip formatter={(value) => formatNaira(value)} />
              <Area type="monotone" dataKey="total" stroke="#5C1010" strokeWidth={2.5} fill="url(#revenueFill)" name="Revenue" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
      <StorageUsageCard usage={storageUsage} />
    </div>
  );
}


function ActivityLogsSection({ logs, landlords, roleFilter, setRoleFilter, landlordFilter, setLandlordFilter }) {
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="m-0 font-display text-lg font-bold text-ink-900">Who logged in</h2>
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="rounded-lg border border-ink-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-700"
          >
            <option value="">All Roles</option>
            <option value="LANDLORD">Landlord</option>
            <option value="SECRETARY">Secretary</option>
          </select>
          <select
            value={landlordFilter}
            onChange={(e) => setLandlordFilter(e.target.value)}
            className="rounded-lg border border-ink-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-700"
          >
            <option value="">All Landlords</option>
            {landlords.map((l) => (
              <option key={l.id} value={l.id}>{l.name}</option>
            ))}
          </select>
        </div>
      </div>

      {logs.length === 0 ? (
        <div className="rounded-[18px] border border-[#EFE6D6] bg-white p-8 text-center text-sm text-ink-400">No activity recorded yet.</div>
      ) : (
        <>
        <div className="space-y-2.5 lg:hidden">
          {logs.map((log, i) => {
            const ok = log.action === "LOGIN_SUCCESS";
            return (
              <div key={log.id} className={`anim-fade rounded-[16px] border border-l-4 border-[#EFE6D6] bg-white p-3.5 ${ok ? "border-l-[#1F6B3A]" : "border-l-[#C0392B]"}`} style={{ "--d": `${Math.min(i, 12) * 35}ms` }}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="break-words font-semibold text-ink-900 [overflow-wrap:anywhere]">{log.userName || `Unknown (${log.attemptedEmail || "no email"})`}</div>
                    <div className="text-xs text-ink-500">
                      {log.userRole === "SECRETARY" ? "Secretary" : log.userRole === "LANDLORD" ? "Landlord" : log.userRole}
                      {log.landlord?.name ? ` · ${log.landlord.name}` : ""}
                    </div>
                  </div>
                  <span className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${ok ? "bg-[#E3F2E7] text-[#1F6B3A]" : "bg-[#FBE6E6] text-[#8A1C1C]"}`}>
                    {ok ? <FaCheckCircle size={10} aria-hidden="true" /> : <FaExclamationTriangle size={10} aria-hidden="true" />} {ok ? "Logged in" : "Failed"}
                  </span>
                </div>
                <div className="mt-1.5 flex flex-wrap justify-between gap-x-3 text-xs text-ink-400">
                  <span>{new Date(log.createdAt).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })}</span>
                  {log.ipAddress && <span className="font-mono">{log.ipAddress}</span>}
                </div>
              </div>
            );
          })}
        </div>
        <div className="hidden overflow-x-auto rounded-[18px] border border-[#EFE6D6] bg-white lg:block">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead>
              <tr className="text-xs font-bold uppercase text-ink-400">
                <th className="px-4 py-3">Date &amp; Time</th>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Landlord Account</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">IP Address</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3ECDF]">
              {logs.map((log, i) => (
                <tr key={log.id} className="anim-fade transition-colors hover:bg-site-cream" style={{ "--d": `${Math.min(i, 12) * 35}ms` }}>
                  <td className="px-4 py-3 text-ink-600">{new Date(log.createdAt).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })}</td>
                  <td className="px-4 py-3 text-ink-800">{log.userName || `Unknown (${log.attemptedEmail || "no email"})`}</td>
                  <td className="px-4 py-3"><Badge tone="bg-[#EEEAE3] text-[#4A443D]">{log.userRole}</Badge></td>
                  <td className="px-4 py-3 text-ink-600">{log.landlord?.name || "—"}</td>
                  <td className="px-4 py-3">
                    {log.action === "LOGIN_SUCCESS" ? (
                      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[#E3F2E7] px-2.5 py-1 text-xs font-semibold text-[#1F6B3A]">
                        <FaCheckCircle size={11} aria-hidden="true" /> Login successful
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[#FBE6E6] px-2.5 py-1 text-xs font-semibold text-[#8A1C1C]">
                        <FaExclamationTriangle size={11} aria-hidden="true" /> Failed login attempt
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-ink-500">{log.ipAddress || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </>
      )}
    </div>
  );
}

function TransactionsSection({ transactions }) {
  return (
    <div>
      <h2 className="mb-3 font-display text-lg font-bold text-ink-900">Billing transactions</h2>
      {transactions.length === 0 ? (
        <div className="rounded-[18px] border border-[#EFE6D6] bg-white p-8 text-center text-sm text-ink-400">
          No billing transactions yet — this fills in once Paystack subscription billing is wired up.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-[18px] border border-[#EFE6D6] bg-white">
          <table className="stack-sm w-full sm:min-w-[700px] text-left text-sm">
            <thead>
              <tr className="text-xs font-bold uppercase text-ink-400">
                <th className="px-4 py-3">Landlord</th>
                <th className="px-4 py-3">Plan</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Reference</th>
                <th className="px-4 py-3">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3ECDF]">
              {transactions.map((t) => (
                <tr key={t.id} className="transition-colors hover:bg-site-cream">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-ink-800">{t.landlord.name}</div>
                    <div className="text-xs text-ink-400">{t.landlord.email}</div>
                  </td>
                  <td className="px-4 py-3 text-ink-600">{t.plan?.name || "—"}</td>
                  <td className="px-4 py-3 font-semibold text-ink-800">{formatNaira(t.amount)}</td>
                  <td className="px-4 py-3">
                    <Badge tone={t.status === "SUCCESS" ? "bg-green-100 text-green-700" : t.status === "FAILED" ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700"}>
                      {t.status}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-ink-500">{t.paystackReference}</td>
                  <td className="px-4 py-3 text-ink-600">{formatDate(t.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function AdminDashboard() {
  const { user, logout } = useAuth();
  const [section, setSection] = useState("overview");
  const [navOpen, setNavOpen] = useState(false);
  // Close the phone menu with the Escape key.
  useEffect(() => {
    if (!navOpen) return undefined;
    const onKey = (e) => e.key === "Escape" && setNavOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [navOpen]);
  // New landlord support messages: checked now and every minute while open.
  const [supportUnread, setSupportUnread] = useState(0);
  useEffect(() => {
    let alive = true;
    const check = () =>
      supportApi
        .adminUnread()
        .then((r) => alive && setSupportUnread(r.data.unread))
        .catch(() => {});
    check();
    const timer = setInterval(check, 60000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);
  const [landlords, setLandlords] = useState(null);
  const [revenue, setRevenue] = useState(null);
  const [storageUsage, setStorageUsage] = useState(null);
  const [transactions, setTransactions] = useState(null);
  const [activityLogs, setActivityLogs] = useState(null);
  const [roleFilter, setRoleFilter] = useState("");
  const [landlordFilter, setLandlordFilter] = useState("");
  const [error, setError] = useState("");

  const [landlordModal, setLandlordModal] = useState(null); // { mode: 'create' | 'edit', landlord? }
  const [toggleTarget, setToggleTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  function loadLandlords() {
    superAdminApi.listLandlords().then((res) => setLandlords(res.data)).catch((err) => setError(err.message));
  }
  function loadRevenue() {
    superAdminApi.revenue().then((res) => setRevenue(res.data)).catch((err) => setError(err.message));
    superAdminApi.storageUsage().then((res) => setStorageUsage(res)).catch(() => {});
  }
  function loadTransactions() {
    superAdminApi.transactions().then((res) => setTransactions(res.data)).catch((err) => setError(err.message));
  }
  function loadActivityLogs() {
    superAdminApi
      .activityLogs({ role: roleFilter, landlordId: landlordFilter })
      .then((res) => setActivityLogs(res.data))
      .catch((err) => setError(err.message));
  }

  useEffect(() => {
    loadLandlords();
  }, []);

  useEffect(() => {
    if ((section === "revenue" || section === "overview") && !revenue) loadRevenue();
    if (section === "overview" && !activityLogs) loadActivityLogs();
    if (section === "transactions" && !transactions) loadTransactions();
    if (section === "activity-logs") loadActivityLogs();
  }, [section]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (section === "activity-logs") loadActivityLogs();
  }, [roleFilter, landlordFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleLandlordSubmit(form) {
    setSubmitting(true);
    setFormError("");
    try {
      if (landlordModal.mode === "create") {
        await superAdminApi.createLandlord(form);
      } else {
        await superAdminApi.updateLandlord(landlordModal.landlord.id, {
          name: form.name,
          phone: form.phone,
          subscriptionStatus: form.subscriptionStatus,
          nextBillingDate: form.nextBillingDate || null,
          automaticPaymentsEnabled: form.automaticPaymentsEnabled,
        });
      }
      setLandlordModal(null);
      loadLandlords();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleActive() {
    try {
      if (toggleTarget.subscriptionStatus === "CANCELED") {
        await superAdminApi.reactivateLandlord(toggleTarget.id);
      } else {
        await superAdminApi.deactivateLandlord(toggleTarget.id);
      }
      setToggleTarget(null);
      loadLandlords();
    } catch (err) {
      setError(err.message);
      setToggleTarget(null);
    }
  }

  async function handleDeleteLandlord() {
    try {
      await superAdminApi.deleteLandlord(deleteTarget.id);
      setDeleteTarget(null);
      loadLandlords();
    } catch (err) {
      setError(err.message);
      setDeleteTarget(null);
    }
  }


  return (
    <div className="flex min-h-screen flex-col bg-site-cream text-site-text lg:flex-row">
      {/* Phones: a top bar with a scrollable row of sections. lg+: deep-maroon sidebar. */}
      {/* Stays put while the page scrolls: a pinned top bar on phones, a
          full-height sidebar on computers (scrolls inside itself if needed). */}
      {/* Phones: a slim top bar with a menu button; the sections open as a
          sidebar that slides in from the left. Computers: the sidebar stays put. */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-3 bg-site-deep px-4 py-3 text-white shadow-[0_6px_18px_rgba(0,0,0,0.18)] lg:hidden">
        <div className="flex min-w-0 items-center gap-2.5">
          <svg width="34" height="34" viewBox="0 0 36 36" aria-hidden="true">
              <rect width="36" height="36" rx="10" fill="#D4A017" />
              <path d="M9 18l9-7 9 7v9H9z" fill="none" stroke="#2B0808" strokeWidth="2.4" strokeLinejoin="round" />
              <path d="M15 27v-6h6v6" fill="none" stroke="#2B0808" strokeWidth="2.4" />
            </svg>
          <span className="truncate font-display text-[20px] font-bold">{SECTIONS.find((x) => x.key === section)?.label || "Admin"}</span>
        </div>
        <button
          onClick={() => setNavOpen(true)}
          aria-label="Open menu"
          aria-expanded={navOpen}
          className={`relative flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 ${adminRing}`}
        >
          <FaBars size={17} aria-hidden="true" />
          {supportUnread > 0 && <span className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full bg-gold-500 ring-2 ring-site-deep" aria-hidden="true" />}
        </button>
      </header>
      {navOpen && <div className="anim-fade fixed inset-0 z-40 bg-black/50 lg:hidden" onClick={() => setNavOpen(false)} aria-hidden="true" />}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col overflow-y-auto bg-site-deep px-4 py-6 text-[#E8DADA] shadow-2xl transition-transform duration-300 lg:sticky lg:top-0 lg:z-auto lg:h-screen lg:w-60 lg:max-w-none lg:shrink-0 lg:translate-x-0 lg:shadow-none ${navOpen ? "translate-x-0" : "-translate-x-full"}`}
        aria-label="Admin menu"
      >
        <div className="flex items-center justify-between gap-3 pb-5">
          <div className="flex items-center gap-2.5 px-2 text-white">
            <svg width="34" height="34" viewBox="0 0 36 36" aria-hidden="true">
              <rect width="36" height="36" rx="10" fill="#D4A017" />
              <path d="M9 18l9-7 9 7v9H9z" fill="none" stroke="#2B0808" strokeWidth="2.4" strokeLinejoin="round" />
              <path d="M15 27v-6h6v6" fill="none" stroke="#2B0808" strokeWidth="2.4" />
            </svg>
            <span className="font-display text-[22px] font-bold">Admin</span>
          </div>
          <button onClick={() => setNavOpen(false)} aria-label="Close menu" className={`flex h-10 w-10 items-center justify-center rounded-xl hover:bg-[#431010] lg:hidden ${adminRing}`}>
            <FaTimes size={16} aria-hidden="true" />
          </button>
        </div>
        <nav aria-label="Admin sections" className="flex flex-col gap-1.5">
          {SECTIONS.map((s) => (
            <button
              key={s.key}
              onClick={() => {
                setSection(s.key);
                setNavOpen(false);
              }}
              aria-current={section === s.key ? "page" : undefined}
              className={`relative flex min-h-[44px] shrink-0 items-center gap-2.5 whitespace-nowrap rounded-xl px-3.5 text-left text-[15px] transition-all duration-200 ${adminRing} ${
                section === s.key
                  ? "bg-[#431010] font-semibold text-white before:absolute before:bottom-2.5 before:left-0 before:top-2.5 before:w-1 before:rounded-full before:bg-gold-500"
                  : "font-medium hover:bg-[#431010] motion-safe:hover:translate-x-1"
              }`}
            >
              <s.icon size={13} aria-hidden="true" className={section === s.key ? "text-gold-400" : ""} /> {s.label}
              {s.key === "support" && supportUnread > 0 && (
                <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-gold-500 px-1.5 text-[11px] font-bold text-ink-900" aria-label={`${supportUnread} new`}>
                  {supportUnread}
                </span>
              )}
            </button>
          ))}
        </nav>
        <div className="mt-auto border-t border-white/10 pt-4">
          <p className="m-0 flex items-center gap-2 px-3 text-xs text-[#F3D9A0]">
            <FaCrown size={11} aria-hidden="true" /> {user.fullName}
          </p>
          <button onClick={logout} className={`mt-2 flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-[15px] font-medium hover:bg-[#431010] ${adminRing}`}>
            <FaSignOutAlt size={13} aria-hidden="true" /> Logout
          </button>
        </div>
      </aside>

      <main className="min-w-0 flex-1 px-4 py-6 sm:px-7 sm:py-7">
        <PageHero
          icon={section === "overview" ? FaCrown : SECTIONS.find((s) => s.key === section)?.icon}
          eyebrow={`Super admin · ${greetingNow()}, ${user.fullName?.split(" ")[0] || ""}`}
          title={section === "overview" ? "Platform overview" : SECTIONS.find((s) => s.key === section)?.label}
          subtitle={SECTION_HELP[section] || new Date().toLocaleDateString("en-NG", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Lagos" })}
        />

        {error && <div className="mb-4 rounded-xl bg-[#FBE6E6] px-4 py-3 text-sm font-medium text-[#8A1C1C]">{error}</div>}

        {/* Re-keyed per section so each switch glides in. */}
        <div key={section} className="anim-rise">
        {supportUnread > 0 && section !== "support" && (
          <button
            onClick={() => setSection("support")}
            className="mb-4 flex w-full items-center gap-3 rounded-xl bg-[#FFF1CC] px-4 py-3.5 text-left text-sm font-medium text-[#6B4E00] transition hover:bg-[#FBE7A8]"
          >
            <FaHeadset size={15} className="shrink-0" aria-hidden="true" />
            <span className="flex-1">
              <b>{supportUnread} new support message{supportUnread === 1 ? "" : "s"}</b> from landlords — tap to read and reply.
            </span>
          </button>
        )}
        {section === "support" && <SupportSection onUnreadChange={setSupportUnread} />}
        {section === "overview" && landlords && (
          <OverviewSection
            landlords={landlords}
            revenue={revenue}
            storageUsage={storageUsage}
            logs={activityLogs}
            onOpenLandlords={() => setSection("landlords")}
          />
        )}

        {section === "landlords" && landlords && (
          <LandlordsSection
            landlords={landlords}
            onCreate={() => setLandlordModal({ mode: "create" })}
            onEdit={(l) =>
              setLandlordModal({
                mode: "edit",
                landlord: {
                  name: l.name,
                  email: l.email,
                  phone: l.phone || "",
                  subscriptionStatus: l.subscriptionStatus,
                  nextBillingDate: l.nextBillingDate?.slice(0, 10) || "",
                  automaticPaymentsEnabled: l.automaticPaymentsEnabled,
                },
              })
            }
            onToggleActive={(l) => setToggleTarget(l)}
            onDelete={(l) => setDeleteTarget(l)}
          />
        )}
        {section === "properties-detail" && landlords && <PropertiesDetailSection landlords={landlords} />}
        {section === "activity-logs" && activityLogs && (
          <ActivityLogsSection
            logs={activityLogs}
            landlords={landlords || []}
            roleFilter={roleFilter}
            setRoleFilter={setRoleFilter}
            landlordFilter={landlordFilter}
            setLandlordFilter={setLandlordFilter}
          />
        )}
        {section === "billing" && <BillingSection landlordCount={landlords?.length} onChanged={loadLandlords} />}
        {section === "revenue" && <RevenueSection revenue={revenue} storageUsage={storageUsage} />}
        {section === "transactions" && transactions && <TransactionsSection transactions={transactions} />}
        </div>
      </main>

      <Modal open={!!landlordModal} title={landlordModal?.mode === "create" ? "Add Landlord" : "Edit Landlord"} onClose={() => setLandlordModal(null)}>
        {landlordModal && (
          <LandlordForm initial={landlordModal.mode === "edit" ? landlordModal.landlord : undefined} onSubmit={handleLandlordSubmit} onCancel={() => setLandlordModal(null)} submitting={submitting} error={formError} />
        )}
      </Modal>


      <ConfirmDialog
        open={!!toggleTarget}
        title={toggleTarget?.subscriptionStatus === "CANCELED" ? "Reactivate this landlord?" : "Deactivate this landlord?"}
        body={
          toggleTarget?.subscriptionStatus === "CANCELED"
            ? "This restores their (and their secretaries') ability to log in."
            : "This blocks the landlord and every secretary under them from logging in at all, until reactivated or the plan is renewed. Use this for support issues or non-payment."
        }
        confirmLabel={toggleTarget?.subscriptionStatus === "CANCELED" ? "Reactivate" : "Deactivate"}
        danger={toggleTarget?.subscriptionStatus !== "CANCELED"}
        onConfirm={handleToggleActive}
        onCancel={() => setToggleTarget(null)}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        title="Permanently delete this landlord?"
        body={`This permanently deletes "${deleteTarget?.name}" and every property, room, tenant, payment, and document under their account. This cannot be undone — deactivate instead if you just want to block access.`}
        confirmLabel="Delete Permanently"
        danger
        onConfirm={handleDeleteLandlord}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
