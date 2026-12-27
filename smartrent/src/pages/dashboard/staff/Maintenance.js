import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FaCheck, FaChevronRight, FaTools } from "react-icons/fa";
import DashboardShell from "../../../components/dashboard/DashboardShell";
import PageHero from "../../../components/dashboard/PageHero";
import { EmptyState, formatDate } from "../../../components/dashboard/UiKit";
import { STAFF_NAV } from "../../../config/navigation";
import { maintenanceApi } from "../../../api/maintenance";
import { unitName } from "../../../utils/unitName";
import useAutoRefresh from "../../../hooks/useAutoRefresh";

const STEPS = [
  { key: "PENDING", label: "Reported", action: "Mark pending" },
  { key: "IN_PROGRESS", label: "Being fixed", action: "Start fixing" },
  { key: "COMPLETED", label: "Fixed", action: "Mark fixed" },
];
const CHIP = {
  PENDING: { label: "Pending", cls: "bg-[#FFF1CC] text-[#6B4E00]" },
  IN_PROGRESS: { label: "Being fixed", cls: "bg-[#F6E7BC] text-brand-700" },
  COMPLETED: { label: "Fixed", cls: "bg-[#E3F2E7] text-[#1F6B3A]" },
};
const FILTERS = [
  { value: "", label: "All" },
  { value: "PENDING", label: "Pending" },
  { value: "IN_PROGRESS", label: "Being fixed" },
  { value: "COMPLETED", label: "Fixed" },
];

// Reported → Being fixed → Fixed
function Progress({ status }) {
  const at = Math.max(0, STEPS.findIndex((s) => s.key === status));
  return (
    <ol className="m-0 mt-4 flex list-none items-start p-0" aria-label={`Progress: ${STEPS[at].label}`}>
      {STEPS.map((s, i) => {
        const done = i <= at;
        return (
          <li key={s.key} className="relative flex flex-1 flex-col items-center text-center">
            {i > 0 && <span className={`absolute right-1/2 top-3 h-0.5 w-full ${i <= at ? "bg-brand-700" : "bg-[#EFE6D6]"}`} aria-hidden="true" />}
            <span
              className={`relative z-[1] flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold ${
                done ? "bg-brand-700 text-gold-300" : "border-2 border-[#EFE6D6] bg-white text-ink-300"
              }`}
            >
              {done ? <FaCheck size={9} aria-hidden="true" /> : i + 1}
            </span>
            <span className={`mt-1 text-[11px] font-semibold ${done ? "text-brand-700" : "text-ink-400"}`}>{s.label}</span>
          </li>
        );
      })}
    </ol>
  );
}

export default function Maintenance() {
  const [requests, setRequests] = useState(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("");
  const [busyId, setBusyId] = useState(null);

  function load() {
    maintenanceApi
      .listForStaff(filter)
      .then((res) => setRequests(res.data))
      .catch((err) => setError(err.message));
  }

  useEffect(load, [filter]);
  useAutoRefresh(load);

  async function handleStatusChange(id, status) {
    setBusyId(id);
    try {
      await maintenanceApi.updateStatus(id, status);
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  const list = requests || [];
  const count = (k) => list.filter((r) => r.status === k).length;

  return (
    <DashboardShell navItems={STAFF_NAV} hideHeading title="Repairs" subtitle="Repair requests from tenants">
      <PageHero
        icon={FaTools}
        eyebrow="Repairs & maintenance"
        title="Repairs"
        subtitle="Problems tenants have reported, and how far each one has got"
        stats={[
          { label: "Pending", value: count("PENDING") },
          { label: "Being fixed", value: count("IN_PROGRESS") },
          { label: "Fixed", value: count("COMPLETED") },
        ]}
      />

      <div className="mb-4 flex flex-wrap gap-1.5 rounded-2xl border border-[#EFE6D6] bg-white p-1.5" role="group" aria-label="Filter repairs">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            onClick={() => setFilter(f.value)}
            aria-pressed={filter === f.value}
            className={`rounded-xl px-3.5 py-2 text-[13px] font-bold transition ${filter === f.value ? "bg-brand-700 text-white" : "text-ink-500 hover:bg-[#FBF5EA] hover:text-brand-700"}`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {error && <div className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-600">{error}</div>}
      {!requests && !error && <p className="text-sm text-site-muted">Loading repairs…</p>}

      {requests && requests.length === 0 && <EmptyState icon={FaTools} title="No repair requests here" body="Problems reported by tenants will show up here." />}

      {list.length > 0 && (
        <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 lg:grid-cols-2">
          {list.map((r, i) => {
            const chip = CHIP[r.status] || CHIP.PENDING;
            const room = r.tenant.room;
            return (
              <li key={r.id} className="anim-rise flex flex-col rounded-[18px] border border-[#EFE6D6] bg-white p-4 sm:p-5" style={{ "--d": `${Math.min(i, 8) * 40}ms` }}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-site-muted">
                    {room ? `${room.property.name} · ${unitName(room.roomNumber, room.unitType === "COMMERCIAL")}` : "No room assigned"}
                  </span>
                  <span className={`ml-auto rounded-full px-2.5 py-0.5 text-[11px] font-bold ${chip.cls}`}>{chip.label}</span>
                </div>
                <h3 className="m-0 mt-1.5 font-display text-lg font-bold leading-tight text-site-text">{r.title}</h3>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-site-muted">
                  <Link to={`/dashboard/staff/tenants/${r.tenant.id}`} className="group inline-flex items-center gap-1 font-semibold text-brand-700 hover:underline">
                    {r.tenant.name} <FaChevronRight size={8} className="transition group-hover:translate-x-0.5" aria-hidden="true" />
                  </Link>
                  <span>· Reported {formatDate(r.createdAt)}</span>
                </div>
                <p className="m-0 mt-2 whitespace-pre-line text-sm text-ink-700">{r.description}</p>
                <Progress status={r.status} />
                <div className="mt-4 grid grid-cols-3 gap-2 border-t border-[#F3ECDF] pt-4">
                  {STEPS.map((s) => (
                    <button
                      key={s.key}
                      onClick={() => handleStatusChange(r.id, s.key)}
                      disabled={r.status === s.key || busyId === r.id}
                      className={`min-h-[40px] rounded-xl border px-2 text-[11px] font-bold transition sm:text-xs ${
                        r.status === s.key
                          ? "cursor-default border-brand-700 bg-brand-700 text-white"
                          : "border-[#E6D6B8] bg-white text-ink-700 hover:border-brand-300 hover:text-brand-700 disabled:opacity-50"
                      }`}
                    >
                      {r.status === s.key ? s.label : s.action}
                    </button>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </DashboardShell>
  );
}
