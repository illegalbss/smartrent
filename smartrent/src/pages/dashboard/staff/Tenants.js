import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { FaArrowRight, FaChevronRight, FaIdCard, FaBuilding, FaDoorOpen, FaMapMarkerAlt, FaSearch, FaStore, FaTimes, FaUserPlus, FaWhatsapp } from "react-icons/fa";
import DashboardShell from "../../../components/dashboard/DashboardShell";
import { Badge, EmptyState, formatNairaCompact, formatNaira, formatDate } from "../../../components/dashboard/UiKit";
import AuthImage from "../../../components/AuthImage";
import { STAFF_NAV } from "../../../config/navigation";
import { propertiesApi, roomsApi } from "../../../api/properties";
import { tenantsApi } from "../../../api/tenants";
import { whatsappUrl } from "../../../utils/whatsapp";
import { unitName } from "../../../utils/unitName";
import useAutoRefresh from "../../../hooks/useAutoRefresh";

const ring = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500";
const card = "rounded-[18px] border border-[#EFE6D6] bg-white";
const FREQ = { MONTHLY: "month", QUARTERLY: "quarter", YEARLY: "year" };

// One status per tenant: being past due wins, then their latest payment.
function statusOf(t) {
  if (t.isOverdue) return "OVERDUE";
  if (t.lastPaymentStatus === "PARTIAL") return "PARTIAL";
  if (t.lastPaymentStatus === "PAID") return "PAID";
  if (t.lastPaymentStatus === "OWING") return "OWING";
  return "NONE";
}
const STATUS = {
  OVERDUE: { label: "Overdue", tone: "red" },
  OWING: { label: "Owing", tone: "red" },
  PARTIAL: { label: "Part-paid", tone: "amber" },
  PAID: { label: "Paid", tone: "green" },
  NONE: { label: "No payments", tone: "ink" },
  VACANT: { label: "Vacant", tone: "amber" },
};
const FILTERS = [
  { key: "ALL", label: "All rooms", match: () => true },
  { key: "OWING", label: "Owing", match: (s) => s === "OVERDUE" || s === "OWING" },
  { key: "PARTIAL", label: "Part-paid", match: (s) => s === "PARTIAL" },
  { key: "PAID", label: "Paid", match: (s) => s === "PAID" },
  { key: "VACANT", label: "Vacant", match: (s) => s === "VACANT" },
];

