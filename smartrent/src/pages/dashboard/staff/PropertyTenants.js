import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  FaChevronRight,
  FaPlus,
  FaTrash,
  FaSearch,
  FaFileExport,
  FaEllipsisV,
  FaBuilding,
  FaUsers,
  FaDoorOpen,
  FaWhatsapp,
} from "react-icons/fa";
import DashboardShell from "../../../components/dashboard/DashboardShell";
import { Badge, EmptyState, Avatar, ConfirmMenu, formatDate, formatNaira, formatNairaCompact } from "../../../components/dashboard/UiKit";
import AuthImage from "../../../components/AuthImage";
import Modal from "../../../components/Modal";
import ConfirmDialog from "../../../components/ConfirmDialog";
import FormField from "../../../components/FormField";
import IdentityFields, { EMPTY_IDENTITY, identityPayload } from "../../../components/tenants/IdentityFields";
import { STAFF_NAV } from "../../../config/navigation";
import { propertiesApi } from "../../../api/properties";
import { tenantsApi } from "../../../api/tenants";
import { printHtml, buildRentCollectionHtml, buildTenantStatementHtml, logPrint } from "../../../utils/printReports";
import { paymentsApi } from "../../../api/payments";
import { whatsappUrl, loginLinkMessage } from "../../../utils/whatsapp";
import LoginLinksList from "../../../components/dashboard/LoginLinksList";
import useAutoRefresh from "../../../hooks/useAutoRefresh";
import PageHero, { heroButton } from "../../../components/dashboard/PageHero";
import { unitName } from "../../../utils/unitName";

const PAYMENT_TONE = { PAID: "green", PARTIAL: "amber", OWING: "red", NO_PAYMENTS: "ink" };
const PAYMENT_LABEL = { PAID: "Paid", PARTIAL: "Partial", OWING: "Outstanding", NO_PAYMENTS: "No Payments" };
const FREQUENCY_SHORT = { MONTHLY: "mo", QUARTERLY: "qtr", YEARLY: "yr" };

function leaseState(tenant) {
  if (!tenant.dateExpiration) return "NONE";
  const days = Math.ceil((new Date(tenant.dateExpiration).getTime() - Date.now()) / 86400000);
  if (days < 0) return "EXPIRED";
  if (days <= 60) return "EXPIRING";
  return "ACTIVE";
}

function PropertyThumb({ property }) {
  const icon = (
    <div className="flex h-full w-full items-center justify-center bg-brand-50 text-brand-300">
      <FaBuilding size={20} />
    </div>
  );
  if (!property.hasPhoto) return icon;
  return <AuthImage src={propertiesApi.photoUrl(property.id)} alt={property.name} className="h-full w-full object-cover" fallback={icon} />;
}

