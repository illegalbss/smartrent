import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  FaArrowLeft,
  FaPlus,
  FaEdit,
  FaTrash,
  FaDoorOpen,
  FaBuilding,
  FaCamera,
  FaUsers,
  FaCommentDots,
  FaTools,
  FaChevronDown,
  FaCheckCircle,
  FaMoneyBillWave,
  FaExclamationTriangle,
  FaChartLine,
} from "react-icons/fa";
import DashboardShell from "../../../components/dashboard/DashboardShell";
import { Card, Badge, EmptyState, Avatar, formatDate, formatNaira, formatNairaCompact } from "../../../components/dashboard/UiKit";
import { IncomeOverviewChart, PaymentStatusChart } from "../../../components/dashboard/FinanceCharts";
import Modal from "../../../components/Modal";
import ConfirmDialog from "../../../components/ConfirmDialog";
import FormField from "../../../components/FormField";
import PageHero from "../../../components/dashboard/PageHero";
import StatementCard from "../../../components/dashboard/StatementCard";
import AuthImage from "../../../components/AuthImage";
import { STAFF_NAV } from "../../../config/navigation";
import { propertiesApi, roomsApi } from "../../../api/properties";
import { tenantsApi } from "../../../api/tenants";
import useAutoRefresh from "../../../hooks/useAutoRefresh";

const FREQUENCY_LABEL = { MONTHLY: "month", QUARTERLY: "quarter", YEARLY: "year" };

function RoomForm({ initial, isCommercial: propertyIsCommercial, onSubmit, onCancel, submitting, error }) {
  const [form, setForm] = useState(() => ({
    unitType: propertyIsCommercial ? "COMMERCIAL" : "RESIDENTIAL",
    ...(initial || { roomNumber: "", rentAmount: "", rentFrequency: propertyIsCommercial ? "MONTHLY" : "YEARLY" }),
  }));
  // Each unit is a residential unit or a store, so one property can be mixed-use.
  const isCommercial = form.unitType === "COMMERCIAL";

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(form);
      }}
    >
      <div className="mb-4">
        <span className="mb-1.5 block text-sm font-semibold text-ink-700">Type of unit</span>
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Type of unit">
          {[
            ["RESIDENTIAL", "Residential unit", "Flat, room or apartment"],
            ["COMMERCIAL", "Store / shop", "Rented to a business"],
          ].map(([value, label, sub]) => (
            <button
              type="button"
              key={value}
              aria-pressed={form.unitType === value}
              onClick={() => setForm((f) => ({ ...f, unitType: value }))}
              className={`rounded-xl border px-3 py-2.5 text-left transition ${
                form.unitType === value ? "border-brand-500 bg-brand-50" : "border-ink-200 hover:border-brand-300"
              }`}
            >
              <span className={`block text-sm font-bold ${form.unitType === value ? "text-brand-700" : "text-ink-800"}`}>{label}</span>
              <span className="block text-xs text-ink-400">{sub}</span>
            </button>
          ))}
        </div>
      </div>
      <FormField
        label={isCommercial ? "Unit / Shop Number" : "Room / Apartment Number"}
        name="roomNumber"
        placeholder={isCommercial ? "e.g. Shop 1" : "e.g. A1"}
        value={form.roomNumber}
        onChange={(e) => setForm((f) => ({ ...f, roomNumber: e.target.value }))}
        required
      />
      <FormField
        label={`Rent Amount (₦ per ${FREQUENCY_LABEL[form.rentFrequency]})`}
        name="rentAmount"
        type="number"
        placeholder="e.g. 500000"
        value={form.rentAmount}
        onChange={(e) => setForm((f) => ({ ...f, rentAmount: e.target.value }))}
        required
      />
      {isCommercial && (
        <div className="mb-4">
          <label className="mb-1.5 block text-sm font-semibold text-ink-700">Rent Frequency</label>
          <div className="grid grid-cols-3 gap-2">
            {["MONTHLY", "QUARTERLY", "YEARLY"].map((freq) => (
              <button
                type="button"
                key={freq}
                onClick={() => setForm((f) => ({ ...f, rentFrequency: freq }))}
                className={`rounded-xl border py-2 text-xs font-bold transition ${
                  form.rentFrequency === freq ? "border-brand-500 bg-brand-50 text-brand-700" : "border-ink-200 text-ink-500 hover:border-brand-300"
                }`}
              >
                {freq === "MONTHLY" ? "Monthly" : freq === "QUARTERLY" ? "Quarterly" : "Yearly"}
              </button>
            ))}
          </div>
        </div>
      )}
      {error && <p className="mb-4 text-sm font-medium text-red-500">{error}</p>}
      <div className="flex gap-3">
        <button
          type="button"
          onClick={onCancel}
          className="flex-1 rounded-xl border border-ink-200 py-2.5 text-sm font-bold text-ink-600 transition hover:bg-ink-50"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="flex-1 rounded-xl bg-brand-500 py-2.5 text-sm font-bold text-white transition hover:bg-brand-600 disabled:opacity-60"
        >
          {submitting ? "Saving…" : "Save"}
        </button>
      </div>
    </form>
  );
}