function initials(name) {
  return String(name || "?")
    .split(" ")
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function reminderMessage(t) {
  const due = t.nextDueDate ? ` due on ${formatDate(t.nextDueDate)}` : "";
  return `Hello ${t.name}, this is a friendly reminder that your rent${due} has an outstanding balance of ${formatNaira(
    t.outstanding
  )}. Please let us know when you have paid. Thank you.`;
}

function PropertyThumb({ property, size = 28 }) {
  const icon = (
    <div className="flex h-full w-full items-center justify-center bg-[#F6E7BC] text-brand-700">
      {property.propertyType === "COMMERCIAL" ? <FaStore size={size} /> : <FaBuilding size={size} />}
    </div>
  );
  if (!property.hasPhoto) return icon;
  return <AuthImage src={propertiesApi.photoUrl(property.id)} alt="" className="h-full w-full object-cover" fallback={icon} />;
}

// Step 1: the property picker (always first).
function PropertyPicker({ properties, selectedId, onSelect }) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3" role="tablist" aria-label="Choose a property">
      {properties.map((p) => {
        const active = p.id === selectedId;
        const occ = p.totalRooms ? Math.round((p.occupiedRooms / p.totalRooms) * 100) : 0;
        return (
          <button
            key={p.id}
            role="tab"
            aria-selected={active}
            onClick={() => onSelect(p.id)}
            className={`flex w-full min-w-0 items-center gap-3 rounded-2xl border-2 bg-white p-3 text-left transition ${ring} ${
              active ? "border-brand-700 shadow-[0_8px_22px_rgba(60,10,10,0.14)]" : "border-[#EFE6D6] hover:border-brand-300"
            }`}
          >
            <span className="h-12 w-12 shrink-0 overflow-hidden rounded-xl">
              <PropertyThumb property={p} size={18} />
            </span>
            <span className="min-w-0 flex-1">
              <span className={`block truncate text-sm font-bold ${active ? "text-brand-700" : "text-site-text"}`}>{p.name}</span>
              <span className="block text-xs text-site-muted">
                {p.occupiedRooms}/{p.totalRooms} occupied · {p.tenantCount} tenant{p.tenantCount === 1 ? "" : "s"}
              </span>
              <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-[#F1E8D8]">
                <span className="block h-full rounded-full bg-brand-700" style={{ width: `${occ}%` }} />
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

function PropertyHeader({ property }) {
  const stats = [
    { label: "Rooms", value: property.totalRooms, color: "text-site-text" },
    { label: "Occupied", value: property.occupiedRooms, color: "text-[#1F6B3A]" },
    { label: "Vacant", value: property.vacantRooms, color: "text-[#8C670C]" },
    { label: "Outstanding", value: formatNairaCompact(property.outstanding), color: property.outstanding > 0 ? "text-[#8A1C1C]" : "text-[#1F6B3A]", title: formatNaira(property.outstanding) },
  ];
  return (
    <div className={`${card} anim-rise overflow-hidden`}>
      <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
        <div className="h-20 w-full shrink-0 overflow-hidden rounded-xl sm:h-20 sm:w-28">
          <PropertyThumb property={property} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="m-0 font-display text-2xl font-bold">{property.name}</h2>
            <Badge tone="ink">{property.propertyType === "COMMERCIAL" ? "Commercial" : "Residential"}</Badge>
          </div>
          <p className="m-0 mt-1 flex items-start gap-1.5 text-sm text-site-muted">
            <FaMapMarkerAlt size={11} className="mt-1 shrink-0" aria-hidden="true" /> {property.address}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to={`/dashboard/staff/properties/${property.id}/tenants`}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-gold-500 px-4 text-sm font-bold text-site-text transition motion-safe:hover:-translate-y-0.5 ${ring}`}
          >
            <FaUserPlus size={13} aria-hidden="true" /> Register tenant
          </Link>
          <Link
            to={`/dashboard/staff/properties/${property.id}/tenants`}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border-[1.5px] border-brand-700 px-4 text-sm font-bold text-brand-700 hover:bg-[#FBF5E6] ${ring}`}
          >
            Rooms, export &amp; login links <FaArrowRight size={11} aria-hidden="true" />
          </Link>
        </div>
      </div>
      <div className="grid grid-cols-4 border-t border-[#F3ECDF] bg-site-cream/60">
        {stats.map((s) => (
          <div key={s.label} className="border-r border-[#F3ECDF] px-2 py-3 text-center last:border-r-0" title={s.title}>
            <div className={`text-lg font-bold leading-tight ${s.color}`}>{s.value}</div>
            <div className="text-[10px] font-semibold uppercase tracking-wide text-site-muted">{s.label}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function SheetClose({ onClose }) {
  return (
    <button
      type="button"
      onClick={onClose}
      aria-label="Close"
      className={`absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full bg-site-cream text-ink-600 hover:bg-[#F1E8D8] ${ring}`}
    >
      <FaTimes size={13} aria-hidden="true" />
    </button>
  );
}

// On phones the tenant card slides up over the list, so there's no
// scrolling down to find it.
function TenantSheet({ row, property, onClose }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[60] flex items-end lg:hidden" role="dialog" aria-modal="true" aria-label="Tenant">
      <button type="button" aria-label="Close" onClick={onClose} className="absolute inset-0 bg-black/40 motion-safe:animate-[fade-in_200ms_ease-out]" />
      <div className="relative max-h-[88vh] w-full overflow-y-auto rounded-t-[26px] bg-site-cream p-3 pb-6 shadow-[0_-12px_40px_rgba(0,0,0,0.25)] motion-safe:animate-[sheet-up_260ms_ease-out]">
        <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-[#D9CFBD]" aria-hidden="true" />
        <TenantPanel row={row} property={property} onClose={onClose} />
      </div>
    </div>
  );
}

function TenantPanel({ row, property, onClose }) {
  if (!row) {
    return <div className={`${card} p-6 text-sm text-site-muted`}>Select a room to see the tenant&apos;s balance and quick actions.</div>;
  }
  if (!row.tenant) {
    return (
      <div className={`${card} relative p-6`} aria-live="polite">
        {onClose && <SheetClose onClose={onClose} />}
        <div className="text-xs font-semibold uppercase tracking-wide text-site-muted">{property?.name}</div>
        <h2 className="m-0 mt-1 font-display text-xl font-bold">
          {unitName(row.roomNumber, row.isStore)}
        </h2>
        <div className="mt-4 rounded-xl bg-[#FFF1CC] p-3.5 text-[#6B4E00]">
          <div className="font-display text-lg font-bold">Vacant</div>
          <div className="text-xs">
            Rent {formatNaira(row.rentAmount)} per {FREQ[row.rentFrequency] || "year"}
          </div>
        </div>
        <Link
          to={`/dashboard/staff/properties/${property.id}/tenants`}
          className={`mt-4 flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-brand-700 font-bold text-white ${ring}`}
        >
          <FaUserPlus size={13} aria-hidden="true" /> Register a tenant here
        </Link>
      </div>
    );
  }
  const t = row.tenant;
  const owes = Number(t.outstanding) > 0;
  const daysLate = t.isOverdue && t.daysUntilDue != null ? Math.abs(t.daysUntilDue) : null;
  return (
    <div key={t.id} className={`${card} anim-pop relative p-6`} aria-live="polite">
      {onClose && <SheetClose onClose={onClose} />}
      {/* Property and room first, then the person. */}
      <div className="text-xs font-semibold uppercase tracking-wide text-site-muted">
        {property?.name} · {unitName(row.roomNumber, row.isStore)}
      </div>
      <div className="mt-2 flex items-center gap-3">
        <div className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full bg-[#F6E7BC] font-display text-xl font-bold text-brand-700">
          {initials(t.name)}
        </div>
        <div className="min-w-0">
          <h2 className="m-0 truncate font-display text-xl font-bold">{t.name}</h2>
          <div className="truncate text-[13px] text-site-muted">{t.phone || "No phone"}</div>
        </div>
      </div>

      <Link
        to={`/dashboard/staff/tenants/${t.id}`}
        className={`cta-shine group mt-4 flex items-center gap-3 rounded-2xl bg-gradient-to-r from-brand-700 to-[#4A0F0F] px-4 py-3.5 text-white shadow-[0_8px_20px_rgba(90,20,20,0.25)] transition motion-safe:hover:-translate-y-0.5 ${ring}`}
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gold-500 text-brand-700">
          <FaIdCard size={17} aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-bold">Open tenant profile</span>
          <span className="block truncate text-xs text-[#F3D9A0]">Payments, documents &amp; lease</span>
        </span>
        <FaArrowRight className="cta-nudge shrink-0 text-gold-300" aria-hidden="true" />
      </Link>

      <div className={`mt-[18px] rounded-xl p-3.5 ${owes ? "bg-[#FBE6E6] text-[#8A1C1C]" : "bg-[#E3F2E7] text-[#1F6B3A]"}`}>
        <div className="text-xs">{owes ? "Balance due" : "Balance"}</div>
        <div className="font-display text-[28px] font-bold">{formatNaira(t.outstanding)}</div>
        <div className="text-xs">{daysLate !== null ? `${daysLate} day${daysLate === 1 ? "" : "s"} late` : STATUS[statusOf(t)].label}</div>
      </div>

      <dl className="m-0 mt-4 space-y-2 text-sm">
        {[
          ["Rent", `${formatNaira(row.rentAmount)} per ${FREQ[row.rentFrequency] || "year"}`],
          ["Next due", t.nextDueDate ? formatDate(t.nextDueDate) : "—"],
          ["Last payment", t.dateOfLastPayment ? `${formatDate(t.dateOfLastPayment)} · ${formatNaira(t.lastPaymentAmount)}` : "None yet"],
          ["Lease ends", t.dateExpiration ? formatDate(t.dateExpiration) : "—"],
        ].map(([k, v]) => (
          <div key={k} className="flex justify-between gap-3">
            <dt className="text-site-muted">{k}</dt>
            <dd className="m-0 text-right font-semibold">{v}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-[18px] flex flex-col gap-2.5">
        <Link to={`/dashboard/staff/tenants/${t.id}?action=pay`} className={`flex min-h-[48px] items-center justify-center rounded-xl bg-brand-700 font-bold text-white transition motion-safe:hover:-translate-y-0.5 ${ring}`}>
          Record payment
        </Link>
        {t.phone && owes && (
          <a
            href={whatsappUrl(t.phone, reminderMessage(t))}
            target="_blank"
            rel="noreferrer"
            className={`flex min-h-[48px] items-center justify-center gap-2 rounded-xl border-[1.5px] border-brand-700 bg-white font-bold text-brand-700 transition motion-safe:hover:-translate-y-0.5 ${ring}`}
          >
            <FaWhatsapp size={16} aria-hidden="true" /> Send WhatsApp reminder
          </a>
        )}
      </div>
    </div>
  );
}

export default function Tenants() {
  const [properties, setProperties] = useState(null);
  const [tenants, setTenants] = useState(null);
  const [rooms, setRooms] = useState({}); // propertyId -> rooms
  const [error, setError] = useState("");
  const [params, setParams] = useSearchParams();
  // The top bar's search sends people here with ?q=…
  const [search, setSearch] = useState(params.get("q") || "");
  useEffect(() => setSearch(params.get("q") || ""), [params]);
  const [filter, setFilter] = useState("ALL");
  const [selectedRoomId, setSelectedRoomId] = useState(null);
  const panelRef = useRef(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const closeSheet = useCallback(() => setSheetOpen(false), []);

  function load() {
    propertiesApi
      .list()
      .then((res) => setProperties(res.data))
      .catch((err) => setError(err.message));
    tenantsApi
      .list({ limit: 1000 })
      .then((res) => setTenants(res.data))
      .catch((err) => setError(err.message));
  }
  useEffect(load, []);

  const propertyId = params.get("property") || properties?.[0]?.id || null;
  const property = properties?.find((p) => p.id === propertyId) || null;

  // Rooms for the chosen property (cached per property).
  useEffect(() => {
    if (!propertyId || rooms[propertyId]) return;
    roomsApi
      .list(propertyId)
      .then((res) => setRooms((r) => ({ ...r, [propertyId]: res.data })))
      .catch((err) => setError(err.message));
  }, [propertyId, rooms]);

  // Every minute: fresh tenants, properties and this property's rooms.
  useAutoRefresh(() => {
    load();
    if (propertyId) {
      roomsApi
        .list(propertyId)
        .then((res) => setRooms((r) => ({ ...r, [propertyId]: res.data })))
        .catch(() => {});
    }
  });

  function chooseProperty(id) {
    const next = new URLSearchParams(params);
    next.set("property", id);
    next.delete("q");
    setParams(next, { replace: true });
    setFilter("ALL");
    setSelectedRoomId(null);
  }

  // Every room of the property, with its tenant (if any).
  const rows = useMemo(() => {
    const list = rooms[propertyId];
    if (!list || !tenants) return null;
    const byRoom = new Map(tenants.filter((t) => t.room).map((t) => [t.room.id, t]));
    return list.map((r) => {
      const tenant = byRoom.get(r.id) || null;
      return {
        roomId: r.id,
        roomNumber: r.roomNumber,
        rentAmount: r.rentAmount,
        rentFrequency: r.rentFrequency,
        isStore: r.unitType === "COMMERCIAL",
        tenant,
        status: tenant ? statusOf(tenant) : "VACANT",
      };
    });
  }, [rooms, propertyId, tenants]);

  const counts = useMemo(() => {
    const c = Object.fromEntries(FILTERS.map((f) => [f.key, 0]));
    for (const r of rows || []) for (const f of FILTERS) if (f.match(r.status)) c[f.key] += 1;
    return c;
  }, [rows]);

  const q = search.trim().toLowerCase();
  const visible = useMemo(() => {
    const match = FILTERS.find((f) => f.key === filter).match;
    return (rows || []).filter((r) => match(r.status) && (!q || [r.roomNumber, r.tenant?.name, r.tenant?.phone].some((v) => (v || "").toLowerCase().includes(q))));
  }, [rows, filter, q]);

  // Search across every property, grouped under the property name.
  const searchGroups = useMemo(() => {
    if (!q || !tenants || !properties) return null;
    const hits = tenants.filter((t) => [t.name, t.phone, t.email, t.room?.roomNumber, t.room?.propertyName].some((v) => (v || "").toLowerCase().includes(q)));
    return properties
      .map((p) => ({ property: p, tenants: hits.filter((t) => t.room?.propertyId === p.id) }))
      .filter((g) => g.tenants.length > 0);
  }, [q, tenants, properties]);

  const selected = visible.find((r) => r.roomId === selectedRoomId) || null;

  function selectRow(id) {
    setSelectedRoomId(id);
    setSheetOpen(window.matchMedia("(max-width: 1023px)").matches);
  }

  const totalTenants = tenants?.length ?? 0;

  return (
    <DashboardShell
      navItems={STAFF_NAV}
      title="Rooms & Tenants"
      subtitle={properties ? `${properties.length} propert${properties.length === 1 ? "y" : "ies"} · ${totalTenants} tenant${totalTenants === 1 ? "" : "s"} and shop owners` : "Choose a property to see its rooms and tenants"}
    >
      {error && <div className="mb-4 rounded-xl bg-[#FBE6E6] px-4 py-3 text-sm font-medium text-[#8A1C1C]">{error}</div>}

      {properties && properties.length === 0 && (
        <EmptyState
          icon={FaBuilding}
          title="No properties yet"
          body="Add a property first, then its rooms and tenants will show here."
          action={
            <Link to="/dashboard/staff/properties" className={`inline-flex min-h-[44px] items-center rounded-xl bg-brand-700 px-5 font-bold text-white ${ring}`}>
              Add a property
            </Link>
          }
        />
      )}

      {properties && properties.length > 0 && (
        <>
          <div className="mb-2 flex flex-wrap items-end justify-between gap-3">
            <h2 className="m-0 text-xs font-bold uppercase tracking-wider text-site-muted">1 · Choose a property</h2>
            <div className="relative w-full sm:w-80">
              <label htmlFor="tenant-search" className="sr-only">
                Search all tenants
              </label>
              <FaSearch size={13} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-site-muted" aria-hidden="true" />
              <input
                id="tenant-search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                data-no-dirty
                placeholder="Find a tenant in any property"
                className="min-h-[44px] w-full rounded-xl border-[1.5px] border-[#D9CFBD] bg-white pl-10 pr-9 text-base text-site-text outline-none focus:border-brand-700 focus:ring-[3px] focus:ring-[#F0D58A]"
              />
              {search && (
                <button onClick={() => setSearch("")} aria-label="Clear search" className="absolute right-3 top-1/2 -translate-y-1/2 text-site-muted hover:text-brand-700">
                  <FaTimes size={12} />
                </button>
              )}
            </div>
          </div>

          <PropertyPicker properties={properties} selectedId={propertyId} onSelect={chooseProperty} />

          {searchGroups ? (
            <section className="mt-5 space-y-4" aria-label="Search results">
              <h2 className="m-0 text-xs font-bold uppercase tracking-wider text-site-muted">Search results for “{search.trim()}”</h2>
              {searchGroups.length === 0 && <EmptyState icon={FaSearch} title="No tenant matches that search" />}
              {searchGroups.map((g) => (
                <div key={g.property.id} className={`${card} overflow-hidden`}>
                  <button onClick={() => chooseProperty(g.property.id)} className="flex w-full items-center gap-3 border-b border-[#F3ECDF] bg-site-cream/60 px-5 py-3 text-left">
                    <FaBuilding className="text-brand-700" aria-hidden="true" />
                    <span className="flex-1 font-display text-lg font-bold">{g.property.name}</span>
                    <span className="text-xs font-semibold text-brand-700">Open property →</span>
                  </button>
                  <ul className="m-0 list-none divide-y divide-[#F3ECDF] p-0">
                    {g.tenants.map((t) => {
                      const s = STATUS[statusOf(t)];
                      return (
                        <li key={t.id}>
                          <Link to={`/dashboard/staff/tenants/${t.id}`} className="group flex items-center gap-3 px-5 py-3 hover:bg-site-cream/60">
                            <span className="w-16 shrink-0 text-sm font-semibold text-site-muted">{t.room?.roomNumber}</span>
                            <span className="min-w-0 flex-1 truncate font-semibold">{t.name}</span>
                            <span className="hidden text-sm sm:inline">{formatNairaCompact(t.outstanding)}</span>
                            <Badge tone={s.tone}>{s.label}</Badge>
                            <FaChevronRight size={11} className="shrink-0 text-brand-700 transition group-hover:translate-x-1" aria-hidden="true" />
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </section>
          ) : (
            property && (
              <section className="mt-5 space-y-4">
                <h2 className="m-0 text-xs font-bold uppercase tracking-wider text-site-muted">2 · Rooms and tenants in this property</h2>
                <PropertyHeader key={property.id} property={property} />

                <div className="flex flex-wrap gap-2" role="group" aria-label="Filter rooms">
                  {FILTERS.map((f) => (
                    <button
                      key={f.key}
                      onClick={() => setFilter(f.key)}
                      aria-pressed={filter === f.key}
                      className={`min-h-[40px] rounded-full px-4 text-sm font-semibold transition ${ring} ${
                        filter === f.key ? "bg-brand-700 text-white" : "border-[1.5px] border-[#D9CFBD] bg-white text-site-text hover:border-brand-300"
                      }`}
                    >
                      {f.label} {rows ? <span className={filter === f.key ? "text-[#F3D9A0]" : "text-site-muted"}>{counts[f.key]}</span> : ""}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-start gap-4">
                  <div className={`${card} min-w-0 flex-[2_1_520px] px-3 pb-3 pt-1 sm:px-5`}>
                    {!rows ? (
                      <p className="p-4 text-sm text-site-muted">Loading rooms…</p>
                    ) : rows.length === 0 ? (
                      <div className="p-6 text-center">
                        <FaDoorOpen size={22} className="mx-auto text-brand-700" aria-hidden="true" />
                        <p className="m-0 mt-2 text-sm text-site-muted">No rooms in this property yet.</p>
                        <Link to={`/dashboard/staff/properties/${property.id}/tenants`} className="mt-2 inline-block text-sm font-semibold text-brand-700 underline">
                          Add rooms
                        </Link>
                      </div>
                    ) : visible.length === 0 ? (
                      <p className="p-4 text-sm text-site-muted">No rooms match this filter.</p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="stack-sm w-full border-collapse text-sm">
                          <thead>
                            <tr className="text-left text-[13px] text-site-muted">
                              <th className="border-b border-[#EEE6D8] px-2 py-3 font-medium">Room</th>
                              <th className="border-b border-[#EEE6D8] px-2 py-3 font-medium">Tenant</th>
                              <th className="hidden border-b border-[#EEE6D8] px-2 py-3 font-medium md:table-cell">Next due</th>
                              <th className="border-b border-[#EEE6D8] px-2 py-3 font-medium">Balance</th>
                              <th className="border-b border-[#EEE6D8] px-2 py-3 font-medium">Status</th>
                            </tr>
                          </thead>
                          <tbody>
                            {visible.map((r) => {
                              const s = STATUS[r.status];
                              const isSel = r.roomId === selectedRoomId;
                              return (
                                <tr
                                  key={r.roomId}
                                  onClick={() => selectRow(r.roomId)}
                                  className={`cursor-pointer border-b border-[#F3ECDF] last:border-b-0 ${isSel ? "bg-site-cream" : "hover:bg-site-cream/60"}`}
                                >
                                  <td className="whitespace-nowrap px-2 py-3">
                                    <span className="inline-flex items-center gap-1.5 font-semibold text-site-text">
                                      {r.isStore ? <FaStore size={11} className="text-site-muted" aria-hidden="true" /> : <FaDoorOpen size={11} className="text-site-muted" aria-hidden="true" />}
                                      {r.roomNumber}
                                    </span>
                                  </td>
                                  <td className="px-2 py-3">
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        selectRow(r.roomId);
                                      }}
                                      aria-pressed={isSel}
                                      className={`rounded text-left ${r.tenant ? "font-semibold text-site-text" : "italic text-site-muted"} ${ring}`}
                                    >
                                      {r.tenant ? r.tenant.name : "— vacant —"}
                                    </button>
                                    {r.tenant && (
                                      <Link
                                        to={`/dashboard/staff/tenants/${r.tenant.id}`}
                                        onClick={(e) => e.stopPropagation()}
                                        title={`Open ${r.tenant.name}'s profile`}
                                        className={`group ml-2 inline-flex items-center gap-1 rounded-full border border-gold-300 bg-gold-50 px-2.5 py-0.5 align-middle text-[11px] font-bold text-brand-700 transition hover:border-brand-700 hover:bg-brand-700 hover:text-white ${isSel ? "cta-pulse" : ""} ${ring}`}
                                      >
                                        Profile <FaChevronRight size={8} className="cta-nudge" aria-hidden="true" />
                                      </Link>
                                    )}
                                  </td>
                                  <td className="hidden whitespace-nowrap px-2 py-3 md:table-cell">{r.tenant?.nextDueDate ? formatDate(r.tenant.nextDueDate) : "—"}</td>
                                  <td className="whitespace-nowrap px-2 py-3">{r.tenant ? formatNairaCompact(r.tenant.outstanding) : "—"}</td>
                                  <td className="px-2 py-3">
                                    <Badge tone={s.tone}>{s.label}</Badge>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  <div ref={panelRef} className="hidden min-w-0 flex-[1_1_300px] scroll-mt-24 lg:sticky lg:top-24 lg:block">
                    <TenantPanel row={selected} property={property} />
                  </div>
                  {sheetOpen && selected && <TenantSheet row={selected} property={property} onClose={closeSheet} />}
                </div>
              </section>
            )
          )}
          {tenants && tenants.some((t) => !t.room) && (
            <section className={`${card} mt-6 p-5`}>
              <h2 className="m-0 text-sm font-bold text-site-text">Tenants without a room</h2>
              <p className="m-0 mt-1 text-xs text-site-muted">These tenants aren't in any property yet. Open one to move them into a room.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {tenants
                  .filter((t) => !t.room)
                  .map((t) => (
                    <Link key={t.id} to={`/dashboard/staff/tenants/${t.id}`} className={`rounded-full border border-[#D9CFBD] px-3 py-1.5 text-sm font-semibold hover:border-brand-300 ${ring}`}>
                      {t.name}
                    </Link>
                  ))}
              </div>
            </section>
          )}
        </>
      )}
    </DashboardShell>
  );
}
