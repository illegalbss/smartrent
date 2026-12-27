import { useEffect, useState } from "react";
import { FaBullhorn, FaExclamationTriangle, FaInfoCircle, FaSignOutAlt } from "react-icons/fa";
import DashboardShell from "../../../components/dashboard/DashboardShell";
import PageHero from "../../../components/dashboard/PageHero";
import { EmptyState, formatDate } from "../../../components/dashboard/UiKit";
import { TENANT_NAV } from "../../../config/navigation";
import { noticesApi } from "../../../api/notices";
import useAutoRefresh from "../../../hooks/useAutoRefresh";

const KIND = {
  INFO: { label: "Notice", icon: FaInfoCircle, bar: "bg-gold-500", chip: "bg-[#F6E7BC] text-brand-700" },
  WARNING: { label: "Reminder", icon: FaExclamationTriangle, bar: "bg-[#D97706]", chip: "bg-[#FFF1CC] text-[#6B4E00]" },
  VACATE_NOTICE: { label: "Notice to vacate", icon: FaSignOutAlt, bar: "bg-[#8A1C1C]", chip: "bg-[#FBE6E6] text-[#8A1C1C]" },
};
const isNew = (d) => Date.now() - new Date(d).getTime() < 7 * 86400000;

export default function TenantNotices() {
  const [notices, setNotices] = useState(null);
  const [error, setError] = useState("");

  function load() {
    noticesApi
      .listOwn()
      .then((res) => setNotices(res.data))
      .catch((err) => setError(err.message));
  }
  useEffect(load, []);
  useAutoRefresh(load);

  const list = notices || [];
  const fresh = list.filter((n) => isNew(n.createdAt)).length;

  return (
    <DashboardShell navItems={TENANT_NAV} hideHeading title="Notices" subtitle="Announcements from your landlord">
      <PageHero
        icon={FaBullhorn}
        eyebrow="From your landlord"
        title="Notices"
        subtitle="Announcements, reminders and important notices"
        stats={[
          { label: "All notices", value: list.length },
          { label: "This week", value: fresh },
        ]}
      />

      {error && <div className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-600">{error}</div>}
      {!notices && !error && <p className="text-sm text-site-muted">Loading notices…</p>}

      {notices && notices.length === 0 && (
        <EmptyState icon={FaBullhorn} title="No notices yet" body="Announcements from your landlord or secretary will appear here." />
      )}

      {list.length > 0 && (
        <ul className="m-0 list-none space-y-3 p-0">
          {list.map((n, i) => {
            const k = KIND[n.severity] || KIND.INFO;
            return (
              <li
                key={n.id}
                className="anim-rise relative overflow-hidden rounded-[18px] border border-[#EFE6D6] bg-white p-4 pl-5 sm:p-5 sm:pl-6"
                style={{ "--d": `${Math.min(i, 8) * 50}ms` }}
              >
                <span className={`absolute inset-y-0 left-0 w-1.5 ${k.bar}`} aria-hidden="true" />
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${k.chip}`}>
                    <k.icon size={10} aria-hidden="true" /> {k.label}
                  </span>
                  {isNew(n.createdAt) && <span className="rounded-full bg-brand-700 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">New</span>}
                  <span className="ml-auto text-xs text-site-muted">{formatDate(n.createdAt)}</span>
                </div>
                <h3 className="m-0 mt-2 font-display text-lg font-bold text-site-text">{n.title}</h3>
                <p className="m-0 mt-1.5 whitespace-pre-line text-sm leading-relaxed text-ink-700">{n.message}</p>
              </li>
            );
          })}
        </ul>
      )}
    </DashboardShell>
  );
}
