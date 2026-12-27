import { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  FaArrowLeft,
  FaEdit,
  FaPlus,
  FaTrash,
  FaFileDownload,
  FaFileContract,
  FaSignOutAlt,
  FaCamera,
  FaMoneyBillWave,
  FaReceipt,
  FaFileInvoiceDollar,
  FaPrint,
  FaBell,
  FaHome,
  FaCalendarAlt,
  FaCheckCircle,
  FaKey,
  FaWhatsapp,
  FaFolderOpen,
  FaBuilding,
  FaMapMarkerAlt,
  FaPhoneAlt,
  FaEnvelope,
  FaHistory,
} from "react-icons/fa";
import { whatsappUrl, loginLinkMessage } from "../../../utils/whatsapp";
import DashboardShell from "../../../components/dashboard/DashboardShell";
import { Card, Badge, Avatar, formatDate, formatNaira, formatNairaCompact } from "../../../components/dashboard/UiKit";
import Modal from "../../../components/Modal";
import ConfirmDialog from "../../../components/ConfirmDialog";
import ConfirmPaymentSheet from "../../../components/payments/ConfirmPaymentSheet";
import { showPaymentSuccess } from "../../../utils/paymentSuccess";
import FormField from "../../../components/FormField";
import IdentityFields, { identityFromTenant, identityPayload } from "../../../components/tenants/IdentityFields";
import { STAFF_NAV } from "../../../config/navigation";
import { tenantsApi } from "../../../api/tenants";
import { propertiesApi, roomsApi } from "../../../api/properties";
import { paymentsApi, newClientRef } from "../../../api/payments";
import { documentsApi } from "../../../api/documents";
import { complaintsApi } from "../../../api/complaints";
import { noticesApi } from "../../../api/notices";
import { secretariesApi } from "../../../api/secretaries";
import { useAuth } from "../../../context/AuthContext";
import { useDocumentPreview } from "../../../components/documents/DocumentPreview";
import { unitName } from "../../../utils/unitName";
import useAutoRefresh from "../../../hooks/useAutoRefresh";

const DOC_TYPES = [
  { value: "REFEREE_FORM", label: "Referee Form" },
  { value: "GOVERNMENT_ID", label: "Government-Issued ID" },
  { value: "PERSONAL_INFO_SHEET", label: "Personal Information Sheet" },
  { value: "UTILITY_BILL", label: "Utility Bill" },
  { value: "INSPECTION_REPORT", label: "Inspection Report" },
  { value: "OTHER", label: "Other" },
];

const TABS = ["Overview", "Personal Info", "Payments", "Financial Reports", "Complaints", "Documents", "Lease Info"];

const PRIORITY_TONE = { LOW: "ink", MEDIUM: "amber", HIGH: "red" };
const FREQUENCY_SHORT = { MONTHLY: "mo", QUARTERLY: "qtr", YEARLY: "yr" };
const FREQUENCY_LABEL = { MONTHLY: "month", QUARTERLY: "quarter", YEARLY: "year" };

function leaseStatus(tenant) {
  if (!tenant.dateExpiration) return { label: "No Lease End Set", tone: "ink" };
  const days = Math.ceil((new Date(tenant.dateExpiration).getTime() - Date.now()) / 86400000);
  if (days < 0) return { label: "Expired", tone: "red" };
  if (days <= 60) return { label: "Expiring Soon", tone: "amber" };
  return { label: "Active", tone: "green" };
}

