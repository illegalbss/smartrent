import { useEffect, useRef, useState } from "react";

const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// Animates a number from its previous value (0 the first time) to `target`
// with an ease-out curve. Devices set to reduce motion get the final number
// straight away.
export function useCountUp(target, { duration = 900, delay = 0 } = {}) {
  const end = Number.isFinite(Number(target)) ? Number(target) : 0;
  const [value, setValue] = useState(() => (prefersReducedMotion() ? end : 0));
  const fromRef = useRef(prefersReducedMotion() ? end : 0);

  useEffect(() => {
    if (prefersReducedMotion() || duration <= 0) {
      fromRef.current = end;
      setValue(end);
      return undefined;
    }
    const from = fromRef.current;
    let frame;
    let start;
    const timer = setTimeout(() => {
      const step = (now) => {
        if (start === undefined) start = now;
        const t = Math.min((now - start) / duration, 1);
        const eased = 1 - Math.pow(1 - t, 3);
        const current = from + (end - from) * eased;
        setValue(current);
        fromRef.current = current;
        if (t < 1) frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    }, delay);
    return () => {
      clearTimeout(timer);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [end, duration, delay]);

  return value;
}

// <CountUp value={1500000} format={formatNairaCompact} />
export function CountUp({ value, format = (n) => Math.round(n).toLocaleString("en-NG"), duration, delay }) {
  const current = useCountUp(value, { duration, delay });
  return <>{format(current)}</>;
}
