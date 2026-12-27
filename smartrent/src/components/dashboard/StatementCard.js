import { Link } from "react-router-dom";

// One card holding a set of key figures, like a statement: a maroon header
// (with an optional "% collected" bar) and a neat grid of figures below.
// figures: [{ icon, label, value, sub, tone, to }]
export default function StatementCard({ eyebrow, title, badge, progress, figures = [], footer, cols = 3, className = "", style }) {
  const lgCols = { 2: "lg:grid-cols-2", 3: "lg:grid-cols-3", 4: "lg:grid-cols-4" }[cols] || "lg:grid-cols-3";
  return (
    <div className={`anim-rise overflow-hidden rounded-[22px] border border-[#EFE6D6] bg-white shadow-[0_10px_30px_rgba(60,10,10,0.06)] ${className}`} style={style}>
      <div className="bg-gradient-to-r from-brand-700 to-[#4A0F0F] px-5 py-4 text-white sm:px-6">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            {eyebrow && <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#F3D9A0]">{eyebrow}</div>}
            <div className="truncate font-display text-lg font-bold">{title}</div>
          </div>
          {badge && <div className="shrink-0 text-right">{badge}</div>}
        </div>
        {progress != null && (
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/15">
            <div className="anim-fill h-full rounded-full bg-gradient-to-r from-gold-300 to-gold-500" style={{ width: `${Math.max(0, Math.min(100, progress))}%` }} />
          </div>
        )}
      </div>
      <dl className={`grid grid-cols-2 ${lgCols}`} style={{ margin: 0, marginRight: -1, marginBottom: -1 }}>
        {figures.map((f) => {
          const body = (
            <>
              <dt className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wide text-ink-400">
                {f.icon && (
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F6E7BC] text-brand-700">
                    <f.icon size={12} aria-hidden="true" />
                  </span>
                )}
                <span className="min-w-0 leading-tight">{f.label}</span>
              </dt>
              <dd className="m-0 mt-2">
                <div className={`break-words font-display text-[17px] font-bold leading-tight text-ink-900 sm:text-xl ${f.tone || ""}`}>{f.value}</div>
                {f.sub && <div className="mt-0.5 truncate text-xs text-ink-500">{f.sub}</div>}
              </dd>
            </>
          );
          const cls = "block h-full min-w-0 px-4 py-4 sm:px-6";
          return (
            <div key={f.label} className="min-w-0 border-b border-r border-[#F3ECDF]">
              {f.to ? (
                <Link to={f.to} className={`${cls} transition hover:bg-[#FBF5EA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-gold-500`}>
                  {body}
                </Link>
              ) : (
                <div className={cls}>{body}</div>
              )}
            </div>
          );
        })}
      </dl>
      {footer && <div className="relative border-t border-[#F3ECDF] px-4 py-3 sm:px-6">{footer}</div>}
    </div>
  );
}
