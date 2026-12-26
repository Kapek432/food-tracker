import { useEffect, useRef } from "react";
import { formatNumber } from "@/lib/utils";

export function Counter({ value, digits = 0, initial = 0 }: { value: number; digits?: number; initial?: number }) {
  const node = useRef<HTMLSpanElement>(null);
  const current = useRef(initial);
  useEffect(() => {
    const element = node.current;
    if (!element) return;
    const start = current.current;
    if (start === value || !window.requestAnimationFrame || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      current.current = value;
      element.textContent = formatNumber(value, digits);
      return;
    }
    const began = performance.now();
    let frame: number;
    function draw(now: number) {
      const t = Math.min(1, Math.max(0, (now - began) / 550));
      current.current = value + (start - value) * (1 - t) ** 3;
      if (node.current) node.current.textContent = formatNumber(current.current, digits);
      if (t < 1) frame = requestAnimationFrame(draw);
    }
    draw(began);
    return () => cancelAnimationFrame(frame);
  }, [value, digits]);
  return <><span ref={node} aria-hidden /><span className="sr-only">{formatNumber(value, digits)}</span></>;
}