function PropertyEditForm({ initial, onSubmit, onCancel, submitting, error }) {
  const [form, setForm] = useState({ name: initial.name, address: initial.address, ownershipType: initial.ownershipType });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(form);
      }}
    >
      <FormField label="Property Name" name="name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} required />
      <FormField label="Address" name="address" value={form.address} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} required />
      <div className="mb-4">
        <label className="mb-1.5 block text-sm font-semibold text-ink-700">Ownership Type</label>
        <div className="grid grid-cols-2 gap-2.5">
          {["PERSONAL", "ORGANIZATION"].map((type) => (
            <button
              type="button"
              key={type}
              onClick={() => setForm((f) => ({ ...f, ownershipType: type }))}
              className={`rounded-xl border py-2.5 text-sm font-semibold transition ${
                form.ownershipType === type ? "border-brand-500 bg-brand-50 text-brand-700" : "border-ink-200 bg-white text-ink-500 hover:border-brand-300"
              }`}
            >
              {type === "PERSONAL" ? "Personal" : "Organization"}
            </button>
          ))}
        </div>
      </div>
      {error && <p className="mb-4 text-sm font-medium text-red-500">{error}</p>}
      <div className="flex gap-3">
        <button type="button" onClick={onCancel} className="flex-1 rounded-xl border border-ink-200 py-2.5 text-sm font-bold text-ink-600 transition hover:bg-ink-50">
          Cancel
        </button>
        <button type="submit" disabled={submitting} className="flex-1 rounded-xl bg-brand-500 py-2.5 text-sm font-bold text-white transition hover:bg-brand-600 disabled:opacity-60">
          {submitting ? "Saving…" : "Save"}
        </button>
      </div>
    </form>
  );
}

const TENANT_STATUS_TONE = { PAID: "green", PARTIAL: "amber", OWING: "red", NO_PAYMENTS: "ink" };
const TENANT_STATUS_LABEL = { PAID: "Paid", PARTIAL: "Partial", OWING: "Owing", NO_PAYMENTS: "No payments" };

