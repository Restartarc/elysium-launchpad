import { CandlestickSeries, ColorType, createChart, HistogramSeries, LineSeries, type IChartApi, type UTCTimestamp } from "lightweight-charts";
import { useEffect, useRef } from "react";
import type { Candle } from "../data/types";
import { smallNum } from "../lib/format";

export function PriceChart({ candles, mode, className = "h-[320px] w-full sm:h-[380px]" }: { candles: Candle[]; mode: "candles" | "line"; className?: string }) {
  const el = useRef<HTMLDivElement>(null);
  const chart = useRef<IChartApi | null>(null);

  useEffect(() => {
    const c = createChart(el.current!, {
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: "transparent" }, textColor: "#9a928a", fontFamily: "Geist Mono Variable, ui-monospace, monospace", fontSize: 11, attributionLogo: false },
      grid: { vertLines: { color: "rgba(238,240,243,0.04)" }, horzLines: { color: "rgba(238,240,243,0.05)" } },
      rightPriceScale: { borderVisible: false, scaleMargins: { top: 0.12, bottom: 0.24 } },
      timeScale: { borderVisible: false, timeVisible: true, secondsVisible: false },
      crosshair: { horzLine: { color: "rgba(151,252,227,0.45)", labelBackgroundColor: "#97fce3" }, vertLine: { color: "rgba(151,252,227,0.45)", labelBackgroundColor: "#97fce3" } },
      localization: { priceFormatter: (p: number) => `$${smallNum(p)}` },
      handleScale: { axisPressedMouseMove: false },
    });
    chart.current = c;
    return () => { c.remove(); chart.current = null; };
  }, []);

  useEffect(() => {
    const c = chart.current;
    if (!c) return;
    const series = mode === "candles"
      ? c.addSeries(CandlestickSeries, { upColor: "#2ee59d", downColor: "#ff5470", borderVisible: false, wickUpColor: "#2ee59d", wickDownColor: "#ff5470", priceFormat: { type: "custom", formatter: (p: number) => `$${smallNum(p)}`, minMove: 1e-12 } })
      : c.addSeries(LineSeries, { color: "#97fce3", lineWidth: 2, priceFormat: { type: "custom", formatter: (p: number) => `$${smallNum(p)}`, minMove: 1e-12 } });
    const vol = c.addSeries(HistogramSeries, { priceScaleId: "vol", priceFormat: { type: "volume" }, lastValueVisible: false, priceLineVisible: false });
    c.priceScale("vol").applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
    const t = (x: number) => x as UTCTimestamp;
    if (mode === "candles") series.setData(candles.map(([ts, o, h, l, cl]) => ({ time: t(ts), open: o, high: h, low: l, close: cl })) as never);
    else series.setData(candles.map(([ts, , , , cl]) => ({ time: t(ts), value: cl })) as never);
    vol.setData(candles.map(([ts, o, , , cl, v]) => ({ time: t(ts), value: v, color: cl >= o ? "rgba(46,229,157,0.25)" : "rgba(255,84,112,0.25)" })));
    c.timeScale().fitContent();
    // the chart effect's cleanup may already have removed the chart (it runs first on unmount)
    return () => { if (chart.current === c) { c.removeSeries(series); c.removeSeries(vol); } };
  }, [candles, mode]);

  return <div ref={el} className={className} role="img" aria-label="Price chart" />;
}