function TenantEditForm({ tenant, onSubmit, onCancel, submitting, error }) {
  const [form, setForm] = useState({
    name: tenant.name,
    email: tenant.email || "",
    phone: tenant.phone || "",
    dateCommencement: tenant.dateCommencement?.slice(0, 10) || "",
    dateExpiration: tenant.dateExpiration?.slice(0, 10) || "",
    dateRenewal: tenant.dateRenewal?.slice(0, 10) || "",
    securityDeposit: tenant.securityDeposit || "",
    propertyId: tenant.room?.propertyId || "",
    roomId: tenant.roomId || "",
    accountStartDate: tenant.accountStartDate?.slice(0, 10) || "",
    openingBalance: tenant.openingBalance ? String(Number(tenant.openingBalance)) : "",
    openingBalanceNote: tenant.openingBalanceNote || "",
    businessName: tenant.businessName || "",
    cacNumber: tenant.cacNumber || "",
    nextOfKinName: tenant.nextOfKinName || "",
    nextOfKinPhone: tenant.nextOfKinPhone || "",
    ...identityFromTenant(tenant),
  });
  const [properties, setProperties] = useState([]);
  const [rooms, setRooms] = useState([]);

  useEffect(() => {
    propertiesApi.list().then((res) => setProperties(res.data)).catch(() => {});
  }, []);

  useEffect(() => {
    if (!form.propertyId) {
      setRooms([]);
      return;
    }
    roomsApi
      .list(form.propertyId)
      .then((res) => {
        const vacant = res.data.filter((r) => r.status === "VACANT");
        if (tenant.roomId && form.propertyId === tenant.room?.propertyId && !vacant.find((r) => r.id === tenant.roomId)) {
          const current = res.data.find((r) => r.id === tenant.roomId);
          if (current) vacant.unshift(current);
        }
        setRooms(vacant);
      })
      .catch(() => {});
  }, [form.propertyId, tenant.roomId, tenant.room?.propertyId]);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({
          ...form,
          roomId: form.roomId || null,
          securityDeposit: form.securityDeposit ? Number(form.securityDeposit) : null,
          accountStartDate: form.accountStartDate || null,
          openingBalance: form.openingBalance ? Number(form.openingBalance) : null,
          openingBalanceNote: form.openingBalanceNote.trim() || null,
          businessName: form.businessName.trim() || null,
          cacNumber: form.cacNumber.trim() || null,
          nextOfKinName: form.nextOfKinName.trim() || null,
          nextOfKinPhone: form.nextOfKinPhone.trim() || null,
          ...identityPayload(form),
        });
      }}
    >
      <FormField label="Tenant's Name" name="name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} required />
      <FormField
        label="Email Address (optional)"
        name="email"
        type="email"
        value={form.email}
        onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
      />
      <FormField label="Phone Number (used to log in)" name="phone" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} />

      <IdentityFields form={form} setForm={setForm} />

      <div className="grid grid-cols-1 gap-x-3 sm:grid-cols-2">
        <FormField label="Next of Kin Name (optional)" name="nextOfKinName" value={form.nextOfKinName} onChange={(e) => setForm((f) => ({ ...f, nextOfKinName: e.target.value }))} />
        <FormField label="Next of Kin Phone (optional)" name="nextOfKinPhone" value={form.nextOfKinPhone} onChange={(e) => setForm((f) => ({ ...f, nextOfKinPhone: e.target.value }))} />
      </div>
      {(tenant.occupantType === "SHOP_OWNER" || tenant.businessName || tenant.cacNumber) && (
        <div className="grid grid-cols-1 gap-x-3 sm:grid-cols-2">
          <FormField label="Business Name (optional)" name="businessName" value={form.businessName} onChange={(e) => setForm((f) => ({ ...f, businessName: e.target.value }))} />
          <FormField label="CAC Number (optional)" name="cacNumber" value={form.cacNumber} onChange={(e) => setForm((f) => ({ ...f, cacNumber: e.target.value }))} />
        </div>
      )}

      <div className="mb-4">
        <label className="mb-1.5 block text-sm font-semibold text-ink-700">Property</label>
        <select
          value={form.propertyId}
          onChange={(e) => setForm((f) => ({ ...f, propertyId: e.target.value, roomId: "" }))}
          className="w-full rounded-xl border border-ink-200 bg-ink-50 px-3.5 py-3 text-sm text-ink-900 outline-none focus:border-brand-500 focus:bg-white focus:ring-2 focus:ring-brand-100"
        >
          <option value="">Unassigned — no property</option>
          {properties.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>

      {form.propertyId && (
        <div className="mb-4">
          <label className="mb-1.5 block text-sm font-semibold text-ink-700">Room / Apartment</label>
          <select
            value={form.roomId}
            onChange={(e) => setForm((f) => ({ ...f, roomId: e.target.value }))}
            className="w-full rounded-xl border border-ink-200 bg-ink-50 px-3.5 py-3 text-sm text-ink-900 outline-none focus:border-brand-500 focus:bg-white focus:ring-2 focus:ring-brand-100"
          >
            <option value="">No room selected</option>
            {rooms.map((r) => (
              <option key={r.id} value={r.id}>
                {unitName(r.roomNumber, r.unitType === "COMMERCIAL")} — {formatNaira(r.rentAmount)}/{FREQUENCY_SHORT[r.rentFrequency || "YEARLY"]}{r.id === tenant.roomId ? " (current)" : ""}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="grid grid-cols-1 gap-x-3 sm:grid-cols-3">
        <FormField label="Date Commenced" name="dateCommencement" type="date" value={form.dateCommencement} onChange={(e) => setForm((f) => ({ ...f, dateCommencement: e.target.value }))} />
        <FormField label="Date of Expiration" name="dateExpiration" type="date" value={form.dateExpiration} onChange={(e) => setForm((f) => ({ ...f, dateExpiration: e.target.value }))} />
        <FormField label="Renewal Date" name="dateRenewal" type="date" value={form.dateRenewal} onChange={(e) => setForm((f) => ({ ...f, dateRenewal: e.target.value }))} />
      </div>
      <FormField
        label="Security Deposit (₦, optional)"
        name="securityDeposit"
        type="number"
        value={form.securityDeposit}
        onChange={(e) => setForm((f) => ({ ...f, securityDeposit: e.target.value }))}
      />
      {/* Account set-up: when rent starts being charged and any old debt. */}
      <fieldset className="mb-4 rounded-xl border border-[#E8DFCF] bg-[#FBF7F0] p-4">
        <legend className="px-1 text-sm font-bold text-ink-800">Rent account</legend>
        <p className="m-0 mb-3 text-xs leading-relaxed text-ink-500">
          Rent is charged from this date, one period at a time, until it is paid. If the tenant has already paid up to a later date that isn't recorded here, set
          that date. Enter any old debt they owed before using RentaFlow as the balance brought forward.
        </p>
        <FormField
          label="Charge rent from"
          name="accountStartDate"
          type="date"
          value={form.accountStartDate}
          onChange={(e) => setForm((f) => ({ ...f, accountStartDate: e.target.value }))}
        />
        <div className="grid grid-cols-1 gap-x-3 sm:grid-cols-2">
          <FormField
            label="Balance brought forward (₦, old debt)"
            name="openingBalance"
            type="number"
            value={form.openingBalance}
            onChange={(e) => setForm((f) => ({ ...f, openingBalance: e.target.value }))}
          />
          <FormField
            label="What is it for? (optional)"
            name="openingBalanceNote"
            value={form.openingBalanceNote}
            onChange={(e) => setForm((f) => ({ ...f, openingBalanceNote: e.target.value }))}
          />
        </div>
      </fieldset>
      {error && <p className="mb-4 text-sm font-medium text-red-500">{error}</p>}
      <div className="flex gap-3">
        <button type="button" onClick={onCancel} className="flex-1 rounded-xl border border-ink-200 py-2.5 text-sm font-bold text-ink-600 hover:bg-ink-50">
          Cancel
        </button>
        <button type="submit" disabled={submitting} className="flex-1 rounded-xl bg-brand-500 py-2.5 text-sm font-bold text-white hover:bg-brand-600 disabled:opacity-60">
          {submitting ? "Saving…" : "Save"}
        </button>
      </div>
    </form>
  );
}

const PAYMENT_METHODS = ["Cash", "Transfer", "POS"];
const PAYMENT_STATUS_LABEL = { PAID: "Paid", PARTIAL: "Part-paid", OWING: "Owing" };

function unitLabel(tenant) {
  if (!tenant.room) return "—";
  const word = tenant.occupantType === "SHOP_OWNER" ? "Unit" : "Room";
  return `${word} ${tenant.room.roomNumber}`;
}

const OLD_TAG = "Old record";
function paymentMethod(p) {
  if (p.source === "PAYSTACK") return "Paystack";
  const m = /^Method:\s*([^·]+)/.exec(p.notes || "");
  if (m) return m[1].trim();
  const plain = (p.notes || "").trim();
  return PAYMENT_METHODS.find((x) => x.toLowerCase() === plain.toLowerCase()) || "Manual";
}
function isOldRecord(p) {
  return (p.notes || "").split("·").some((part) => part.trim() === OLD_TAG);
}
function paymentReason(p) {
  return (p.notes || "")
    .split("·")
    .map((part) => part.trim())
    .filter((part) => part && !/^Method:/.test(part) && part !== OLD_TAG && !PAYMENT_METHODS.some((x) => x.toLowerCase() === part.toLowerCase()))
    .join(" · ");
}
function todayIso() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

function periodLabel(start, end, fallbackDate) {
  if (start && end) return `${formatDate(start)} – ${formatDate(end)}`;
  return fallbackDate ? `Paid ${formatDate(fallbackDate)}` : "—";
}

// "add" mode asks for the payment method and continues to a confirm sheet;
// "edit" mode saves directly, as before.
function PaymentForm({ mode = "add", old = false, initial, onSubmit, onCancel, submitting, error }) {
  const isAdd = mode === "add";
  const [form, setForm] = useState(
    initial || { amount: "", datePaid: "", coverageStart: "", coverageEnd: "", status: "PAID", notes: "", method: "Cash" }
  );

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(form);
      }}
    >
      {old && (
        <div className="mb-4 rounded-xl border border-gold-200 bg-gold-50 px-3.5 py-3 text-xs text-[#6B4E00]">
          <span className="font-bold">Adding an old payment.</span> Use this for rent paid before you started using RentaFlow, or any
          past payment you want on record. Pick the date it was paid and say why you&apos;re adding it.
        </div>
      )}
      <FormField label="Amount (₦)" name="amount" type="number" value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))} required />
      <FormField
        label={old ? "Date it was paid" : "Date Paid"}
        name="datePaid"
        type="date"
        value={form.datePaid}
        max={old ? todayIso() : undefined}
        onChange={(e) => setForm((f) => ({ ...f, datePaid: e.target.value }))}
        required
      />
      <div className="grid grid-cols-1 gap-x-3 sm:grid-cols-2">
        <FormField label="Coverage Start" name="coverageStart" type="date" value={form.coverageStart} onChange={(e) => setForm((f) => ({ ...f, coverageStart: e.target.value }))} />
        <FormField label="Coverage End" name="coverageEnd" type="date" value={form.coverageEnd} onChange={(e) => setForm((f) => ({ ...f, coverageEnd: e.target.value }))} />
      </div>
      <div className="mb-4">
        <label className="mb-1.5 block text-sm font-semibold text-ink-700">Status</label>
        <div className="grid grid-cols-3 gap-2">
          {["PAID", "PARTIAL", "OWING"].map((s) => (
            <button
              type="button"
              key={s}
              onClick={() => setForm((f) => ({ ...f, status: s }))}
              className={`rounded-xl border py-2 text-xs font-bold transition ${
                form.status === s ? "border-brand-500 bg-brand-50 text-brand-700" : "border-ink-200 text-ink-500 hover:border-brand-300"
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>
      {isAdd && (
        <fieldset className="mb-4">
          <legend className="mb-1.5 block text-sm font-semibold text-ink-700">Method</legend>
          <div className="grid grid-cols-3 gap-2">
            {PAYMENT_METHODS.map((m) => (
              <button
                type="button"
                key={m}
                aria-pressed={form.method === m}
                onClick={() => setForm((f) => ({ ...f, method: m }))}
                className={`min-h-[44px] rounded-xl border text-xs font-bold transition ${
                  form.method === m ? "border-brand-500 bg-brand-50 text-brand-700" : "border-ink-200 text-ink-500 hover:border-brand-300"
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </fieldset>
      )}
      <FormField
        label={old ? "Reason / note" : "Reason / note (optional)"}
        name="notes"
        value={form.notes}
        placeholder={old ? "e.g. Paid before we started using RentaFlow" : "e.g. Paid at the office"}
        onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
        required={old}
      />
      {error && <p className="mb-4 text-sm font-medium text-red-500">{error}</p>}
      <div className="flex gap-3">
        <button type="button" onClick={onCancel} className="flex-1 rounded-xl border border-ink-200 py-2.5 text-sm font-bold text-ink-600 hover:bg-ink-50">
          Cancel
        </button>
        <button type="submit" disabled={submitting} className="flex-1 rounded-xl bg-brand-500 py-2.5 text-sm font-bold text-white hover:bg-brand-600 disabled:opacity-60">
          {isAdd ? "Continue" : submitting ? "Saving…" : "Save Payment"}
        </button>
      </div>
    </form>
  );
}

const smallBtn =
  "inline-flex items-center gap-1.5 rounded-xl border border-ink-200 bg-white px-3.5 py-2 text-xs font-bold text-ink-700 transition hover:border-brand-300 hover:text-brand-600";

function ActionTile({ icon: Icon, label, onClick, disabled, primary, title }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`flex flex-col items-center gap-1.5 rounded-2xl border px-1 py-3 text-center transition motion-safe:hover:-translate-y-0.5 disabled:pointer-events-none disabled:opacity-40 ${
        primary ? "border-brand-700 bg-brand-700 text-white hover:bg-brand-600" : "border-[#EFE6D6] bg-white text-ink-800 hover:border-brand-300"
      }`}
    >
      <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${primary ? "bg-white/15 text-gold-300" : "bg-[#F6E7BC] text-brand-700"}`}>
        <Icon size={15} aria-hidden="true" />
      </span>
      <span className="text-[11px] font-semibold leading-tight sm:text-xs">{label}</span>
    </button>
  );
}

function rentChip(ps) {
  const owed = Number(ps?.outstanding || 0);
  if (ps?.isOverdue) return { tone: "red", label: `Overdue · ${Math.abs(ps.daysUntilDue)}d` };
  if (ps?.daysUntilDue === 0) return { tone: "amber", label: "Due today" };
  if (owed > 0) return { tone: "amber", label: "Balance owing" };
  if (ps?.daysUntilDue !== null && ps?.daysUntilDue !== undefined && ps.daysUntilDue <= 14) return { tone: "amber", label: `Due in ${ps.daysUntilDue}d` };
  return { tone: "green", label: "Up to date" };
}

function LeaseProgress({ start, end }) {
  if (!start || !end) return null;
  const s0 = new Date(start).getTime();
  const e0 = new Date(end).getTime();
  if (!(e0 > s0)) return null;
  const now = Date.now();
  const pct = Math.min(100, Math.max(0, ((now - s0) / (e0 - s0)) * 100));
  const daysLeft = Math.ceil((e0 - now) / 86400000);
  return (
    <div className="mt-4">
      <div className="flex justify-between text-[11px] font-semibold uppercase tracking-wide text-ink-400">
        <span>Lease {formatDate(start)}</span>
        <span>{formatDate(end)}</span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[#F1E8D8]">
        <div className="anim-grow h-full rounded-full bg-gradient-to-r from-gold-500 to-brand-700" style={{ width: `${pct}%` }} />
      </div>
      <div className="mt-1 text-xs text-ink-500">{daysLeft > 0 ? `${daysLeft} day${daysLeft === 1 ? "" : "s"} left on the lease` : "The lease has ended — renew or terminate it."}</div>
    </div>
  );
}

// Property first, then who the tenant is, then where their rent stands.
function TenantHero({ tenant, photoUploading, onPhoto }) {
  const room = tenant.room;
  const ps = tenant.paymentStatus || {};
  const owed = Number(ps.outstanding || 0);
  const chip = rentChip(ps);
  const login = tenant.inviteAcceptedAt
    ? { tone: "green", label: "Using the app" }
    : tenant.phone || tenant.email
    ? { tone: "amber", label: "Invite pending" }
    : { tone: "ink", label: "No login (no phone)" };
  return (
    <div className="anim-rise overflow-hidden rounded-[22px] border border-[#EFE6D6] bg-white shadow-[0_10px_30px_rgba(60,10,10,0.10)]" style={{ "--d": "0ms" }}>
      <div className="relative bg-gradient-to-br from-brand-700 via-[#6E1F1F] to-[#3E0B0B] px-5 pb-12 pt-5 text-white sm:px-7">
        <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-gold-500/15" aria-hidden="true" />
        {room ? (
          <div className="relative flex items-start gap-3">
            <span className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gold-500 text-brand-700">
              <FaBuilding size={18} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="font-display text-[22px] font-bold leading-tight sm:text-[26px]">{room.property.name}</div>
              {room.property.address && (
                <div className="mt-0.5 flex items-start gap-1.5 text-[13px] text-[#EBD9D9]">
                  <FaMapMarkerAlt size={11} className="mt-[3px] shrink-0" aria-hidden="true" />
                  <span className="line-clamp-2">{room.property.address}</span>
                </div>
              )}
              <div className="mt-2 inline-flex flex-wrap rounded-full bg-white/10 px-3 py-1 text-xs font-semibold ring-1 ring-white/20">
                {unitName(room.roomNumber, room.unitType === "COMMERCIAL")} · {formatNaira(room.rentAmount)} per {FREQUENCY_LABEL[room.rentFrequency || "YEARLY"]}
              </div>
            </div>
          </div>
        ) : (
          <div className="relative">
            <div className="font-display text-[22px] font-bold">No room assigned</div>
            <div className="text-[13px] text-[#EBD9D9]">Use “Edit tenant” to put this tenant in a room.</div>
          </div>
        )}
      </div>

      <div className="px-5 pb-5 sm:px-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:gap-4">
            <div className="relative -mt-10 w-fit shrink-0 rounded-full ring-4 ring-white">
              <Avatar entity={tenant} photoSrc={tenantsApi.photoUrl(tenant.id)} size="h-20 w-20 text-2xl" />
              <label
                title="Change photo"
                className="absolute bottom-0 right-0 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-gold-500 text-brand-700 ring-2 ring-white hover:bg-gold-400"
              >
                <FaCamera size={11} />
                <input type="file" accept="image/*" className="hidden" onChange={onPhoto} disabled={photoUploading} />
              </label>
            </div>
            <div className="min-w-0 sm:pb-1">
              <h2 className="font-display text-xl font-bold leading-tight text-ink-900">{tenant.name}</h2>
              <div className="mt-1 flex flex-wrap gap-1.5">
                <Badge tone={login.tone}>{login.label}</Badge>
                {tenant.occupantType === "SHOP_OWNER" && <Badge tone="ink">Shop owner</Badge>}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {tenant.phone && (
              <>
                <a href={`tel:${tenant.phone}`} className={smallBtn}>
                  <FaPhoneAlt size={11} /> Call
                </a>
                <a href={whatsappUrl(tenant.phone, `Hello ${tenant.name}`)} target="_blank" rel="noreferrer" className={`${smallBtn} !border-[#25D366]/40 !text-[#128C4A]`}>
                  <FaWhatsapp size={13} /> WhatsApp
                </a>
              </>
            )}
            {tenant.email && (
              <a href={`mailto:${tenant.email}`} className={smallBtn}>
                <FaEnvelope size={11} /> Email
              </a>
            )}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-ink-500">
          <span>{tenant.phone || "No phone"}</span>
          <span className="break-all">{tenant.email || "No email"}</span>
          <span>Move-in: {formatDate(tenant.dateCommencement)}</span>
          <span>Lease end: {formatDate(tenant.dateExpiration)}</span>
        </div>

        {room && (
          <div className="mt-4 rounded-2xl bg-[#FBF5EA] p-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <div className="text-[13px] text-ink-500">{owed > 0 ? "Balance owed" : "Balance"}</div>
                <div className={`font-display text-[32px] font-bold leading-none ${owed > 0 ? "text-[#8A1C1C]" : "text-[#1F6B3A]"}`}>{formatNaira(owed)}</div>
              </div>
              <Badge tone={chip.tone}>{chip.label}</Badge>
            </div>
            <div className="mt-2 text-[13px] text-ink-500">
              {ps.nextDueDate ? `Next rent due ${formatDate(ps.nextDueDate)}` : "No rent due date yet"}
              {tenant.payments?.[0] ? ` · Last paid ${formatNaira(tenant.payments[0].amount)} on ${formatDate(tenant.payments[0].datePaid)}` : " · No payments yet"}
            </div>
            <LeaseProgress start={tenant.dateCommencement} end={tenant.dateExpiration} />
          </div>
        )}
      </div>
    </div>
  );
}