export default function PropertyDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [property, setProperty] = useState(null);
  const [tenants, setTenants] = useState(null);
  const [error, setError] = useState("");
  const [modal, setModal] = useState(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [photoUploading, setPhotoUploading] = useState(false);

  // "Add store" from the Stores page lands here with ?add=store.
  useEffect(() => {
    if (searchParams.get("add") === "store") {
      setModal({ mode: "add", unitType: "COMMERCIAL" });
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [editPropertyModal, setEditPropertyModal] = useState(false);
  const [deletePropertyConfirm, setDeletePropertyConfirm] = useState(false);
  const [roomSearch, setRoomSearch] = useState("");
  const [roomStatusFilter, setRoomStatusFilter] = useState("ALL");
  const [roomVisibleCount, setRoomVisibleCount] = useState(24);
  const settingsRef = useRef(null);

  function load() {
    propertiesApi
      .get(id)
      .then((res) => setProperty(res.data))
      .catch((err) => setError(err.message));
    tenantsApi
      .list({ propertyId: id, limit: 100 })
      .then((res) => setTenants(res.data))
      .catch(() => {});
  }

  useEffect(load, [id]);
  useAutoRefresh(load);

  useEffect(() => {
    function handleClickOutside(e) {
      if (settingsRef.current && !settingsRef.current.contains(e.target)) setSettingsOpen(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  async function handlePhotoUpload(e) {
    const file = e.target.files[0];
    if (!file) return;
    setPhotoUploading(true);
    setError("");
    try {
      await propertiesApi.uploadPhoto(id, file);
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setPhotoUploading(false);
      e.target.value = "";
    }
  }

  async function handleSubmit(form) {
    setSubmitting(true);
    setFormError("");
    try {
      const payload = { roomNumber: form.roomNumber, rentAmount: Number(form.rentAmount), rentFrequency: form.rentFrequency, unitType: form.unitType };
      if (modal.mode === "add") {
        await roomsApi.create(id, payload);
      } else {
        await roomsApi.update(modal.room.id, payload);
      }
      setModal(null);
      load();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete() {
    try {
      await roomsApi.remove(deleteTarget.id);
      setDeleteTarget(null);
      load();
    } catch (err) {
      setError(err.message);
      setDeleteTarget(null);
    }
  }

  async function handleEditProperty(form) {
    setSubmitting(true);
    setFormError("");
    try {
      await propertiesApi.update(id, form);
      setEditPropertyModal(false);
      load();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteProperty() {
    try {
      await propertiesApi.remove(id);
      navigate("/dashboard/staff/properties");
    } catch (err) {
      setError(err.message);
      setDeletePropertyConfirm(false);
    }
  }

  const stats = property?.stats;
  const isCommercial = property?.propertyType === "COMMERCIAL";
  const roomWord = isCommercial ? "Unit" : "Room";
  const roomWordPlural = isCommercial ? "Units" : "Rooms";
  const occupantWord = isCommercial ? "Shop Owner" : "Tenant";
  const totalRentExpected = stats?.annualRentExpected || 0;
  const collectionRate =
    stats && stats.totalCollected + stats.totalOwing > 0
      ? Math.round((stats.totalCollected / (stats.totalCollected + stats.totalOwing)) * 1000) / 10
      : 0;

  const visibleRooms = (property?.rooms || []).filter((room) => {
    if (roomStatusFilter !== "ALL" && room.status !== roomStatusFilter) return false;
    const q = roomSearch.trim().toLowerCase();
    if (!q) return true;
    const tenant = room.tenants?.[0];
    return room.roomNumber.toLowerCase().includes(q) || (tenant && tenant.name.toLowerCase().includes(q));
  });

  return (
    <DashboardShell navItems={STAFF_NAV} hideHeading title={property?.name || "Property"} subtitle={property?.address}>
      <button
        onClick={() => navigate("/dashboard/staff/properties")}
        className="mb-3 inline-flex min-h-[40px] items-center gap-1.5 text-sm font-semibold text-ink-500 hover:text-brand-600"
      >
        <FaArrowLeft size={12} /> Back to Properties
      </button>

      {error && <div className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-600">{error}</div>}

      {property && (
        <>
          <PageHero
            image={property.hasPhoto ? (
                <AuthImage src={propertiesApi.photoUrl(property.id)} alt="" className="h-full w-full object-cover" fallback={<span className="flex h-full w-full items-center justify-center text-brand-700"><FaBuilding size={18} /></span>} />
              ) : (
                <span className="flex h-full w-full items-center justify-center text-brand-700"><FaBuilding size={18} aria-hidden="true" /></span>
              )}
            eyebrow={[isCommercial ? "Store" : "Residential", property.ownershipType === "ORGANIZATION" ? "Organization" : "Personal"].join(" · ")}
            title={property.name}
            subtitle={`${property.address} · ID ${property.id.slice(0, 8).toUpperCase()}`}
          />
            <div className="relative mb-4 sm:flex sm:justify-end" ref={settingsRef}>
              <button
                onClick={() => setSettingsOpen((o) => !o)}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#E6D8BF] bg-white px-4 text-sm font-bold text-brand-700 transition hover:bg-[#FBF3E2] sm:w-auto"
              >
                Property settings <FaChevronDown size={11} aria-hidden="true" />
              </button>
              {settingsOpen && (
                <div className="absolute left-0 right-0 top-12 z-20 sm:left-auto sm:w-52 rounded-xl border border-ink-100 bg-white py-1.5 shadow-soft">
                  <button
                    onClick={() => {
                      setSettingsOpen(false);
                      setEditPropertyModal(true);
                    }}
                    className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm font-semibold text-ink-700 hover:bg-ink-50"
                  >
                    <FaEdit size={12} /> Edit Property
                  </button>
                  <button
                    onClick={() => {
                      setSettingsOpen(false);
                      setDeletePropertyConfirm(true);
                    }}
                    className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm font-semibold text-red-600 hover:bg-red-50"
                  >
                    <FaTrash size={12} /> Delete Property
                  </button>
                </div>
              )}
            </div>


          {/* Cover photo */}
          <div className="mb-5 overflow-hidden rounded-[18px] border border-[#EFE6D6] bg-white">
            <div className="flex h-40 items-center justify-center bg-site-cream sm:h-56">
              {property.hasPhoto ? (
                <AuthImage
                  src={propertiesApi.photoUrl(property.id)}
                  alt={property.name}
                  className="h-full w-full object-cover"
                  fallback={<FaBuilding size={36} className="text-ink-300" />}
                />
              ) : (
                <FaBuilding size={36} className="text-ink-300" />
              )}
            </div>
            <label className="flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 border-t border-[#F3ECDF] text-xs font-bold text-brand-700 hover:bg-[#FBF3E2]">
              <FaCamera size={11} aria-hidden="true" /> {photoUploading ? "Uploading…" : property.hasPhoto ? "Change photo" : "Upload property photo"}
              <input type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} disabled={photoUploading} />
            </label>
          </div>

          {/* Rooms and people, then money: one statement card each. */}
          <StatementCard
            className="mb-5"
            eyebrow="This property"
            title={`${roomWordPlural} & ${occupantWord.toLowerCase()}s`}
            progress={stats.totalRooms ? Math.round((stats.occupiedRooms / stats.totalRooms) * 100) : 0}
            badge={<div><div className="font-display text-xl font-bold leading-none">{stats.totalRooms ? Math.round((stats.occupiedRooms / stats.totalRooms) * 100) : 0}%</div><div className="mt-0.5 text-[11px] text-[#F3D9A0]">occupied</div></div>}
            figures={[
              { icon: FaDoorOpen, label: `Total ${roomWordPlural.toLowerCase()}`, value: stats.totalRooms },
              { icon: FaCheckCircle, label: "Occupied", value: stats.occupiedRooms, tone: "text-[#1F6B3A]" },
              { icon: FaDoorOpen, label: "Vacant", value: stats.vacantRooms, tone: stats.vacantRooms ? "text-[#8A5A00]" : "" },
              { icon: FaUsers, label: `${occupantWord}s`, value: stats.tenantCount },
              { icon: FaCommentDots, label: "Messages", value: stats.openComplaints, sub: stats.openComplaints > 0 ? "Waiting for reply" : "All clear", to: "/dashboard/staff/complaints", tone: stats.openComplaints ? "text-[#8A1C1C]" : "" },
              { icon: FaTools, label: "Repairs", value: stats.pendingMaintenance, sub: stats.pendingMaintenance > 0 ? "Pending" : "All clear", to: "/dashboard/staff/maintenance", tone: stats.pendingMaintenance ? "text-[#8A1C1C]" : "" },
            ]}
          />

          <StatementCard
            className="mb-5"
            eyebrow="Money"
            title="Rent account"
            cols={4}
            progress={collectionRate}
            badge={<div><div className="font-display text-xl font-bold leading-none">{collectionRate}%</div><div className="mt-0.5 text-[11px] text-[#F3D9A0]">collected</div></div>}
            figures={[
              { icon: FaMoneyBillWave, label: "Rent expected", value: formatNairaCompact(totalRentExpected), sub: "per year" },
              { icon: FaCheckCircle, label: "Collected", value: formatNairaCompact(stats.totalCollected), tone: "text-[#1F6B3A]" },
              { icon: FaExclamationTriangle, label: "Still owing", value: formatNairaCompact(stats.totalOwing), tone: stats.totalOwing ? "text-[#8A1C1C]" : "" },
              { icon: FaChartLine, label: "This month", value: formatNairaCompact(stats.collectedThisMonth) },
            ]}
          />

          <div className="mb-5 grid grid-cols-1 gap-6 lg:grid-cols-3">
            <IncomeOverviewChart series={stats.monthlySeries} />
            <PaymentStatusChart byStatus={stats.byStatus} />
          </div>

          {/* Recent Payments */}
          <Card title="Recent Payments" className="mb-5">
            {stats.recentPayments.length === 0 ? (
              <p className="text-sm text-ink-400">No payments recorded yet for this property.</p>
            ) : (
              <div className="space-y-1">
                {stats.recentPayments.map((p) => (
                  <div key={p.id} className="flex items-center justify-between rounded-lg px-2 py-2.5 hover:bg-ink-50">
                    <div className="flex items-center gap-3">
                      <Avatar entity={{ name: p.tenantName, hasPhoto: p.tenantHasPhoto }} photoSrc={tenantsApi.photoUrl(p.tenantId)} size="h-9 w-9 text-xs" />
                      <div>
                        <div className="text-sm font-semibold text-ink-800">{p.tenantName}</div>
                        <div className="text-xs text-ink-400">{formatDate(p.datePaid)} · {p.source === "PAYSTACK" ? "Paystack" : "Manual"}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-ink-900">{formatNaira(p.amount)}</span>
                      {p.status === "PAID" && <FaCheckCircle className="text-green-500" size={14} />}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Tenant table */}
          <Card
            title={`${occupantWord}s in ${property.name}`}
            action={
              <Link to={`/dashboard/staff/properties/${property.id}/tenants`} className="text-xs font-bold text-brand-600 hover:text-brand-700">
                View All {occupantWord}s
              </Link>
            }
            className="mb-5"
          >
            {!tenants || tenants.length === 0 ? (
              <p className="text-sm text-ink-400">No {occupantWord.toLowerCase()}s assigned to this property yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="stack-sm w-full sm:min-w-[720px] text-left text-sm">
                  <thead className="border-b border-ink-100 text-[11px] font-bold uppercase tracking-wide text-ink-400">
                    <tr>
                      <th className="whitespace-nowrap py-2.5 pr-4">{occupantWord}</th>
                      <th className="whitespace-nowrap py-2.5 pr-4">{roomWord}</th>
                      <th className="whitespace-nowrap py-2.5 pr-4">Status</th>
                      <th className="whitespace-nowrap py-2.5 pr-4">Next Due</th>
                      <th className="whitespace-nowrap py-2.5 pr-4 text-right">Outstanding</th>
                      <th className="py-2.5"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink-100">
                    {tenants.map((t) => (
                      <tr key={t.id} className="align-middle hover:bg-ink-50/60">
                        <td className="py-3 pr-4">
                          <div className="flex items-center gap-3">
                            <Avatar entity={t} photoSrc={tenantsApi.photoUrl(t.id)} size="h-9 w-9 text-xs" />
                            <div className="min-w-0">
                              <div className="max-w-[240px] truncate font-semibold text-ink-800" title={t.name}>{t.name}</div>
                              <div className="text-xs text-ink-400">{t.phone || "No phone"}</div>
                            </div>
                          </div>
                        </td>
                        <td className="whitespace-nowrap py-3 pr-4 font-medium text-ink-700">{t.room?.roomNumber || "—"}</td>
                        <td className="py-3 pr-4">
                          <Badge tone={TENANT_STATUS_TONE[t.lastPaymentStatus || "NO_PAYMENTS"]}>
                            {TENANT_STATUS_LABEL[t.lastPaymentStatus || "NO_PAYMENTS"]}
                          </Badge>
                        </td>
                        <td className="whitespace-nowrap py-3 pr-4">
                          <div className="text-ink-700">{t.nextDueDate ? formatDate(t.nextDueDate) : "—"}</div>
                          {t.isOverdue && <div className="text-xs font-semibold text-red-600">Overdue</div>}
                        </td>
                        <td className="whitespace-nowrap py-3 pr-4 text-right">
                          <span className={`font-semibold ${t.outstanding > 0 ? "text-red-600" : "text-green-600"}`}>{formatNaira(t.outstanding)}</span>
                        </td>
                        <td className="whitespace-nowrap py-3 text-right">
                          <Link
                            to={`/dashboard/staff/tenants/${t.id}`}
                            className="inline-block rounded-lg border border-ink-200 px-3 py-1.5 text-xs font-bold text-ink-600 hover:border-brand-300 hover:text-brand-600"
                          >
                            View
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {/* Recent Complaints */}
          <Card title="Recent Complaints" className="mb-5">
            {stats.recentComplaints.length === 0 ? (
              <p className="text-sm text-ink-400">No complaints raised for this property.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="stack-sm w-full sm:min-w-[560px] text-left text-sm">
                  <thead className="border-b border-ink-100 text-xs font-bold uppercase text-ink-400">
                    <tr>
                      <th className="py-2 pr-4">Complaint</th>
                      <th className="py-2 pr-4">{occupantWord}</th>
                      <th className="py-2 pr-4">Status</th>
                      <th className="py-2 pr-4">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink-100">
                    {stats.recentComplaints.map((c) => (
                      <tr key={c.id}>
                        <td className="max-w-xs truncate py-2.5 pr-4 text-ink-700">{c.message}</td>
                        <td className="py-2.5 pr-4 font-semibold text-ink-800">{c.tenantName}</td>
                        <td className="py-2.5 pr-4">
                          <Badge tone={c.status === "OPEN" ? "amber" : "green"}>{c.status === "OPEN" ? "Open" : "Resolved"}</Badge>
                        </td>
                        <td className="py-2.5 pr-4 text-ink-500">{formatDate(c.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {/* Rooms/Units management — searchable/filterable so properties with 50+ rooms stay usable */}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-ink-900">{roomWordPlural} ({property.rooms.length})</h2>
            <button
              onClick={() => setModal({ mode: "add" })}
              className="inline-flex items-center gap-2 rounded-xl bg-brand-500 px-4 py-2.5 text-sm font-bold text-white shadow-card transition hover:bg-brand-600"
            >
              <FaPlus size={12} /> Add {roomWord}
            </button>
          </div>

          {property.rooms.length === 0 && (
            <EmptyState
              icon={FaDoorOpen}
              title={`No ${roomWordPlural.toLowerCase()} yet`}
              body={`Add ${roomWordPlural.toLowerCase()} to this property to start assigning ${occupantWord.toLowerCase()}s.`}
            />
          )}

          {property.rooms.length > 0 && (
            <>
              {property.rooms.length > 8 && (
                <div className="mb-4 flex flex-wrap gap-2">
                  <div className="relative min-w-[200px] flex-1">
                    <FaDoorOpen size={12} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-400" />
                    <input
                      value={roomSearch}
                      onChange={(e) => setRoomSearch(e.target.value)}
                      placeholder={`Search ${roomWordPlural.toLowerCase()} by number or ${occupantWord.toLowerCase()}…`}
                      className="w-full rounded-xl border border-ink-200 bg-white py-2.5 pl-9 pr-3.5 text-sm text-ink-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                    />
                  </div>
                  <select
                    value={roomStatusFilter}
                    onChange={(e) => setRoomStatusFilter(e.target.value)}
                    className="rounded-xl border border-ink-200 bg-white px-3 py-2.5 text-sm font-semibold text-ink-700 outline-none focus:border-brand-500"
                  >
                    <option value="ALL">All {roomWordPlural}</option>
                    <option value="OCCUPIED">Occupied Only</option>
                    <option value="VACANT">Vacant Only</option>
                  </select>
                </div>
              )}
            </>
          )}

          {property.rooms.length > 0 && visibleRooms.length === 0 && (
            <EmptyState icon={FaDoorOpen} title={`No ${roomWordPlural.toLowerCase()} match your search`} />
          )}

          {visibleRooms.length > 0 && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {visibleRooms.slice(0, roomVisibleCount).map((room) => {
                const tenant = room.tenants?.[0];
                return (
                  <Card key={room.id}>
                    <div className="flex items-start justify-between">
                      <h3 className="text-base font-bold text-ink-900">{roomWord} {room.roomNumber}</h3>
                      <Badge tone={room.status === "OCCUPIED" ? "green" : "amber"}>
                        {room.status === "OCCUPIED" ? "Occupied" : "Vacant"}
                      </Badge>
                    </div>
                    <p className="mt-1.5 text-sm text-ink-500">{formatNaira(room.rentAmount)} / {FREQUENCY_LABEL[room.rentFrequency || "YEARLY"]}</p>
                    {tenant && (
                      <Link
                        to={`/dashboard/staff/tenants/${tenant.id}`}
                        className="mt-3 block rounded-lg bg-ink-50 px-3 py-2 text-sm font-semibold text-ink-700 hover:bg-brand-50 hover:text-brand-700"
                      >
                        {tenant.name}
                      </Link>
                    )}
                    <div className="mt-4 flex gap-2 border-t border-ink-100 pt-4">
                      <button
                        onClick={() => setModal({ mode: "edit", room })}
                        className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-ink-200 py-2 text-xs font-bold text-ink-600 hover:bg-ink-50"
                      >
                        <FaEdit size={11} /> Edit
                      </button>
                      <button
                        onClick={() => setDeleteTarget(room)}
                        className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-red-200 py-2 text-xs font-bold text-red-600 hover:bg-red-50"
                      >
                        <FaTrash size={11} /> Delete
                      </button>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}

          {visibleRooms.length > roomVisibleCount && (
            <div className="mt-4 flex justify-center">
              <button
                onClick={() => setRoomVisibleCount((c) => c + 24)}
                className="rounded-xl border border-ink-200 bg-white px-5 py-2.5 text-sm font-bold text-ink-600 hover:border-brand-300 hover:text-brand-600"
              >
                Show More {roomWordPlural} ({visibleRooms.length - roomVisibleCount} remaining)
              </button>
            </div>
          )}
        </>
      )}

      <Modal open={!!modal} title={modal?.mode === "add" ? `Add ${roomWord}` : `Edit ${roomWord}`} onClose={() => setModal(null)}>
        {modal && (
          <RoomForm
            initial={
              modal.mode === "edit"
                ? { roomNumber: modal.room.roomNumber, rentAmount: modal.room.rentAmount, rentFrequency: modal.room.rentFrequency || "YEARLY", unitType: modal.room.unitType || "RESIDENTIAL" }
                : modal.unitType === "COMMERCIAL"
                  ? { roomNumber: "", rentAmount: "", rentFrequency: "MONTHLY", unitType: "COMMERCIAL" }
                  : undefined
            }
            isCommercial={isCommercial}
            onSubmit={handleSubmit}
            onCancel={() => setModal(null)}
            submitting={submitting}
            error={formError}
          />
        )}
      </Modal>

      <Modal open={editPropertyModal} title="Edit Property" onClose={() => setEditPropertyModal(false)}>
        {property && (
          <PropertyEditForm
            initial={property}
            onSubmit={handleEditProperty}
            onCancel={() => setEditPropertyModal(false)}
            submitting={submitting}
            error={formError}
          />
        )}
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete this room?"
        body={`This will permanently delete Room ${deleteTarget?.roomNumber}. Occupied rooms cannot be deleted.`}
        confirmLabel="Delete"
        danger
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmDialog
        open={deletePropertyConfirm}
        title="Delete this property?"
        body={`This will permanently delete "${property?.name}". Properties with occupied rooms cannot be deleted.`}
        confirmLabel="Delete"
        danger
        onConfirm={handleDeleteProperty}
        onCancel={() => setDeletePropertyConfirm(false)}
      />
    </DashboardShell>
  );
}
