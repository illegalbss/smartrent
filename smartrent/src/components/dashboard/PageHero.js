// Maroon page header used across the dashboards: icon, title, one line of
// help, optional figures and an optional main button.
export default function PageHero({ icon: Icon, image, eyebrow, title, subtitle, stats = [], action }) {
  return (
    <div className="anim-rise relative mb-5 overflow-hidden rounded-[22px] bg-gradient-to-br from-brand-700 via-[#6E1F1F] to-[#3E0B0B] px-5 py-5 text-white shadow-[0_10px_30px_rgba(60,10,10,0.16)] sm:px-7" style={{ "--d": "0ms" }}>
      <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-gold-500/15" aria-hidden="true" />
      <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          {image ? (
            <span className="mt-0.5 h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-gold-500 ring-2 ring-gold-500/60">{image}</span>
          ) : Icon && (
            <span className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gold-500 text-brand-700">
              <Icon size={18} aria-hidden="true" />
            </span>
          )}
          <div className="min-w-0">
            {eyebrow && <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#F3D9A0]">{eyebrow}</div>}
            <h1 className="m-0 font-display text-[22px] font-bold leading-tight sm:text-[26px]">{title}</h1>
            {subtitle && <p className="m-0 mt-0.5 text-[13px] text-[#EBD9D9]">{subtitle}</p>}
          </div>
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      {stats.length > 0 && (
        <div className={`relative mt-4 grid gap-2 ${stats.length >= 3 ? "grid-cols-3" : "grid-cols-2"}`}>
          {stats.map((s) => (
            <div key={s.label} className="min-w-0 rounded-xl bg-white/10 px-3 py-2.5 ring-1 ring-white/15">
              <div className="truncate font-display text-lg font-bold leading-tight sm:text-xl">{s.value}</div>
              <div className="text-[11px] leading-tight text-[#F3D9A0]">{s.label}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// Gold button that sits on the maroon header.
export const heroButton =
  "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-gold-500 px-5 text-sm font-bold text-brand-700 shadow-sm transition hover:bg-gold-400 motion-safe:hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white";