// One rent-account card: the six key figures together, like a statement.
function OverviewTab({ tenant }) {
  const ps = tenant.paymentStatus || {};
  const room = tenant.room;
  const last = tenant.payments[0];
  const owed = Number(ps.outstanding || 0);
  const chip = rentChip(ps);
  const statusTone = { PAID: "green", PARTIAL: "amber", OWING: "red" }[ps.lastPaymentStatus] || "ink";
  const dueSub = ps.nextDueDate ? (ps.isOverdue ? `${Math.abs(ps.daysUntilDue)} days overdue` : ps.daysUntilDue === 0 ? "Due today" : `In ${ps.daysUntilDue} days`) : "Not set";
  const figures = [
    { icon: FaHome, label: "Rent", value: room ? formatNaira(room.rentAmount) : "—", sub: room ? `per ${FREQUENCY_LABEL[room.rentFrequency || "YEARLY"]}` : "No room" },
    { icon: FaCheckCircle, label: "Amount paid", value: formatNaira(tenant.finance.totalCollected), sub: "All time", tone: "text-[#1F6B3A]" },
    { icon: FaMoneyBillWave, label: "Balance", value: formatNaira(owed), sub: owed > 0 ? "Still to pay" : "Nothing owed", tone: owed > 0 ? "text-[#8A1C1C]" : "text-[#1F6B3A]" },
    { icon: FaReceipt, label: "Last payment", value: last ? formatNaira(last.amount) : "—", sub: last ? formatDate(last.datePaid) : "No payments yet" },
    { icon: FaCalendarAlt, label: "Next due", value: ps.nextDueDate ? formatDate(ps.nextDueDate) : "—", sub: dueSub, tone: ps.isOverdue ? "text-[#8A1C1C]" : "" },
    {
      icon: FaFileInvoiceDollar,
      label: "Status",
      value: <Badge tone={statusTone}>{ps.lastPaymentStatus ? PAYMENT_STATUS_LABEL[ps.lastPaymentStatus] || ps.lastPaymentStatus : "No payments"}</Badge>,
      sub: "Latest payment",
    },
  ];
  return (
    <div className="anim-rise overflow-hidden rounded-[22px] border border-[#EFE6D6] bg-white shadow-[0_10px_30px_rgba(60,10,10,0.08)]">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-brand-700 to-[#4A0F0F] px-5 py-4 text-white sm:px-6">
        <div className="min-w-0">
          <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#F3D9A0]">Rent account</div>
          <div className="truncate font-display text-lg font-bold">
            {room ? `${unitName(room.roomNumber, room.unitType === "COMMERCIAL")} · ${room.property.name}` : tenant.name}
          </div>
        </div>
        <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-bold ring-1 ring-white/25">{chip.label}</span>
      </div>
      <dl className="m-0 grid grid-cols-2 lg:grid-cols-3">
        {figures.map((f, i) => (
          <div
            key={f.label}
            className={`anim-fade min-w-0 border-[#F3ECDF] px-4 py-4 sm:px-6 sm:py-5 ${i % 2 === 0 ? "border-r" : ""} lg:border-r ${(i + 1) % 3 === 0 ? "lg:border-r-0" : ""} ${i < figures.length - 2 ? "border-b" : ""} ${i < 3 ? "lg:border-b" : "lg:border-b-0"}`}
            style={{ "--d": `${i * 60}ms` }}
          >
            <dt className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wide text-ink-400">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F6E7BC] text-brand-700">
                <f.icon size={12} aria-hidden="true" />
              </span>
              <span className="truncate">{f.label}</span>
            </dt>
            <dd className="m-0 mt-2">
              <div className={`break-words font-display text-[17px] font-bold leading-tight text-ink-900 sm:text-xl ${f.tone || ""}`}>{f.value}</div>
              <div className="mt-0.5 truncate text-xs text-ink-500">{f.sub}</div>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function PaymentsTab({ tenant, tenantId, onAdd, onAddOld, onEdit, onDelete }) {
  const preview = useDocumentPreview();
  return (
    <Card
      title="Payment History"
      action={
        <div className="flex flex-wrap gap-2">
          <button onClick={onAddOld} className="inline-flex items-center gap-1.5 rounded-lg border border-gold-300 bg-gold-50 px-3 py-1.5 text-xs font-bold text-brand-700 hover:border-brand-300">
            <FaHistory size={11} /> Add old payment
          </button>
          <button onClick={onAdd} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-600">
            <FaPlus size={11} /> Record Payment
          </button>
        </div>
      }
    >
      {tenant.payments.length === 0 ? (
        <p className="text-sm text-ink-400">No payments recorded yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="stack-sm w-full sm:min-w-[760px] text-left text-sm">
            <thead className="border-b border-ink-100 text-xs font-bold uppercase text-ink-400">
              <tr>
                <th className="py-2 pr-4">Receipt No.</th>
                <th className="py-2 pr-4">Date Paid</th>
                <th className="py-2 pr-4">Amount</th>
                <th className="py-2 pr-4">Method</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2 pr-4">Reason / note</th>
                <th className="py-2 pr-4"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {tenant.payments.map((p) => (
                <tr key={p.id}>
                  <td className="py-2.5 pr-4 font-mono text-xs text-ink-500">{p.id.slice(-8).toUpperCase()}</td>
                  <td className="py-2.5 pr-4">
                    <span className="whitespace-nowrap">{formatDate(p.datePaid)}</span>
                    {isOldRecord(p) && (
                      <span className="ml-1.5 inline-block rounded-full bg-gold-100 px-2 py-0.5 align-middle text-[10px] font-bold uppercase tracking-wide text-[#6B4E00]">
                        Old record
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 pr-4 font-semibold text-ink-800">{formatNaira(p.amount)}</td>
                  <td className="py-2.5 pr-4">
                    <Badge tone={p.source === "PAYSTACK" ? "brand" : "ink"}>{paymentMethod(p)}</Badge>
                  </td>
                  <td className="py-2.5 pr-4">
                    <Badge tone={p.status === "PAID" ? "green" : p.status === "PARTIAL" ? "amber" : "red"}>{PAYMENT_STATUS_LABEL[p.status] || p.status}</Badge>
                  </td>
                  <td className="max-w-[260px] py-2.5 pr-4 text-xs text-ink-600">{paymentReason(p) || <span className="text-ink-300">—</span>}</td>
                  <td className="py-2.5 pr-4">
                    <div className="flex gap-2.5">
                      <button
                        onClick={() => preview.open({ title: `Receipt #${p.id.slice(-8).toUpperCase()}`, kind: "RECEIPT_PDF", load: () => paymentsApi.receiptFile(tenantId, p.id) })}
                        className="text-ink-400 hover:text-brand-600"
                        title="Preview and download receipt"
                      >
                        <FaFileDownload size={13} />
                      </button>
                      <button onClick={() => onEdit(p)} className="text-ink-400 hover:text-brand-600" title="Edit">
                        <FaEdit size={13} />
                      </button>
                      <button onClick={() => onDelete(p)} className="text-ink-400 hover:text-red-600" title="Delete">
                        <FaTrash size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

const PERIODS_PER_YEAR = { MONTHLY: 12, QUARTERLY: 4, YEARLY: 1 };

function computeYearlyReport(payments, year, room, month) {
  const annualExpected = room ? Number(room.rentAmount) * (PERIODS_PER_YEAR[room.rentFrequency || "YEARLY"] || 1) : 0;
  const totalExpected = month === "ALL" ? annualExpected : annualExpected / 12;

  const inYear = payments.filter((p) => new Date(p.datePaid).getFullYear() === year);
  const inScope = month === "ALL" ? inYear : inYear.filter((p) => new Date(p.datePaid).getMonth() === Number(month));

  const byStatus = { PAID: { count: 0, total: 0 }, PARTIAL: { count: 0, total: 0 }, OWING: { count: 0, total: 0 } };
  for (const p of inScope) {
    byStatus[p.status].count += 1;
    byStatus[p.status].total += Number(p.amount);
  }
  const totalCollected = byStatus.PAID.total + byStatus.PARTIAL.total;
  const totalOwing = byStatus.OWING.total;

  const monthlySeries = Array.from({ length: 12 }, (_, i) => {
    const label = new Date(Date.UTC(year, i, 1)).toLocaleDateString("en-NG", { month: "short", timeZone: "UTC" });
    const total = inYear
      .filter((p) => {
        const d = new Date(p.datePaid);
        return d.getUTCMonth() === i && p.status !== "OWING";
      })
      .reduce((sum, p) => sum + Number(p.amount), 0);
    return { month: label, total };
  });

  const stillToCollect = Math.max(0, totalExpected - totalCollected, totalOwing);
  return {
    totalExpected,
    totalCollected,
    totalOwing,
    stillToCollect,
    collectionRate: totalExpected > 0 ? Math.min(100, Math.round((totalCollected / totalExpected) * 1000) / 10) : totalCollected + totalOwing > 0 ? Math.round((totalCollected / (totalCollected + totalOwing)) * 1000) / 10 : 0,
    byStatus,
    monthlySeries,
  };
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function FinancialReportsTab({ tenant }) {
  const currentYear = new Date().getFullYear();
  const candidateYears = [
    currentYear,
    ...tenant.payments.map((p) => new Date(p.datePaid).getFullYear()),
    ...(tenant.dateCommencement ? [new Date(tenant.dateCommencement).getFullYear()] : []),
  ];
  const earliestYear = Math.min(...candidateYears);
  // Continuous range, not just the discrete years that happen to have payments —
  // otherwise a tenant with only 2021 and 2026 payments would show a dropdown
  // skipping straight from 2026 to 2021 with nothing in between.
  const years = [];
  for (let y = currentYear; y >= earliestYear; y--) years.push(y);

  const [year, setYear] = useState(years[0]);
  const [month, setMonth] = useState("ALL");
  const preview = useDocumentPreview();
  const reportPeriod = month === "ALL" ? String(year) : `${MONTHS[Number(month)]} ${year}`;

  const report = computeYearlyReport(tenant.payments, year, tenant.room, month);

  const rate = report.collectionRate;
  const maxMonth = Math.max(1, ...report.monthlySeries.map((m) => m.total));
  const thisMonth = new Date().getFullYear() === year ? new Date().getMonth() : 11;
  let running = 0;
  const cumulative = report.monthlySeries.map((m) => (running += m.total));
  const yearTarget = report.totalExpected * (month === "ALL" ? 1 : 12);
  const statusRows = [
    { key: "PAID", label: "Paid", color: "#1F6B3A" },
    { key: "PARTIAL", label: "Part-paid", color: "#D4A017" },
    { key: "OWING", label: "Owing", color: "#8A1C1C" },
  ];
  const statusTotal = statusRows.reduce((n, r) => n + report.byStatus[r.key].count, 0);
  const selectCls = "w-full rounded-xl border border-ink-200 bg-white px-3 py-2.5 text-sm font-semibold text-ink-700 outline-none focus:border-brand-500";
  const panelCls = "anim-rise overflow-hidden rounded-[22px] border border-[#EFE6D6] bg-white shadow-[0_10px_30px_rgba(60,10,10,0.06)]";

  return (
    <div className="space-y-4">
      {/* Period picker */}
      <div className={`${panelCls} p-4 sm:p-5`}>
        <div className="grid grid-cols-2 gap-3 sm:flex sm:items-end">
          <div className="sm:w-32">
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-ink-400">Year</label>
            <select value={year} onChange={(e) => setYear(Number(e.target.value))} className={selectCls}>
              {years.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>
          <div className="sm:w-44">
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-ink-400">Month</label>
            <select value={month} onChange={(e) => setMonth(e.target.value)} className={selectCls}>
              <option value="ALL">All months</option>
              {MONTHS.map((m, i) => (
                <option key={m} value={i}>{m}</option>
              ))}
            </select>
          </div>
          <button
            onClick={() =>
              preview.open({
                title: `Financial report — ${tenant.name} (${reportPeriod})`,
                kind: "REPORT_PDF",
                load: () => paymentsApi.financialReportFile(tenant.id, year, month),
              })
            }
            className="col-span-2 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-brand-700 px-5 text-sm font-bold text-white hover:bg-brand-800 sm:ml-auto"
          >
            <FaFileInvoiceDollar size={13} aria-hidden="true" /> Generate report (PDF)
          </button>
        </div>
      </div>

      {/* Summary card */}
      <div className={panelCls} style={{ "--d": "60ms" }}>
        <div className="bg-gradient-to-r from-brand-700 to-[#4A0F0F] px-5 py-4 text-white sm:px-6">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#F3D9A0]">Financial report</div>
              <div className="truncate font-display text-lg font-bold">{reportPeriod}</div>
            </div>
            <div className="text-right">
              <div className="font-display text-2xl font-bold leading-none text-gold-300">{rate}%</div>
              <div className="text-[11px] text-[#F3D9A0]">collected</div>
            </div>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/15">
            <div className="anim-fill h-full rounded-full bg-gradient-to-r from-gold-300 to-gold-500" style={{ width: `${rate}%` }} />
          </div>
        </div>
        <dl className="m-0 grid grid-cols-2 lg:grid-cols-4">
          {[
            { icon: FaHome, label: "Expected", value: report.totalExpected, sub: month === "ALL" ? "Rent for the year" : "Rent for the month" },
            { icon: FaCheckCircle, label: "Collected", value: report.totalCollected, sub: "Paid & part-paid", tone: "text-[#1F6B3A]" },
            { icon: FaMoneyBillWave, label: "To collect", value: report.stillToCollect, sub: report.stillToCollect > 0 ? "Not paid yet" : "All collected", tone: report.stillToCollect > 0 ? "text-[#8A1C1C]" : "text-[#1F6B3A]" },
            { icon: FaReceipt, label: "Payments", value: null, count: statusTotal, sub: statusTotal === 1 ? "payment recorded" : "payments recorded" },
          ].map((f, i) => (
            <div
              key={f.label}
              className={`min-w-0 border-[#F3ECDF] px-4 py-4 sm:px-6 ${i % 2 === 0 ? "border-r" : ""} ${i < 2 ? "border-b lg:border-b-0" : ""} lg:border-r lg:last:border-r-0`}
            >
              <dt className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wide text-ink-400">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F6E7BC] text-brand-700">
                  <f.icon size={12} aria-hidden="true" />
                </span>
                <span className="truncate">{f.label}</span>
              </dt>
              <dd className="m-0 mt-2">
                <div className={`break-words font-display text-[17px] font-bold leading-tight text-ink-900 sm:text-xl ${f.tone || ""}`}>
                  {f.value === null ? f.count : formatNaira(f.value)}
                </div>
                <div className="mt-0.5 truncate text-xs text-ink-500">{f.sub}</div>
              </dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Month by month */}
        <div className={`${panelCls} p-5 lg:col-span-2`} style={{ "--d": "120ms" }}>
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="m-0 font-display text-lg font-bold text-ink-900">Month by month</h3>
            <span className="text-xs text-ink-500">{year}</span>
          </div>
          <div className="mt-4 flex h-40 items-end gap-1.5 sm:gap-2" role="img" aria-label={`Rent collected each month of ${year}`}>
            {report.monthlySeries.map((m, i) => {
              const h = m.total > 0 ? Math.max(6, (m.total / maxMonth) * 100) : 0;
              const picked = month !== "ALL" && Number(month) === i;
              return (
                <div key={m.month} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1" title={`${m.month}: ${formatNaira(m.total)}`}>
                  {m.total > 0 && <span className="hidden text-[10px] font-semibold text-ink-500 sm:block">{formatNairaCompact(m.total)}</span>}
                  <div className="relative w-full flex-1">
                    <div className="absolute inset-x-0 bottom-0 rounded-t-md bg-[#F6EFE2]" style={{ height: "100%" }} />
                    <div
                      className={`anim-grow absolute inset-x-0 bottom-0 rounded-t-md ${picked ? "bg-brand-700" : i === thisMonth ? "bg-gold-500" : "bg-[#E6C26A]"}`}
                      style={{ height: `${h}%`, "--d": `${i * 40}ms` }}
                    />
                  </div>
                  <span className={`text-[10px] font-semibold ${picked || i === thisMonth ? "text-brand-700" : "text-ink-400"}`}>{m.month.slice(0, 1)}<span className="hidden sm:inline">{m.month.slice(1)}</span></span>
                </div>
              );
            })}
          </div>
          {/* The same months as a list, so amounts are readable on a phone. */}
          <ul className="m-0 mt-4 list-none divide-y divide-[#F3ECDF] border-t border-[#F3ECDF] p-0 text-sm">
            {report.monthlySeries
              .map((m, i) => ({ ...m, i }))
              .filter((m) => m.total > 0)
              .map((m) => (
                <li key={m.month} className="flex items-center justify-between py-2">
                  <span className="text-ink-600">{MONTHS[m.i]}</span>
                  <span className="font-semibold text-ink-900">{formatNaira(m.total)}</span>
                </li>
              ))}
            {report.monthlySeries.every((m) => m.total === 0) && <li className="py-3 text-ink-500">No rent collected in {year}.</li>}
          </ul>
        </div>

        <div className="space-y-4">
          {/* Payment status */}
          <div className={`${panelCls} p-5`} style={{ "--d": "180ms" }}>
            <h3 className="m-0 font-display text-lg font-bold text-ink-900">Payment status</h3>
            {statusTotal === 0 ? (
              <p className="mb-0 mt-2 text-sm text-ink-500">No payments recorded for {reportPeriod}.</p>
            ) : (
              <>
                <div className="mt-3 flex h-3 overflow-hidden rounded-full bg-[#F1E8D8]">
                  {statusRows.map((r) =>
                    report.byStatus[r.key].count ? (
                      <div key={r.key} className="anim-fill h-full" style={{ width: `${(report.byStatus[r.key].count / statusTotal) * 100}%`, backgroundColor: r.color }} />
                    ) : null
                  )}
                </div>
                <ul className="m-0 mt-3 list-none space-y-2 p-0 text-sm">
                  {statusRows.map((r) => (
                    <li key={r.key} className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-ink-600">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: r.color }} />
                        {r.label}
                      </span>
                      <span className="text-right">
                        <span className="font-semibold text-ink-900">{report.byStatus[r.key].count}</span>
                        <span className="text-ink-400"> · {formatNaira(report.byStatus[r.key].total)}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>

          {/* Running total for the year */}
          <div className={`${panelCls} p-5`} style={{ "--d": "240ms" }}>
            <h3 className="m-0 font-display text-lg font-bold text-ink-900">Year so far</h3>
            <p className="mb-0 mt-1 text-xs text-ink-500">Total collected in {year}, against a year&apos;s rent</p>
            <div className="mt-3 font-display text-2xl font-bold text-ink-900">{formatNaira(cumulative[11])}</div>
            <div className="text-xs text-ink-500">of {formatNaira(yearTarget)}</div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#F1E8D8]">
              <div
                className="anim-fill h-full rounded-full bg-gradient-to-r from-gold-500 to-brand-700"
                style={{ width: `${yearTarget > 0 ? Math.min(100, (cumulative[11] / yearTarget) * 100) : 0}%` }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ComplaintForm({ onSubmit, onCancel, submitting, error }) {
  const [form, setForm] = useState({ message: "", category: "", priority: "MEDIUM" });
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSubmit(form); }}>
      <FormField label="Complaint" name="message" value={form.message} onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))} required />
      <FormField label="Category (optional)" name="category" placeholder="e.g. Plumbing, Electrical" value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))} />
      <div className="mb-4">
        <label className="mb-1.5 block text-sm font-semibold text-ink-700">Priority</label>
        <div className="grid grid-cols-3 gap-2">
          {["LOW", "MEDIUM", "HIGH"].map((p) => (
            <button
              type="button"
              key={p}
              onClick={() => setForm((f) => ({ ...f, priority: p }))}
              className={`rounded-xl border py-2 text-xs font-bold transition ${form.priority === p ? "border-brand-500 bg-brand-50 text-brand-700" : "border-ink-200 text-ink-500 hover:border-brand-300"}`}
            >
              {p}
            </button>
          ))}
        </div>
      </div>
      {error && <p className="mb-4 text-sm font-medium text-red-500">{error}</p>}
      <div className="flex gap-3">
        <button type="button" onClick={onCancel} className="flex-1 rounded-xl border border-ink-200 py-2.5 text-sm font-bold text-ink-600 hover:bg-ink-50">Cancel</button>
        <button type="submit" disabled={submitting} className="flex-1 rounded-xl bg-brand-500 py-2.5 text-sm font-bold text-white hover:bg-brand-600 disabled:opacity-60">
          {submitting ? "Logging…" : "Log Complaint"}
        </button>
      </div>
    </form>
  );
}

function TriageForm({ complaint, staffOptions, onSubmit, onResolve, submitting, error }) {
  const [form, setForm] = useState({
    priority: complaint.priority,
    category: complaint.category || "",
    assignedToId: complaint.assignedToId || "",
  });
  const [response, setResponse] = useState(complaint.response || "");

  return (
    <div>
      <form onSubmit={(e) => { e.preventDefault(); onSubmit(form); }}>
        <div className="mb-4">
          <label className="mb-1.5 block text-sm font-semibold text-ink-700">Priority</label>
          <div className="grid grid-cols-3 gap-2">
            {["LOW", "MEDIUM", "HIGH"].map((p) => (
              <button type="button" key={p} onClick={() => setForm((f) => ({ ...f, priority: p }))} className={`rounded-xl border py-2 text-xs font-bold transition ${form.priority === p ? "border-brand-500 bg-brand-50 text-brand-700" : "border-ink-200 text-ink-500"}`}>
                {p}
              </button>
            ))}
          </div>
        </div>
        <FormField label="Category" name="category" value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))} />
        <div className="mb-4">
          <label className="mb-1.5 block text-sm font-semibold text-ink-700">Assign To</label>
          <select
            value={form.assignedToId}
            onChange={(e) => setForm((f) => ({ ...f, assignedToId: e.target.value }))}
            className="w-full rounded-xl border border-ink-200 bg-ink-50 px-3.5 py-3 text-sm text-ink-900 outline-none focus:border-brand-500 focus:bg-white"
          >
            <option value="">Unassigned</option>
            {staffOptions.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </div>
        {error && <p className="mb-4 text-sm font-medium text-red-500">{error}</p>}
        <button type="submit" disabled={submitting} className="w-full rounded-xl bg-brand-500 py-2.5 text-sm font-bold text-white hover:bg-brand-600 disabled:opacity-60">
          {submitting ? "Saving…" : "Save Triage"}
        </button>
      </form>

      {complaint.status === "OPEN" && (
        <div className="mt-5 border-t border-ink-100 pt-5">
          <label className="mb-1.5 block text-sm font-semibold text-ink-700">Resolution Response</label>
          <textarea
            value={response}
            onChange={(e) => setResponse(e.target.value)}
            rows={3}
            className="mb-3 w-full rounded-xl border border-ink-200 bg-ink-50 px-3.5 py-2.5 text-sm outline-none focus:border-brand-500 focus:bg-white"
            placeholder="How was this resolved?"
          />
          <button
            onClick={() => onResolve(response)}
            disabled={!response.trim() || submitting}
            className="w-full rounded-xl bg-green-600 py-2.5 text-sm font-bold text-white hover:bg-green-700 disabled:opacity-50"
          >
            Mark Resolved
          </button>
        </div>
      )}
    </div>
  );
}

function ComplaintsTab({ tenantId, onNewComplaint }) {
  const { user } = useAuth();
  const [complaints, setComplaints] = useState(null);
  const [staffOptions, setStaffOptions] = useState([]);
  const [triageTarget, setTriageTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function handleDelete() {
    const target = deleteTarget;
    setDeleteTarget(null);
    setError("");
    try {
      await complaintsApi.remove(target.id);
      setComplaints((list) => list?.filter((c) => c.id !== target.id) || list);
    } catch (err) {
      setError(err.message);
    }
  }

  function load() {
    complaintsApi.listForStaff({ tenantId }).then((res) => setComplaints(res.data)).catch(() => {});
  }
  useEffect(load, [tenantId]);
  useAutoRefresh(load);

  useEffect(() => {
    const self = user.role === "landlord" ? [{ id: user.id, name: `${user.fullName} (You)` }] : [];
    secretariesApi
      .list()
      .then((res) => setStaffOptions([...self, ...res.data.map((s) => ({ id: s.id, name: s.name }))]))
      .catch(() => setStaffOptions(self));
  }, [user]);

  async function handleTriage(form) {
    setSubmitting(true);
    setError("");
    try {
      const staffMember = staffOptions.find((s) => s.id === form.assignedToId);
      await complaintsApi.updateTriage(triageTarget.id, {
        priority: form.priority,
        category: form.category || null,
        assignedToId: form.assignedToId || null,
        assignedToRole: form.assignedToId === user.id ? user.role.toUpperCase() : form.assignedToId ? "SECRETARY" : undefined,
        assignedToName: staffMember?.name.replace(" (You)", "") || null,
      });
      setTriageTarget(null);
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResolve(response) {
    setSubmitting(true);
    setError("");
    try {
      await complaintsApi.respond(triageTarget.id, response);
      setTriageTarget(null);
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card
      title="Complaints"
      action={
        <button onClick={onNewComplaint} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-600">
          <FaPlus size={11} /> New Complaint
        </button>
      }
    >
      {complaints && complaints.length === 0 && <p className="text-sm text-ink-400">No complaints logged for this tenant.</p>}
      {complaints && complaints.length > 0 && (
        <div className="overflow-x-auto">
          <table className="stack-sm w-full sm:min-w-[760px] text-left text-sm">
            <thead className="border-b border-ink-100 text-xs font-bold uppercase text-ink-400">
              <tr>
                <th className="py-2 pr-4">Date</th>
                <th className="py-2 pr-4">Complaint</th>
                <th className="py-2 pr-4">Category</th>
                <th className="py-2 pr-4">Priority</th>
                <th className="py-2 pr-4">Assigned</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2 pr-4">Resolved</th>
                <th className="py-2 pr-4"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {complaints.map((c) => (
                <tr key={c.id}>
                  <td className="py-2.5 pr-4 text-ink-500">{formatDate(c.createdAt)}</td>
                  <td className="max-w-xs truncate py-2.5 pr-4 text-ink-700">{c.message}</td>
                  <td className="py-2.5 pr-4 text-ink-500">{c.category || "—"}</td>
                  <td className="py-2.5 pr-4"><Badge tone={PRIORITY_TONE[c.priority]}>{c.priority}</Badge></td>
                  <td className="py-2.5 pr-4 text-ink-500">{c.assignedToName || "Unassigned"}</td>
                  <td className="py-2.5 pr-4"><Badge tone={c.status === "OPEN" ? "amber" : "green"}>{c.status}</Badge></td>
                  <td className="py-2.5 pr-4 text-ink-500">{c.respondedAt ? formatDate(c.respondedAt) : "—"}</td>
                  <td className="py-2.5 pr-4">
                    <div className="flex items-center gap-3">
                      <button onClick={() => setTriageTarget(c)} className="text-xs font-bold text-brand-600 hover:text-brand-700">Manage</button>
                      <button onClick={() => setDeleteTarget(c)} className="inline-flex items-center gap-1 text-xs font-bold text-red-600 hover:text-red-700">
                        <FaTrash size={10} aria-hidden="true" /> Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {error && !triageTarget && <p className="mt-3 text-sm font-medium text-red-500">{error}</p>}
      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete this complaint?"
        body={`This permanently removes the complaint${deleteTarget?.response ? " and the reply" : ""}. It cannot be undone. Payments and the tenant's record are not affected.`}
        confirmLabel="Delete"
        danger
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <Modal open={!!triageTarget} title="Manage Complaint" onClose={() => setTriageTarget(null)}>
        {triageTarget && (
          <TriageForm complaint={triageTarget} staffOptions={staffOptions} onSubmit={handleTriage} onResolve={handleResolve} submitting={submitting} error={error} />
        )}
      </Modal>
    </Card>
  );
}

function DocumentsTab({ tenant, uploadForm, setUploadForm, onUpload, formError, submitting, onGenerateAgreement, onDeleteDocument }) {
  return (
    <Card
      title="Documents"
      action={
        <button
          onClick={onGenerateAgreement}
          disabled={!tenant.room}
          className="inline-flex items-center gap-1.5 rounded-lg border border-brand-300 px-3 py-1.5 text-xs font-bold text-brand-700 hover:bg-brand-50 disabled:opacity-50"
          title={!tenant.room ? "Assign a room before generating an agreement" : ""}
        >
          <FaFileContract size={11} /> Generate Tenancy Agreement
        </button>
      }
    >
      <form onSubmit={onUpload} className="mb-5 flex flex-col gap-3 rounded-xl bg-ink-50 p-4 sm:flex-row sm:items-end">
        <div className="flex-1">
          <label className="mb-1.5 block text-xs font-semibold text-ink-700">Document Type</label>
          <select
            value={uploadForm.type}
            onChange={(e) => setUploadForm((f) => ({ ...f, type: e.target.value }))}
            className="w-full rounded-lg border border-ink-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500"
          >
            {DOC_TYPES.map((t) => (
              <option key={t.value} value={t.value}>{t.label}</option>
            ))}
          </select>
        </div>
        <div className="flex-1">
          <label className="mb-1.5 block text-xs font-semibold text-ink-700">File</label>
          <input
            type="file"
            onChange={(e) => setUploadForm((f) => ({ ...f, file: e.target.files[0] }))}
            className="block w-full text-sm text-ink-600 file:mr-3 file:rounded-lg file:border-0 file:bg-brand-500 file:px-3 file:py-2 file:text-xs file:font-bold file:text-white"
            required
          />
        </div>
        <button type="submit" disabled={submitting} className="rounded-lg bg-ink-900 px-4 py-2 text-xs font-bold text-white hover:bg-ink-800 disabled:opacity-60">
          Upload
        </button>
      </form>
      {formError && <p className="mb-3 text-sm font-medium text-red-500">{formError}</p>}

      {tenant.documents.length === 0 ? (
        <p className="text-sm text-ink-400">No documents on file.</p>
      ) : (
        <div className="space-y-2">
          {tenant.documents.map((d) => (
            <div key={d.id} className="flex items-center justify-between rounded-lg border border-ink-100 px-4 py-2.5">
              <div>
                <div className="text-sm font-semibold text-ink-800">{d.fileName}</div>
                <div className="text-xs text-ink-400">
                  {DOC_TYPES.find((t) => t.value === d.type)?.label || d.type} · Uploaded by {d.uploadedByRole.toLowerCase()} · {formatDate(d.createdAt)}
                </div>
              </div>
              <div className="flex gap-3">
                <button onClick={() => documentsApi.download(d.id, d.fileName)} className="text-ink-400 hover:text-brand-600" title="Download">
                  <FaFileDownload size={14} />
                </button>
                <button onClick={() => onDeleteDocument(d.id)} className="text-ink-400 hover:text-red-600" title="Delete">
                  <FaTrash size={13} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

// Everything kept about the person — the same details the Tenant File prints.
function PersonalInfoTab({ tenant, onEdit, onPrint }) {
  const shop = tenant.occupantType === "SHOP_OWNER";
  const groups = [
    {
      title: "Contact",
      rows: [
        ["Phone", tenant.phone],
        ["Email", tenant.email],
      ],
    },
    {
      title: "Identity",
      rows: [
        ["ID type", tenant.idType],
        ["ID number", tenant.idNumber],
        ["Home address", tenant.homeAddress],
        ["State of origin", tenant.stateOfOrigin],
      ],
    },
    {
      title: "Next of kin",
      rows: [
        ["Name", tenant.nextOfKinName],
        ["Phone", tenant.nextOfKinPhone],
      ],
    },
    ...(shop || tenant.businessName || tenant.cacNumber
      ? [{ title: "Business", rows: [["Business name", tenant.businessName], ["CAC number", tenant.cacNumber]] }]
      : []),
  ];
  const missing = groups.flatMap((g) => g.rows).filter(([, v]) => !v).length;
  return (
    <Card
      title="Personal Information"
      action={
        <div className="flex gap-2">
          <button onClick={onEdit} className="inline-flex items-center gap-1.5 rounded-lg border border-ink-200 bg-white px-3 py-1.5 text-xs font-bold text-ink-700 hover:border-brand-300 hover:text-brand-600">
            <FaEdit size={11} /> Edit
          </button>
          <button onClick={onPrint} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-600">
            <FaFolderOpen size={11} /> Print Tenant File
          </button>
        </div>
      }
    >
      {missing > 0 && (
        <p className="mb-4 rounded-xl bg-gold-50 px-3.5 py-2.5 text-xs font-medium text-gold-800">
          {missing} detail{missing === 1 ? " is" : "s are"} not recorded yet. Click Edit to complete this tenant&apos;s file.
        </p>
      )}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {groups.map((g) => (
          <div key={g.title} className="rounded-2xl border border-ink-100 bg-ink-50/50 p-4">
            <div className="mb-2.5 text-[11px] font-bold uppercase tracking-wider text-gold-700">{g.title}</div>
            <dl className="space-y-2">
              {g.rows.map(([k, v]) => (
                <div key={k} className="flex items-start justify-between gap-3 text-sm">
                  <dt className="shrink-0 text-ink-500">{k}</dt>
                  <dd className={`break-words text-right font-semibold ${v ? "text-ink-800" : "text-ink-300"}`}>{v || "Not recorded"}</dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>
    </Card>
  );
}

function LeaseInfoTab({ tenant }) {
  const status = leaseStatus(tenant);
  return (
    <Card title="Lease Information">
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
        <div>
          <div className="text-xs font-semibold uppercase text-ink-400">Lease Start Date</div>
          <div className="mt-1 text-sm font-semibold text-ink-800">{formatDate(tenant.dateCommencement)}</div>
        </div>
        <div>
          <div className="text-xs font-semibold uppercase text-ink-400">Lease End Date</div>
          <div className="mt-1 text-sm font-semibold text-ink-800">{formatDate(tenant.dateExpiration)}</div>
        </div>
        <div>
          <div className="text-xs font-semibold uppercase text-ink-400">Rent Amount</div>
          <div className="mt-1 text-sm font-semibold text-ink-800">
            {tenant.room ? `${formatNaira(tenant.room.rentAmount)} / ${FREQUENCY_LABEL[tenant.room.rentFrequency || "YEARLY"]}` : "—"}
          </div>
        </div>
        <div>
          <div className="text-xs font-semibold uppercase text-ink-400">Security Deposit</div>
          <div className="mt-1 text-sm font-semibold text-ink-800">{tenant.securityDeposit ? formatNaira(tenant.securityDeposit) : "Not recorded"}</div>
        </div>
        <div>
          <div className="text-xs font-semibold uppercase text-ink-400">Payment Frequency</div>
          <div className="mt-1 text-sm font-semibold capitalize text-ink-800">
            {tenant.room ? FREQUENCY_LABEL[tenant.room.rentFrequency || "YEARLY"] + "ly" : "—"}
          </div>
        </div>
        <div>
          <div className="text-xs font-semibold uppercase text-ink-400">Renewal Date</div>
          <div className="mt-1 text-sm font-semibold text-ink-800">{formatDate(tenant.dateRenewal)}</div>
        </div>
        <div>
          <div className="text-xs font-semibold uppercase text-ink-400">Lease Status</div>
          <div className="mt-1"><Badge tone={status.tone}>{status.label}</Badge></div>
        </div>
      </div>
    </Card>
  );
}

export default function TenantDetail() {
  const { id } = useParams();
  const preview = useDocumentPreview();
  const navigate = useNavigate();
  const [tenant, setTenant] = useState(null);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState("Overview");
  const [editModal, setEditModal] = useState(false);
  const [paymentModal, setPaymentModal] = useState(null);
  const [pendingPayment, setPendingPayment] = useState(null);
  const [savingPayment, setSavingPayment] = useState(false);
  const [confirmError, setConfirmError] = useState("");
  const [deletePayment, setDeletePayment] = useState(null);
  const [uploadForm, setUploadForm] = useState({ type: "OTHER", file: null });
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [actionMsg, setActionMsg] = useState("");
  const [inviteLink, setInviteLink] = useState("");
  const [offboardConfirm, setOffboardConfirm] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [complaintModal, setComplaintModal] = useState(false);
  const [reminderModal, setReminderModal] = useState(false);
  const [reminderText, setReminderText] = useState("");

  function load() {
    tenantsApi
      .get(id)
      .then((res) => setTenant(res.data))
      .catch((err) => setError(err.message));
  }

  useEffect(load, [id]);
  useAutoRefresh(load);

  const [searchParams, setSearchParams] = useSearchParams();
  useEffect(() => {
    if (tenant && searchParams.get("action") === "pay") {
      setPaymentModal({ mode: "add" });
      setSearchParams({}, { replace: true });
    }
  }, [tenant, searchParams, setSearchParams]);

  async function handleEditSubmit(form) {
    setSubmitting(true);
    setFormError("");
    try {
      const res = await tenantsApi.update(id, { ...form, email: form.email.trim() || null });
      setEditModal(false);
      if (res.data?.inviteToken) {
        setInviteLink(`${window.location.origin}/accept-invite?token=${res.data.inviteToken}&role=tenant`);
      }
      load();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  function paymentPayload(form) {
    return {
      amount: Number(form.amount),
      datePaid: form.datePaid,
      coverageStart: form.coverageStart || undefined,
      coverageEnd: form.coverageEnd || undefined,
      status: form.status,
      notes: form.notes || undefined,
    };
  }

  async function handlePaymentSubmit(form) {
    if (paymentModal.mode === "add") {
      // Nothing is saved yet — the confirm sheet comes first.
      setPaymentModal(null);
      setConfirmError("");
      // One reference per confirmation, reused if "Retry" is pressed.
      setPendingPayment({ ...form, old: !!paymentModal.old, clientRef: newClientRef() });
      return;
    }
    setSubmitting(true);
    setFormError("");
    try {
      await paymentsApi.update(paymentModal.payment.id, paymentPayload(form));
      setPaymentModal(null);
      load();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  // The payment method has no database field yet, so it's recorded at the
  // start of the payment's notes ("Method: Cash · …").
  async function handleConfirmPayment() {
    const form = pendingPayment;
    setSavingPayment(true);
    setConfirmError("");
    let saved;
    try {
      const notes = [`Method: ${form.method}`, form.old ? OLD_TAG : null, form.notes?.trim()].filter(Boolean).join(" · ");
      const res = await paymentsApi.createChecked(id, { ...paymentPayload(form), notes }, form.clientRef);
      saved = res.data;
    } catch (err) {
      // Not saved: keep the sheet open with the error and a Retry button.
      setConfirmError(err.message);
      return;
    } finally {
      setSavingPayment(false);
    }

    setPendingPayment(null);
    load();
    // Only now — after the server confirmed the save — show the success
    // screen, once the confirm sheet has finished closing.
    await new Promise((resolve) => setTimeout(resolve, 0));
    showPaymentSuccess({
      tenant: tenant.name,
      unit: unitLabel(tenant),
      amount: saved.amount,
      period: periodLabel(saved.coverageStart, saved.coverageEnd, saved.datePaid),
      receiptNo: `#${saved.id.slice(-8).toUpperCase()}`,
      status: saved.status,
      phone: tenant.phone,
    });
  }

  function handleEditPendingPayment() {
    setPaymentModal({ mode: "add", draft: pendingPayment, old: pendingPayment.old });
    setPendingPayment(null);
  }

  async function handleDeletePayment() {
    try {
      await paymentsApi.remove(deletePayment.id);
      setDeletePayment(null);
      load();
    } catch (err) {
      setError(err.message);
      setDeletePayment(null);
    }
  }

  async function handleUpload(e) {
    e.preventDefault();
    if (!uploadForm.file) return;
    setSubmitting(true);
    setFormError("");
    try {
      await documentsApi.uploadForTenant(id, uploadForm.file, uploadForm.type);
      setUploadForm({ type: "OTHER", file: null });
      e.target.reset();
      load();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGenerateAgreement() {
    setActionMsg("");
    try {
      await documentsApi.generateAgreement(id);
      setActionMsg("Tenancy Agreement generated.");
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDeleteDocument(docId) {
    try {
      await documentsApi.remove(docId);
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleGetLoginLink() {
    setError("");
    try {
      const res = await tenantsApi.loginLink(id);
      setInviteLink(`${window.location.origin}/accept-invite?token=${res.data.inviteToken}&role=tenant`);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleOffboard() {
    try {
      await tenantsApi.offboard(id);
      setOffboardConfirm(false);
      load();
    } catch (err) {
      setError(err.message);
      setOffboardConfirm(false);
    }
  }

  async function handleDeleteTenant() {
    try {
      await tenantsApi.remove(id);
      navigate("/dashboard/staff/tenants");
    } catch (err) {
      setError(err.message);
      setDeleteConfirm(false);
    }
  }

  async function handlePhotoUpload(e) {
    const file = e.target.files[0];
    if (!file) return;
    setPhotoUploading(true);
    setError("");
    try {
      await tenantsApi.uploadPhoto(id, file);
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setPhotoUploading(false);
      e.target.value = "";
    }
  }

  async function handleNewComplaint(form) {
    setSubmitting(true);
    setFormError("");
    try {
      await complaintsApi.createForTenant(id, form);
      setComplaintModal(false);
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  function openReminderModal() {
    const ps = tenant.paymentStatus;
    const text = ps.isOverdue
      ? `Hi ${tenant.name}, your rent was due on ${formatDate(ps.nextDueDate)} and is now ${Math.abs(ps.daysUntilDue)} day(s) overdue. Outstanding balance: ${formatNaira(ps.outstanding)}. Please make payment as soon as possible.`
      : ps.nextDueDate
      ? `Hi ${tenant.name}, this is a reminder that your rent of ${tenant.room ? formatNaira(tenant.room.rentAmount) : ""} is due on ${formatDate(ps.nextDueDate)}. Please plan to make payment on time.`
      : `Hi ${tenant.name}, please reach out regarding your rent payment status.`;
    setReminderText(text);
    setReminderModal(true);
  }

  async function handleSendReminder() {
    setSubmitting(true);
    setError("");
    try {
      await noticesApi.create({ tenantId: id, severity: "WARNING", title: "Rent Payment Reminder", message: reminderText });
      setReminderModal(false);
      setActionMsg("Reminder sent — the tenant will see it in their Notices and notification bell.");
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <DashboardShell navItems={STAFF_NAV} title={tenant?.name || "Tenant"} subtitle={tenant?.email || undefined}>
      <button
        onClick={() => navigate("/dashboard/staff/tenants")}
        className="mb-5 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-500 hover:text-brand-600"
      >
        <FaArrowLeft size={12} /> Back to Tenants
      </button>

      {error && <div className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-600">{error}</div>}
      {actionMsg && <div className="mb-4 rounded-lg bg-brand-50 px-4 py-3 text-sm font-medium text-brand-700">{actionMsg}</div>}
      {inviteLink && (
        <div className="mb-4 rounded-lg bg-brand-50 px-4 py-3 text-sm text-brand-700">
          <p className="font-medium">
            Send this link to {tenant?.name || "the tenant"}. Opening it lets them set a (new) password, then they log in with their{" "}
            {tenant?.phone ? "phone number" : "email"}. Any older link stops working.
          </p>
          <div className="mt-2 break-all rounded-md bg-white px-3 py-2 font-mono text-xs text-ink-700">{inviteLink}</div>
          <div className="mt-2 flex flex-wrap gap-2">
            {tenant?.phone && (
              <a
                href={whatsappUrl(tenant.phone, loginLinkMessage(tenant.name, inviteLink))}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#25D366] px-3 py-1.5 text-xs font-bold text-white hover:opacity-90"
              >
                <FaWhatsapp size={13} /> Send via WhatsApp
              </a>
            )}
            <button onClick={() => navigator.clipboard?.writeText(inviteLink)} className="rounded-lg bg-brand-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-600">
              Copy Link
            </button>
            <button onClick={() => setInviteLink("")} className="rounded-lg border border-brand-200 px-3 py-1.5 text-xs font-bold text-brand-700 hover:bg-white">
              Dismiss
            </button>
          </div>
        </div>
      )}

      {tenant && (
        <div className="space-y-5">
          <TenantHero tenant={tenant} photoUploading={photoUploading} onPhoto={handlePhotoUpload} />

          {/* Main actions */}
          <div className="anim-rise grid grid-cols-3 gap-2 sm:grid-cols-6 sm:gap-3" style={{ "--d": "60ms" }}>
            <ActionTile icon={FaMoneyBillWave} label="Record payment" primary onClick={() => setPaymentModal({ mode: "add" })} />
            <ActionTile icon={FaBell} label="Send reminder" onClick={openReminderModal} />
            <ActionTile
              icon={FaReceipt}
              label="Receipt"
              disabled={!tenant.payments[0]}
              onClick={() =>
                tenant.payments[0] &&
                preview.open({ title: `Receipt — ${tenant.name}`, kind: "RECEIPT_PDF", load: () => paymentsApi.receiptFile(id, tenant.payments[0].id) })
              }
            />
            <ActionTile
              icon={FaFileInvoiceDollar}
              label="Invoice"
              disabled={!tenant.room}
              onClick={() => preview.open({ title: `Invoice — ${tenant.name}`, kind: "INVOICE_PDF", load: () => paymentsApi.invoiceFile(id) })}
            />
            <ActionTile
              icon={FaPrint}
              label="Statement"
              onClick={() => preview.open({ title: `Statement — ${tenant.name}`, kind: "STATEMENT_PDF", load: () => paymentsApi.statementFile(id) })}
            />
            <ActionTile
              icon={FaFolderOpen}
              label="Tenant file"
              title="Everything about this tenant on paper: details, ID, tenancy, full account and documents"
              onClick={() => preview.open({ title: `Tenant File — ${tenant.name}`, kind: "TENANT_FILE_PDF", load: () => paymentsApi.tenantFile(id) })}
            />
          </div>

          {/* Account actions */}
          <div className="flex flex-wrap gap-2">
            <button onClick={() => setPaymentModal({ mode: "add", old: true })} disabled={!tenant.room} className={`${smallBtn} disabled:opacity-40`}>
              <FaHistory size={12} /> Add old payment
            </button>
            <button onClick={() => setEditModal(true)} className={smallBtn}>
              <FaEdit size={12} /> Edit tenant
            </button>
            <button onClick={handleGetLoginLink} title="New link to set up the tenant's login, or to reset a forgotten password" className={smallBtn}>
              <FaKey size={12} /> Get login link
            </button>
            {tenant.room && (
              <button onClick={() => setOffboardConfirm(true)} className={`${smallBtn} !border-amber-200 !text-amber-700 hover:!bg-amber-50`}>
                <FaSignOutAlt size={12} /> Terminate lease
              </button>
            )}
            <button onClick={() => setDeleteConfirm(true)} className={`${smallBtn} !border-red-200 !text-red-600 hover:!bg-red-50`}>
              <FaTrash size={12} /> Delete tenant
            </button>
          </div>

          {/* Tabs */}
          <div className="flex flex-wrap gap-1.5 rounded-2xl border border-[#EFE6D6] bg-white p-1.5">
            {TABS.map((t) => (
              <button
                key={t}
                onClick={() => setActiveTab(t)}
                aria-pressed={activeTab === t}
                className={`rounded-xl px-3.5 py-2 text-[13px] font-bold transition ${
                  activeTab === t ? "bg-brand-700 text-white shadow-sm" : "text-ink-500 hover:bg-[#FBF5EA] hover:text-brand-700"
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          {activeTab === "Overview" && <OverviewTab tenant={tenant} />}
          {activeTab === "Personal Info" && (
            <PersonalInfoTab
              tenant={tenant}
              onEdit={() => setEditModal(true)}
              onPrint={() => preview.open({ title: `Tenant File — ${tenant.name}`, kind: "TENANT_FILE_PDF", load: () => paymentsApi.tenantFile(id) })}
            />
          )}
          {activeTab === "Payments" && (
            <PaymentsTab
              tenant={tenant}
              tenantId={id}
              onAdd={() => setPaymentModal({ mode: "add" })}
              onAddOld={() => setPaymentModal({ mode: "add", old: true })}
              onEdit={(p) => setPaymentModal({ mode: "edit", payment: p })}
              onDelete={(p) => setDeletePayment(p)}
            />
          )}
          {activeTab === "Financial Reports" && <FinancialReportsTab tenant={tenant} />}
          {activeTab === "Complaints" && <ComplaintsTab tenantId={id} onNewComplaint={() => setComplaintModal(true)} />}
          {activeTab === "Documents" && (
            <DocumentsTab
              tenant={tenant}
              uploadForm={uploadForm}
              setUploadForm={setUploadForm}
              onUpload={handleUpload}
              formError={formError}
              submitting={submitting}
              onGenerateAgreement={handleGenerateAgreement}
              onDeleteDocument={handleDeleteDocument}
            />
          )}
          {activeTab === "Lease Info" && <LeaseInfoTab tenant={tenant} />}
        </div>
      )}

      <Modal open={editModal} title="Edit Tenant" onClose={() => setEditModal(false)}>
        {tenant && <TenantEditForm tenant={tenant} onSubmit={handleEditSubmit} onCancel={() => setEditModal(false)} submitting={submitting} error={formError} />}
      </Modal>

      <Modal open={!!paymentModal} title={paymentModal?.mode === "add" ? (paymentModal.old ? "Add Old Payment" : "Add Payment") : "Edit Payment"} onClose={() => setPaymentModal(null)}>
        {paymentModal && (
          <PaymentForm
            initial={
              paymentModal.mode === "edit"
                ? {
                    amount: paymentModal.payment.amount,
                    datePaid: paymentModal.payment.datePaid?.slice(0, 10),
                    coverageStart: paymentModal.payment.coverageStart?.slice(0, 10) || "",
                    coverageEnd: paymentModal.payment.coverageEnd?.slice(0, 10) || "",
                    status: paymentModal.payment.status,
                    notes: paymentModal.payment.notes || "",
                  }
                : paymentModal.draft
            }
            mode={paymentModal.mode}
            old={!!paymentModal.old}
            onSubmit={handlePaymentSubmit}
            onCancel={() => setPaymentModal(null)}
            submitting={submitting}
            error={formError}
          />
        )}
      </Modal>

      {pendingPayment && tenant && (
        <ConfirmPaymentSheet
          details={{
            tenant: tenant.name,
            unit: unitLabel(tenant),
            period: pendingPayment.coverageStart && pendingPayment.coverageEnd
              ? periodLabel(pendingPayment.coverageStart, pendingPayment.coverageEnd)
              : "Worked out from the date paid",
            method: pendingPayment.method,
            status: PAYMENT_STATUS_LABEL[pendingPayment.status],
            amount: formatNaira(Number(pendingPayment.amount)),
          }}
          saving={savingPayment}
          error={confirmError}
          onConfirm={handleConfirmPayment}
          onBack={handleEditPendingPayment}
        />
      )}

      <Modal open={complaintModal} title="Log a Complaint" onClose={() => setComplaintModal(false)}>
        <ComplaintForm onSubmit={handleNewComplaint} onCancel={() => setComplaintModal(false)} submitting={submitting} error={formError} />
      </Modal>

      <Modal open={reminderModal} title="Send Rent Reminder" onClose={() => setReminderModal(false)}>
        <p className="mb-3 text-xs text-ink-500">
          This posts a Notice the tenant will see in their dashboard and notification bell — edit the message before sending if needed.
        </p>
        <textarea
          value={reminderText}
          onChange={(e) => setReminderText(e.target.value)}
          rows={5}
          className="mb-4 w-full rounded-xl border border-ink-200 bg-ink-50 px-3.5 py-2.5 text-sm outline-none focus:border-brand-500 focus:bg-white"
        />
        {error && <p className="mb-3 text-sm font-medium text-red-500">{error}</p>}
        <div className="flex gap-3">
          <button onClick={() => setReminderModal(false)} className="flex-1 rounded-xl border border-ink-200 py-2.5 text-sm font-bold text-ink-600 hover:bg-ink-50">Cancel</button>
          <button onClick={handleSendReminder} disabled={submitting} className="flex-1 rounded-xl bg-brand-500 py-2.5 text-sm font-bold text-white hover:bg-brand-600 disabled:opacity-60">
            {submitting ? "Sending…" : "Send Reminder"}
          </button>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!deletePayment}
        title="Delete this payment?"
        body="This will permanently remove this payment record. The action will be recorded in the audit trail."
        confirmLabel="Delete"
        danger
        onConfirm={handleDeletePayment}
        onCancel={() => setDeletePayment(null)}
      />

      <ConfirmDialog
        open={offboardConfirm}
        title="Terminate this lease?"
        body="This will vacate their room and unlink them from it. Their record, payments, and documents are kept."
        confirmLabel="Terminate Lease"
        danger
        onConfirm={handleOffboard}
        onCancel={() => setOffboardConfirm(false)}
      />

      <ConfirmDialog
        open={deleteConfirm}
        title="Delete this tenant?"
        body={`This permanently removes "${tenant?.name}" — use this to correct a registration mistake. Tenants with payment or document history can't be deleted; terminate the lease instead.`}
        confirmLabel="Delete"
        danger
        onConfirm={handleDeleteTenant}
        onCancel={() => setDeleteConfirm(false)}
      />
    </DashboardShell>
  );
}
