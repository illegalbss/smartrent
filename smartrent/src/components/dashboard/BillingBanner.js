import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FaArrowRight, FaHourglassHalf, FaLock } from "react-icons/fa";
import { billingApi } from "../../api/billing";
import { useAuth } from "../../context/AuthContext";

// One status check per few minutes, shared by every page.
let cached = null;
let cachedAt = 0;
const TTL = 5 * 60 * 1000;

export function rememberBillingStatus(status) {
  cached = status;
  cachedAt = Date.now();
}

// Shown at the top of landlord/secretary pages when the free trial or paid
// period is close to ending, or has ended (account is then view-only).
export default function BillingBanner() {
  const { user } = useAuth();
  const isStaff = user?.role === "landlord" || user?.role === "secretary";
  const [status, setStatus] = useState(cached);

  useEffect(() => {
    if (!isStaff) return;
    if (cached && Date.now() - cachedAt < TTL) {
      setStatus(cached);
      return;
    }
    let alive = true;
    billingApi
      .status()
      .then((res) => {
        rememberBillingStatus(res.data);
        if (alive) setStatus(res.data);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [isStaff]);

  if (!isStaff || !status) return null;
  const isLandlord = user.role === "landlord";
  const expired = status.state === "EXPIRED";
  const soon = (status.state === "TRIAL" && status.daysLeft <= 7) || (status.state === "ACTIVE" && status.daysLeft <= 5);
  if (!expired && !soon) return null;

  const days = `${status.daysLeft} day${status.daysLeft === 1 ? "" : "s"}`;
  const text = expired
    ? isLandlord
      ? "Your RentaFlow payment is due, so your account is view-only. Pay to add and change records again."
      : "This account is view-only because the landlord's RentaFlow payment is due. Ask the landlord to pay."
    : status.state === "TRIAL"
      ? `Your free trial ends in ${days}.${isLandlord ? " Pay now to avoid interruption." : ""}`
      : `Your RentaFlow plan ends in ${days}.${isLandlord ? " Renew now to avoid interruption." : ""}`;
  const tone = expired ? "bg-[#FBE6E6] text-[#8A1C1C] hover:bg-[#F6D5D5]" : "bg-[#FFF1CC] text-[#6B4E00] hover:bg-[#FBE7A8]";
  const Icon = expired ? FaLock : FaHourglassHalf;

  const body = (
    <>
      <Icon size={15} className="shrink-0" aria-hidden="true" />
      <span className="flex-1">{text}</span>
      {isLandlord && (
        <span className="inline-flex items-center gap-1 font-bold">
          Pay now <FaArrowRight size={11} aria-hidden="true" />
        </span>
      )}
    </>
  );
  const cls = `mb-4 flex items-center gap-3 rounded-xl px-4 py-3.5 text-sm font-medium transition ${tone}`;
  return isLandlord ? (
    <Link to="/dashboard/staff/subscription" className={cls}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}
