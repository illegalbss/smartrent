import { useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { LogoMark } from "./SiteLogo";
import DownloadAppButton from "../DownloadAppButton";

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 focus-visible:ring-offset-2 focus-visible:ring-offset-site-deep";

const LINKS = [
  { to: "/features", label: "Features" },
  { to: "/register", label: "Get started" },
  { to: "/login", label: "Log in" },
];

const linkClass = `inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded text-sm text-[#E8DADA] hover:text-gold-400 ${focusRing}`;

// Footer logo: one tap goes home; 5 quick taps (within 3 seconds) open the
// Super Admin login. Nothing on screen hints at this.
const TAPS_NEEDED = 5;
const TAP_WINDOW_MS = 3000;
const HOME_DELAY_MS = 600; // wait this long for another tap before going home

function useLogoTaps() {
  const navigate = useNavigate();
  const taps = useRef({ count: 0, first: 0 });
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  return (e) => {
    // Ctrl/Cmd/Shift-click or middle-click: let the browser open "/" as usual.
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || (e.button !== undefined && e.button !== 0)) return;
    e.preventDefault();
    const now = Date.now();
    const t = taps.current;
    if (!t.count || now - t.first > TAP_WINDOW_MS) {
      t.count = 0;
      t.first = now;
    }
    t.count += 1;
    clearTimeout(timer.current);
    if (t.count >= TAPS_NEEDED) {
      t.count = 0;
      navigate("/admin/login");
      return;
    }
    timer.current = setTimeout(() => {
      t.count = 0;
      navigate("/");
    }, HOME_DELAY_MS);
  };
}

export default function SiteFooter() {
  const onLogoClick = useLogoTaps();
  return (
    <footer className="bg-site-deep text-[#E8DADA]">
      <div className="mx-auto flex max-w-[1200px] flex-wrap justify-between gap-x-12 gap-y-6 px-6 py-10 text-sm">
        <div>
          <div className="flex items-center gap-2.5">
            {/* Home link (see useLogoTaps). touch-manipulation: quick taps on a phone aren't taken as zoom. */}
            <Link
              to="/"
              aria-label="RentaFlow home"
              onClick={onLogoClick}
              className={`-m-2 inline-flex h-11 w-11 touch-manipulation select-none items-center justify-center rounded-[10px] ${focusRing}`}
            >
              <LogoMark size={28} />
            </Link>
            <span className="font-display text-xl font-bold text-white">RentaFlow</span>
          </div>
          <p className="mt-1.5">Rent records for Nigerian landlords.</p>
        </div>

        <nav aria-label="Footer" className="flex flex-wrap items-start gap-x-7">
          {LINKS.map((l) => (
            <Link key={l.label} to={l.to} className={linkClass}>
              {l.label}
            </Link>
          ))}
          <DownloadAppButton className={`${linkClass} gap-2 text-gold-400`} />
        </nav>
      </div>
    </footer>
  );
}
