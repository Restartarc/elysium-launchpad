import { useEffect, useRef } from "react";

/** Background light: slow ember ribbons on near-black, drawn small and scaled up (cheap, soft).
 *  Pauses when the tab is hidden; draws one still frame when reduced motion is preferred. */
export function Wave() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    const ctx = c.getContext("2d")!;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0, t0 = performance.now();
    const W = 320, H = 200;
    c.width = W; c.height = H;
    const ribbons = [
      { y: 0.62, amp: 0.10, len: 1.3, speed: 0.05, width: 0.11, color: [255, 106, 26], alpha: 0.22 },
      { y: 0.70, amp: 0.07, len: 0.9, speed: -0.035, width: 0.06, color: [255, 143, 77], alpha: 0.16 },
      { y: 0.48, amp: 0.13, len: 0.7, speed: 0.025, width: 0.16, color: [140, 50, 10], alpha: 0.20 },
    ];
    const draw = (now: number) => {
      const t = (now - t0) / 1000;
      ctx.clearRect(0, 0, W, H);
      ctx.globalCompositeOperation = "lighter";
      for (const r of ribbons) {
        for (let pass = 0; pass < 3; pass++) {
          const w = r.width * H * (1 + pass * 0.9);
          ctx.beginPath();
          for (let x = 0; x <= W; x += 4) {
            const u = x / W;
            const y = (r.y + Math.sin(u * Math.PI * 2 * r.len + t * r.speed * 6) * r.amp + Math.sin(u * 9 + t * 0.3) * 0.01) * H;
            x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
          }
          ctx.lineWidth = w;
          ctx.strokeStyle = `rgba(${r.color.join(",")},${r.alpha / (pass * 1.8 + 1)})`;
          ctx.stroke();
        }
      }
      if (!still && !document.hidden) raf = requestAnimationFrame(draw);
    };
    const onVis = () => { if (!document.hidden && !still) { cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); } };
    raf = requestAnimationFrame(draw);
    document.addEventListener("visibilitychange", onVis);
    return () => { cancelAnimationFrame(raf); document.removeEventListener("visibilitychange", onVis); };
  }, []);
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <canvas ref={ref} className="absolute inset-0 h-full w-full opacity-90 blur-[28px] [image-rendering:auto]" />
      <div className="absolute inset-0 bg-[radial-gradient(120%_80%_at_50%_0%,transparent_40%,#050506_85%)]" />
    </div>
  );
}
