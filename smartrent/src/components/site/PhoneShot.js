import Reveal from "./Reveal";

// A real RentaFlow screenshot inside a plain phone outline, for the public
// pages. It slides in from `side` ("left", "right" or "up") when scrolled into
// view. `spots` draws a soft gold pulse over parts of the screenshot worth
// pointing at, placed in percent of the image: { left, top, width, height, round }.
// All motion is skipped when the device asks for reduced motion (index.css).
export default function PhoneShot({ src, alt, width, height, eager = false, side = "up", spots = [], delay = 0, className = "" }) {
  return (
    <Reveal as="figure" delay={delay} className={`reveal-${side} m-0 ${className}`}>
      <div className="relative overflow-hidden rounded-[30px] border-[7px] border-[#2B1B1B] bg-white shadow-[0_18px_40px_rgba(60,10,10,0.16)]">
        <img
          src={src}
          alt={alt}
          width={width}
          height={height}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          className="block h-auto w-full"
        />
        {spots.map((s, i) => (
          <span
            key={i}
            aria-hidden="true"
            className="phone-spot"
            style={{
              left: `${s.left}%`,
              top: `${s.top}%`,
              width: `${s.width}%`,
              height: `${s.height}%`,
              borderRadius: s.round || "12px",
              "--d": `${900 + i * 400}ms`,
            }}
          />
        ))}
      </div>
      <figcaption className="mt-2.5 text-center text-xs text-site-muted">Sample data</figcaption>
    </Reveal>
  );
}