function RegisterTenantForm({ property, rooms, onSubmit, onCancel, submitting, error }) {
  const isCommercial = property.propertyType === "COMMERCIAL";
  const occupantWord = isCommercial ? "Shop Owner" : "Tenant";
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    roomId: "",
    dateCommencement: "",
    dateExpiration: "",
    dateRenewal: "",
    businessName: "",
    cacNumber: "",
    nextOfKinName: "",
    nextOfKinPhone: "",
    ...EMPTY_IDENTITY,
  });
  const [inviteLink, setInviteLink] = useState("");
  const [registeredWithoutContact, setRegisteredWithoutContact] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    const payload = {
      name: form.name,
      email: form.email.trim() || undefined,
      phone: form.phone || undefined,
      roomId: form.roomId || undefined,
      dateCommencement: form.dateCommencement || undefined,
      dateExpiration: form.dateExpiration || undefined,
      dateRenewal: form.dateRenewal || undefined,
      ...(isCommercial
        ? { businessName: form.businessName || undefined, cacNumber: form.cacNumber || undefined }
        : { nextOfKinName: form.nextOfKinName || undefined, nextOfKinPhone: form.nextOfKinPhone || undefined }),
      ...identityPayload(form),
    };
    const result = await onSubmit(payload);
    if (result?.inviteToken) {
      setInviteLink(`${window.location.origin}/accept-invite?token=${result.inviteToken}&role=tenant`);
    } else if (result) {
      setRegisteredWithoutContact(true);
    }
  }

  if (registeredWithoutContact) {
    return (
      <div>
        <p className="text-sm text-ink-600">
          {occupantWord} registered without a phone number or email. You can record their payments and documents as normal.
          They won't be able to log in until you add their phone number from their profile (Edit), which gives you an
          activation link to share.
        </p>
        <button onClick={onCancel} className="mt-4 w-full rounded-xl bg-brand-500 py-2.5 text-sm font-bold text-white hover:bg-brand-600">
          Done
        </button>
      </div>
    );
  }

  if (inviteLink) {
    return (
      <div>
        <p className="text-sm text-ink-600">
          {occupantWord} registered. Send them this activation link to set their password — they'll then log in with their{" "}
          {form.phone ? "phone number" : "email"}:
        </p>
        <div className="mt-3 break-all rounded-lg bg-ink-50 px-3.5 py-2.5 text-xs font-mono text-ink-700">{inviteLink}</div>
        {form.phone && (
          <a
            href={whatsappUrl(form.phone, loginLinkMessage(form.name, inviteLink))}
            target="_blank"
            rel="noreferrer"
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-[#25D366] py-2.5 text-sm font-bold text-white hover:opacity-90"
          >
            <FaWhatsapp size={16} /> Send via WhatsApp
          </a>
        )}
        <button
          onClick={() => navigator.clipboard?.writeText(inviteLink)}
          className="mt-2.5 w-full rounded-xl border border-ink-200 py-2.5 text-sm font-bold text-ink-600 hover:bg-ink-50"
        >
          Copy Link
        </button>
        <button onClick={onCancel} className="mt-2.5 w-full rounded-xl bg-brand-500 py-2.5 text-sm font-bold text-white hover:bg-brand-600">
          Done
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit}>
      <p className="mb-4 text-xs font-semibold uppercase tracking-wide text-brand-600">Registering into {property.name}</p>
      <FormField label={`${occupantWord}'s Name`} name="name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} required />
      <FormField
        label="Phone Number (used to log in)"
        name="phone"
        type="tel"
        placeholder="e.g. 08031234567"
        value={form.phone}
        onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
      />
      <FormField label="Email Address (optional)" name="email" type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />

      {isCommercial && (
        <>
          <FormField label="Business Name" name="businessName" value={form.businessName} onChange={(e) => setForm((f) => ({ ...f, businessName: e.target.value }))} />
          <FormField label="CAC Registration Number (optional)" name="cacNumber" value={form.cacNumber} onChange={(e) => setForm((f) => ({ ...f, cacNumber: e.target.value }))} />
        </>
      )}

      <div className="mb-4">
        <label className="mb-1.5 block text-sm font-semibold text-ink-700">{isCommercial ? "Unit / Shop" : "Room / Apartment"}</label>
        <select
          value={form.roomId}
          onChange={(e) => setForm((f) => ({ ...f, roomId: e.target.value }))}
          className="w-full rounded-xl border border-ink-200 bg-ink-50 px-3.5 py-3 text-sm text-ink-900 outline-none focus:border-brand-500 focus:bg-white focus:ring-2 focus:ring-brand-100"
        >
          <option value="">No vacant {isCommercial ? "units" : "rooms"} available</option>
          {rooms.map((r) => (
            <option key={r.id} value={r.id}>
              {isCommercial ? "Unit" : "Room"} {r.roomNumber} — {formatNaira(r.rentAmount)}/{FREQUENCY_SHORT[r.rentFrequency || "YEARLY"]}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 gap-x-3 sm:grid-cols-3">
        <FormField label="Date Commenced" name="dateCommencement" type="date" value={form.dateCommencement} onChange={(e) => setForm((f) => ({ ...f, dateCommencement: e.target.value }))} />
        <FormField label="Date of Expiration" name="dateExpiration" type="date" value={form.dateExpiration} onChange={(e) => setForm((f) => ({ ...f, dateExpiration: e.target.value }))} />
        <FormField label="Renewal Date" name="dateRenewal" type="date" value={form.dateRenewal} onChange={(e) => setForm((f) => ({ ...f, dateRenewal: e.target.value }))} />
      </div>

      {!isCommercial && (
        <div className="grid grid-cols-1 gap-x-3 sm:grid-cols-2">
          <FormField label="Next of Kin Name (optional)" name="nextOfKinName" value={form.nextOfKinName} onChange={(e) => setForm((f) => ({ ...f, nextOfKinName: e.target.value }))} />
          <FormField label="Next of Kin Phone (optional)" name="nextOfKinPhone" value={form.nextOfKinPhone} onChange={(e) => setForm((f) => ({ ...f, nextOfKinPhone: e.target.value }))} />
        </div>
      )}

      <IdentityFields form={form} setForm={setForm} />

      {error && <p className="mb-4 text-sm font-medium text-red-500">{error}</p>}
      <div className="flex gap-3">
        <button type="button" onClick={onCancel} className="flex-1 rounded-xl border border-ink-200 py-2.5 text-sm font-bold text-ink-600 transition hover:bg-ink-50">
          Cancel
        </button>
        <button type="submit" disabled={submitting} className="flex-1 rounded-xl bg-brand-500 py-2.5 text-sm font-bold text-white transition hover:bg-brand-600 disabled:opacity-60">
          {submitting ? "Registering…" : `Register ${occupantWord}`}
        </button>
      </div>
    </form>
  );
}

const PAGE_SIZE = 8;

export default function PropertyTenants() {
  const { propertyId } = useParams();
  const [property, setProperty] = useState(null);
  const [tenants, setTenants] = useState(null);
  const [vacantRooms, setVacantRooms] = useState([]);
  const [error, setError] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [menuOpenId, setMenuOpenId] = useState(null);
  const [confirmPrint, setConfirmPrint] = useState(false);
  const [statementTarget, setStatementTarget] = useState(null);
  const [preparing, setPreparing] = useState("");
  const [showLoginLinks, setShowLoginLinks] = useState(false);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [leaseFilter, setLeaseFilter] = useState("ALL");
  const [paymentFilter, setPaymentFilter] = useState("ALL");
  const [sortBy, setSortBy] = useState("NEWEST");
  const [page, setPage] = useState(1);

  function load() {
    propertiesApi
      .get(propertyId)
      .then((res) => {
        setProperty(res.data);
        setVacantRooms(res.data.rooms.filter((r) => r.status === "VACANT"));
      })
      .catch((err) => setError(err.message));
    tenantsApi
      .list({ propertyId, limit: 500 })
      .then((res) => setTenants(res.data))
      .catch((err) => setError(err.message));
  }

  useEffect(load, [propertyId]);
  useAutoRefresh(load);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter, leaseFilter, paymentFilter, sortBy]);

  const monthlyIncome = property?.stats?.collectedThisMonth || 0;
  const isCommercial = property?.propertyType === "COMMERCIAL";
  const occupantWord = isCommercial ? "Shop Owner" : "Tenant";
  const occupantWordPlural = isCommercial ? "Shop Owners" : "Tenants";
  const roomWordPlural = isCommercial ? "Units" : "Rooms";

  const filteredSorted = useMemo(() => {
    if (!tenants) return [];
    const q = search.trim().toLowerCase();
    let list = tenants.filter((t) => {
      if (q && !t.name.toLowerCase().includes(q) && !(t.email || "").toLowerCase().includes(q) && !(t.room?.roomNumber || "").toLowerCase().includes(q)) return false;
      if (statusFilter === "ACTIVE" && !t.inviteAcceptedAt) return false;
      if (statusFilter === "PENDING" && t.inviteAcceptedAt) return false;
      if (leaseFilter !== "ALL" && leaseState(t) !== leaseFilter) return false;
      if (paymentFilter !== "ALL" && (t.lastPaymentStatus || "NO_PAYMENTS") !== paymentFilter) return false;
      return true;
    });

    list = [...list].sort((a, b) => {
      if (sortBy === "NAME") return a.name.localeCompare(b.name);
      if (sortBy === "OUTSTANDING") return (b.outstanding || 0) - (a.outstanding || 0);
      if (sortBy === "NEXT_DUE") return new Date(a.nextDueDate || "9999-12-31") - new Date(b.nextDueDate || "9999-12-31");
      return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
    });

    return list;
  }, [tenants, search, statusFilter, leaseFilter, paymentFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredSorted.length / PAGE_SIZE));
  const pageItems = filteredSorted.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  async function handleRegister(payload) {
    setSubmitting(true);
    setFormError("");
    try {
      const res = await tenantsApi.register(payload);
      load();
      return res.data;
    } catch (err) {
      setFormError(err.message);
      return null;
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete() {
    try {
      await tenantsApi.remove(deleteTarget.id);
      setDeleteTarget(null);
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  // Property Rent Collection Report: this year's payments per tenant (from
  // the monthly ledger) plus each tenant's current balance.
  async function handlePrintConfirmed() {
    setConfirmPrint(false);
    setPreparing("Preparing the rent collection report…");
    try {
      const now = new Date();
      const months = Array.from({ length: now.getMonth() + 1 }, (_, i) => `${now.getFullYear()}-${String(i + 1).padStart(2, "0")}`);
      const ledgers = await Promise.all(months.map((m) => paymentsApi.ledger(m)));
      const paidByTenant = new Map();
      for (const { data } of ledgers) {
        for (const p of data.payments) {
          if (p.status === "OWING") continue;
          paidByTenant.set(p.tenantId, (paidByTenant.get(p.tenantId) || 0) + Number(p.amount));
        }
      }
      const roomsById = new Map((property.rooms || []).map((r) => [r.id, r]));
      const rows = filteredSorted.map((t) => {
        const room = roomsById.get(t.room?.id);
        const status = t.isOverdue ? "OVERDUE" : t.lastPaymentStatus || "NONE";
        return {
          name: t.name,
          room: t.room?.roomNumber || "—",
          rent: room?.rentAmount || 0,
          rentFrequency: room?.rentFrequency || "YEARLY",
          paid: paidByTenant.get(t.id) || 0,
          balance: t.outstanding || 0,
          status,
        };
      });
      printHtml(
        buildRentCollectionHtml({ property, rows, periodStart: new Date(now.getFullYear(), 0, 1), periodEnd: now, isCommercial })
      );
      logPrint("RENT_COLLECTION_REPORT", `${property.name} (${rows.length} ${rows.length === 1 ? "tenant" : "tenants"})`);
    } catch (err) {
      setError(`Couldn't prepare the report: ${err.message}`);
    } finally {
      setPreparing("");
    }
  }

  // Tenant Account Statement for one tenant (clicked by their S/N).
  async function handleStatementConfirmed() {
    const target = statementTarget;
    setStatementTarget(null);
    setPreparing(`Preparing ${target.name}'s statement…`);
    try {
      const { data } = await tenantsApi.get(target.id);
      printHtml(buildTenantStatementHtml(data));
      logPrint("TENANT_STATEMENT", data.name);
    } catch (err) {
      setError(`Couldn't prepare the statement: ${err.message}`);
    } finally {
      setPreparing("");
    }
  }

  return (
    <DashboardShell navItems={STAFF_NAV} hideHeading title={property ? `${occupantWordPlural} — ${property.name}` : "Tenants"} subtitle={`${occupantWordPlural} for this property only`}>
      <nav className="mb-3 flex flex-wrap items-center gap-1.5 text-xs font-semibold text-ink-400">
        <Link to="/dashboard/staff" className="hover:text-brand-600">Dashboard</Link>
        <FaChevronRight size={9} />
        <Link to="/dashboard/staff/properties" className="hover:text-brand-600">Properties</Link>
        <FaChevronRight size={9} />
        <Link to={`/dashboard/staff/properties/${propertyId}`} className="hover:text-brand-600">{property?.name || "…"}</Link>
        <FaChevronRight size={9} />
        <span className="text-ink-700">{occupantWordPlural}</span>
      </nav>

      {error && <div className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-600">{error}</div>}
      {preparing && (
        <div role="status" className="mb-4 rounded-xl bg-[#F6E7BC] px-4 py-3 text-sm font-medium text-[#5A4100]">
          {preparing}
        </div>
      )}

      {property && (
        <>
          <PageHero
            image={<PropertyThumb property={property} />}
            eyebrow={`${occupantWordPlural} in this property`}
            title={property.name}
            subtitle={property.address}
            stats={[
              { label: `${roomWordPlural} let`, value: `${property.stats.occupiedRooms} / ${property.stats.totalRooms}` },
              { label: "Collected this month", value: formatNairaCompact(monthlyIncome) },
              { label: "Still owing", value: formatNairaCompact(property.stats.totalOwing) },
            ]}
            action={
              <button onClick={() => setShowModal(true)} className={`${heroButton} w-full sm:w-auto`}>
                <FaPlus size={12} aria-hidden="true" /> Add {occupantWord.toLowerCase()}
              </button>
            }
          />
          <div className="mb-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
            <button
              onClick={() => setShowLoginLinks(true)}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#1F8F4E] px-4 text-sm font-bold text-white transition hover:bg-[#1A7A43]"
            >
              <FaWhatsapp size={15} aria-hidden="true" /> Login links
            </button>
            <button
              onClick={() => setConfirmPrint(true)}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#E6D8BF] bg-white px-4 text-sm font-bold text-brand-700 transition hover:bg-[#FBF3E2]"
            >
              <FaFileExport size={13} aria-hidden="true" /> Rent report
            </button>
            <span className="col-span-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-ink-500 sm:ml-auto">
              <span className="flex items-center gap-1"><FaDoorOpen size={11} aria-hidden="true" /> {property.stats.vacantRooms} vacant</span>
              <span className="flex items-center gap-1"><FaUsers size={11} aria-hidden="true" /> {property.stats.tenantCount} {occupantWordPlural.toLowerCase()}</span>
              <span className="flex items-center gap-1"><FaBuilding size={11} aria-hidden="true" /> {property.stats.occupiedRooms} occupied</span>
            </span>
          </div>
        </>
      )}

      <div className="mb-5 rounded-[18px] border border-[#EFE6D6] bg-white p-3">
        <div className="grid grid-cols-2 gap-2 lg:flex lg:flex-wrap lg:items-center">
          <div className="relative col-span-2 lg:min-w-[220px] lg:flex-1">
            <FaSearch size={13} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${occupantWordPlural.toLowerCase()}…`}
              data-no-dirty
              className="w-full rounded-xl border border-ink-200 bg-site-cream py-2.5 pl-10 pr-3.5 text-sm text-ink-900 outline-none focus:border-brand-500 focus:bg-white focus:ring-2 focus:ring-brand-100"
            />
          </div>
          <select value={paymentFilter} onChange={(e) => setPaymentFilter(e.target.value)} className="min-h-[44px] w-full min-w-0 rounded-xl border border-ink-200 bg-white px-3 text-sm font-semibold text-ink-700 outline-none focus:border-brand-500 lg:w-auto">
            <option value="ALL">All Payment Status</option>
            <option value="PAID">Paid</option>
            <option value="PARTIAL">Partial</option>
            <option value="OWING">Outstanding</option>
            <option value="NO_PAYMENTS">No Payments</option>
          </select>
          <select value={leaseFilter} onChange={(e) => setLeaseFilter(e.target.value)} className="min-h-[44px] w-full min-w-0 rounded-xl border border-ink-200 bg-white px-3 text-sm font-semibold text-ink-700 outline-none focus:border-brand-500 lg:w-auto">
            <option value="ALL">All Lease Status</option>
            <option value="ACTIVE">Active</option>
            <option value="EXPIRING">Lease Ending Soon</option>
            <option value="EXPIRED">Expired</option>
          </select>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="min-h-[44px] w-full min-w-0 rounded-xl border border-ink-200 bg-white px-3 text-sm font-semibold text-ink-700 outline-none focus:border-brand-500 lg:w-auto">
            <option value="ALL">All Status</option>
            <option value="ACTIVE">Activated</option>
            <option value="PENDING">Invite Pending</option>
          </select>
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} className="min-h-[44px] w-full min-w-0 rounded-xl border border-ink-200 bg-white px-3 text-sm font-semibold text-ink-700 outline-none focus:border-brand-500 lg:w-auto">
            <option value="NEWEST">Sort: Newest</option>
            <option value="NAME">Sort: Name</option>
            <option value="OUTSTANDING">Sort: Outstanding</option>
            <option value="NEXT_DUE">Sort: Next Due</option>
          </select>
        </div>
      </div>

      {tenants && filteredSorted.length === 0 && (
        <EmptyState icon={FaUsers} title={`No ${occupantWordPlural.toLowerCase()} match`} body={`Try a different search or filter, or register a new ${occupantWord.toLowerCase()} into this property.`} />
      )}

      {pageItems.length > 0 && (
        <div className="overflow-hidden rounded-[18px] border border-[#EFE6D6] bg-white lg:shadow-card">
          {/* Phones and tablets: one card per person, unit first. */}
          <ul className="m-0 list-none divide-y divide-[#F3ECDF] p-0 lg:hidden">
            {pageItems.map((t, i) => {
              const status = t.lastPaymentStatus || "NO_PAYMENTS";
              const lease = leaseState(t);
              const sn = (page - 1) * PAGE_SIZE + i + 1;
              return (
                <li key={t.id} className="anim-fade p-4" style={{ "--d": `${Math.min(i, 10) * 40}ms` }}>
                  <div className="flex items-start gap-3">
                    <Avatar entity={t} photoSrc={tenantsApi.photoUrl(t.id)} size="h-11 w-11 text-xs" />
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-bold uppercase tracking-wide text-ink-400">{t.room?.roomNumber ? unitName(t.room.roomNumber, isCommercial) : "No room"}</div>
                      <Link to={`/dashboard/staff/tenants/${t.id}`} className="block break-words font-display text-[17px] font-bold leading-tight text-ink-900 hover:text-brand-700">
                        {t.name}
                      </Link>
                      {t.phone && <a href={`tel:${t.phone}`} className="text-xs font-semibold text-ink-500">{t.phone}</a>}
                    </div>
                    <Badge tone={t.isOverdue ? "red" : PAYMENT_TONE[status]}>{t.isOverdue ? "Overdue" : PAYMENT_LABEL[status]}</Badge>
                  </div>
                  <dl className="m-0 mt-3 grid grid-cols-3 gap-2 text-sm">
                    <div className="rounded-xl bg-site-cream px-2.5 py-2">
                      <dt className="text-[10px] font-bold uppercase tracking-wide text-ink-400">Owing</dt>
                      <dd className={`m-0 font-bold ${t.outstanding > 0 ? "text-[#8A1C1C]" : "text-[#1F6B3A]"}`}>{formatNairaCompact(t.outstanding || 0)}</dd>
                    </div>
                    <div className="rounded-xl bg-site-cream px-2.5 py-2">
                      <dt className="text-[10px] font-bold uppercase tracking-wide text-ink-400">Next due</dt>
                      <dd className="m-0 font-semibold text-ink-900">{t.nextDueDate ? new Date(t.nextDueDate).toLocaleDateString("en-NG", { day: "numeric", month: "short" }) : "—"}</dd>
                    </div>
                    <div className="rounded-xl bg-site-cream px-2.5 py-2">
                      <dt className="text-[10px] font-bold uppercase tracking-wide text-ink-400">Lease ends</dt>
                      <dd className={`m-0 font-semibold ${lease === "EXPIRED" ? "text-[#8A1C1C]" : lease === "EXPIRING" ? "text-[#8A5A00]" : "text-ink-900"}`}>
                        {t.dateExpiration ? new Date(t.dateExpiration).toLocaleDateString("en-NG", { month: "short", year: "numeric" }) : "—"}
                      </dd>
                    </div>
                  </dl>
                  <div className="mt-3 grid grid-cols-[1fr_auto_auto] gap-2">
                    <Link
                      to={`/dashboard/staff/tenants/${t.id}`}
                      className="cta-shine inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-brand-700 px-3 text-sm font-bold text-white hover:bg-brand-800"
                    >
                      Open profile <FaChevronRight size={10} aria-hidden="true" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => setStatementTarget(t)}
                      aria-label={`${sn}: print ${t.name}'s account statement`}
                      className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#E6D8BF] px-3 text-xs font-bold text-brand-700 hover:bg-[#FBF3E2]"
                    >
                      Statement
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(t)}
                      aria-label={`Delete ${t.name}`}
                      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#F3C7C7] text-[#8A1C1C] hover:bg-[#FBE6E6]"
                    >
                      <FaTrash size={12} aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="hidden overflow-x-auto lg:block">
          <table className="w-full min-w-[880px] text-left text-sm">
            <thead className="border-b border-ink-100 bg-ink-50 text-xs font-bold uppercase tracking-wide text-ink-500">
              <tr>
                <th className="px-4 py-3" title="Click a number to print that tenant's account statement">S/N</th>
                <th className="px-4 py-3">{occupantWord}</th>
                <th className="px-4 py-3">{isCommercial ? "Unit Number" : "Room Number"}</th>
                <th className="px-4 py-3">Phone Number</th>
                <th className="px-4 py-3">Payment Status</th>
                <th className="px-4 py-3">Outstanding</th>
                <th className="px-4 py-3">Next Payment Due</th>
                <th className="px-4 py-3">Lease Ends</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {pageItems.map((t, i) => {
                const status = t.lastPaymentStatus || "NO_PAYMENTS";
                const lease = leaseState(t);
                const sn = (page - 1) * PAGE_SIZE + i + 1;
                return (
                  <tr key={t.id} className="hover:bg-ink-50/60">
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => setStatementTarget(t)}
                        title={`Print ${t.name}'s account statement`}
                        aria-label={`${sn}: print ${t.name}'s account statement`}
                        className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-site-border bg-white font-bold text-brand-700 hover:bg-[#F6E7BC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500"
                      >
                        {sn}
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <Avatar entity={t} photoSrc={tenantsApi.photoUrl(t.id)} size="h-9 w-9 text-xs" />
                        <div>
                          <Link to={`/dashboard/staff/tenants/${t.id}`} className="font-semibold text-ink-800 hover:text-brand-600">{t.name}</Link>
                          <div className="text-xs text-ink-400">{t.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-ink-700">{t.room?.roomNumber || "—"}</td>
                    <td className="px-4 py-3 text-ink-700">{t.phone || "—"}</td>
                    <td className="px-4 py-3">
                      <Badge tone={PAYMENT_TONE[status]}>{PAYMENT_LABEL[status]}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`font-semibold ${t.outstanding > 0 ? "text-red-600" : "text-green-600"}`}>{formatNaira(t.outstanding)}</span>
                      {t.isOverdue && <div className="text-xs text-red-500">(Overdue)</div>}
                    </td>
                    <td className="px-4 py-3 text-ink-700">{t.nextDueDate ? formatDate(t.nextDueDate) : "—"}</td>
                    <td className="px-4 py-3">
                      <span className={lease === "EXPIRED" ? "text-red-600 font-semibold" : lease === "EXPIRING" ? "text-amber-600 font-semibold" : "text-ink-700"}>
                        {t.dateExpiration ? formatDate(t.dateExpiration) : "—"}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-2">
                        <Link to={`/dashboard/staff/tenants/${t.id}`} className="rounded-lg border border-ink-200 px-3 py-1.5 text-xs font-bold text-ink-600 hover:border-brand-300 hover:text-brand-600">
                          View Profile
                        </Link>
                        <div className="relative">
                          <button onClick={() => setMenuOpenId(menuOpenId === t.id ? null : t.id)} className="rounded-lg p-1.5 text-ink-400 hover:bg-ink-100 hover:text-ink-700">
                            <FaEllipsisV size={13} />
                          </button>
                          {menuOpenId === t.id && (
                            <ConfirmMenu onClose={() => setMenuOpenId(null)}>
                              <button
                                onClick={() => {
                                  setMenuOpenId(null);
                                  setDeleteTarget(t);
                                }}
                                className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm font-semibold text-red-600 hover:bg-red-50"
                              >
                                <FaTrash size={12} /> Delete Tenant
                              </button>
                            </ConfirmMenu>
                          )}
                        </div>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>

          <div className="flex flex-col items-center justify-between gap-3 border-t border-ink-100 px-4 py-3.5 sm:flex-row">
            <p className="text-xs text-ink-400">
              Showing {(page - 1) * PAGE_SIZE + 1} to {Math.min(page * PAGE_SIZE, filteredSorted.length)} of {filteredSorted.length} {occupantWordPlural.toLowerCase()}
            </p>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                className="min-h-[40px] rounded-lg border border-ink-200 px-3 text-xs font-bold text-ink-600 hover:bg-ink-50 disabled:opacity-40"
              >
                Prev
              </button>
              <span className="px-2 text-xs font-bold text-ink-600">{page} / {totalPages}</span>
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                className="min-h-[40px] rounded-lg border border-ink-200 px-3 text-xs font-bold text-ink-600 hover:bg-ink-50 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}

      <Modal open={showModal} title="Register New Tenant" onClose={() => setShowModal(false)} maxWidth="max-w-xl">
        {property && (
          <RegisterTenantForm
            property={property}
            rooms={vacantRooms}
            onSubmit={handleRegister}
            onCancel={() => setShowModal(false)}
            submitting={submitting}
            error={formError}
          />
        )}
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete this tenant?"
        body={`This permanently removes "${deleteTarget?.name}" — use this to correct a registration mistake. Tenants with payment or document history can't be deleted; offboard them instead.`}
        confirmLabel="Delete"
        danger
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
      <Modal open={showLoginLinks} title={`Send Login Links — ${property?.name || ""}`} onClose={() => setShowLoginLinks(false)}>
        {showLoginLinks && <LoginLinksList propertyId={propertyId} roomWord={isCommercial ? "Unit" : "Room"} />}
      </Modal>
      <ConfirmDialog
        open={confirmPrint}
        title="Print rent collection report?"
        body={`This prints the rent collection report for ${property?.name || "this property"}: ${filteredSorted.length} ${filteredSorted.length === 1 ? occupantWord.toLowerCase() : occupantWordPlural.toLowerCase()} (your current search and filters), with payments from 1 January to today and each balance now. In the print window you can also choose "Save as PDF".`}
        confirmLabel="Yes, Print"
        onConfirm={handlePrintConfirmed}
        onCancel={() => setConfirmPrint(false)}
      />
      <ConfirmDialog
        open={!!statementTarget}
        title="Print account statement?"
        body={`This prints ${statementTarget?.name || "this tenant"}'s account statement: their details, every payment recorded and the balance today. In the print window you can also choose "Save as PDF".`}
        confirmLabel="Yes, Print"
        onConfirm={handleStatementConfirmed}
        onCancel={() => setStatementTarget(null)}
      />
    </DashboardShell>
  );
}
