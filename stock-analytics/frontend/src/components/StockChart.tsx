import { useEffect, useRef, useMemo, useCallback, useState } from "react";
import { createChart, ColorType, LineStyle, LineWidth } from "lightweight-charts";
import type { IChartApi, ISeriesApi, CandlestickData, LineData, HistogramData } from "lightweight-charts";
import type { StockPrice, Indicator, Prediction } from "../api/stockApi";

interface Props { prices: StockPrice[]; indicators: Indicator[]; predictions: Prediction[] | null; }

function toCandle(p: StockPrice): CandlestickData {
  return { time: p.trading_date as any, open: p.open, high: p.high, low: p.low, close: p.close };
}
function toLine(v: number | null, date: string): LineData | null {
  return v == null ? null : { time: date as any, value: v };
}
function std(arr: number[]): number {
  if (arr.length < 2) return 0;
  const m = arr.reduce((a, b) => a + b, 0) / arr.length;
  return Math.sqrt(arr.reduce((s, v) => s + (v - m) ** 2, 0) / (arr.length - 1));
}

export default function StockChart({ prices, indicators, predictions }: Props) {
  const mainEl = useRef<HTMLDivElement>(null);
  const macdEl = useRef<HTMLDivElement>(null);
  const rsiEl = useRef<HTMLDivElement>(null);
  const mainChart = useRef<IChartApi | null>(null);
  const macdChart = useRef<IChartApi | null>(null);
  const rsiChart = useRef<IChartApi | null>(null);
  const candleS = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const volS = useRef<ISeriesApi<"Histogram"> | null>(null);
  const ma5S = useRef<ISeriesApi<"Line"> | null>(null);
  const ma20S = useRef<ISeriesApi<"Line"> | null>(null);
  const bollUS = useRef<ISeriesApi<"Line"> | null>(null);
  const bollLS = useRef<ISeriesApi<"Line"> | null>(null);
  const predS = useRef<ISeriesApi<"Line"> | null>(null);
  const macdHistS = useRef<ISeriesApi<"Histogram"> | null>(null);
  const macdLS = useRef<ISeriesApi<"Line"> | null>(null);
  const macdSigS = useRef<ISeriesApi<"Line"> | null>(null);
  const rsiS = useRef<ISeriesApi<"Line"> | null>(null);

  const [viz, setViz] = useState({ ma5: true, ma20: true, boll: false });

  const boll = useMemo(() => {
    return indicators.map((ind, i) => {
      if (!ind.ma20) return null;
      const w = prices.slice(Math.max(0, i - 19), i + 1).map((p) => p.close);
      const s = std(w);
      return { time: ind.trading_date as any, upper: ind.ma20 + 2 * s, lower: ind.ma20 - 2 * s };
    }).filter(Boolean) as { time: any; upper: number; lower: number }[];
  }, [indicators, prices]);

  const { predLine } = useMemo(() => {
    if (!predictions?.length) return { predLine: [] as LineData[] };
    return { predLine: predictions.map((p) => ({ time: p.target_date as any, value: p.predicted_price })) };
  }, [predictions]);

  const syncRef = useRef(false);
  const syncedResize = useCallback(() => {
    const w = mainEl.current?.clientWidth;
    if (!w) return;
    [mainChart, macdChart, rsiChart].forEach((ch) => ch.current?.applyOptions({ width: w }));
  }, []);

  useEffect(() => {
    if (!mainEl.current || !macdEl.current || !rsiEl.current) return;

    const mc = createChart(mainEl.current, {
      layout: { background: { type: ColorType.Solid, color: "#fff" }, textColor: "#64748b" },
      grid: { vertLines: { color: "#f1f5f9" }, horzLines: { color: "#f1f5f9" } },
      crosshair: { mode: 0, vertLine: { width: 1, color: "#2563eb", style: LineStyle.Dashed, labelBackgroundColor: "#2563eb" }, horzLine: { width: 1, color: "#2563eb", style: LineStyle.Dashed, labelBackgroundColor: "#2563eb" } },
      rightPriceScale: { borderColor: "#e2e8f0", scaleMargins: { top: 0, bottom: 0.25 } },
      timeScale: { borderColor: "#e2e8f0" }, handleScroll: { vertTouchDrag: false },
    });
    mainChart.current = mc;
    candleS.current = mc.addCandlestickSeries({ upColor: "#10b981", downColor: "#ef4444", borderDownColor: "#ef4444", borderUpColor: "#10b981", wickDownColor: "#ef4444", wickUpColor: "#10b981" });
    volS.current = mc.addHistogramSeries({ priceFormat: { type: "volume" }, priceScaleId: "v" });
    mc.priceScale("v").applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } });
    ma5S.current = mc.addLineSeries({ color: "#f59e0b", lineWidth: 1 as LineWidth, priceLineVisible: false, lastValueVisible: false, title: "MA5" });
    ma20S.current = mc.addLineSeries({ color: "#8b5cf6", lineWidth: 1 as LineWidth, priceLineVisible: false, lastValueVisible: false, title: "MA20" });
    bollUS.current = mc.addLineSeries({ color: "rgba(37,99,235,0.4)", lineWidth: 1 as LineWidth, priceLineVisible: false, lastValueVisible: false });
    bollLS.current = mc.addLineSeries({ color: "rgba(37,99,235,0.4)", lineWidth: 1 as LineWidth, priceLineVisible: false, lastValueVisible: false });
    predS.current = mc.addLineSeries({ color: "#2563eb", lineStyle: LineStyle.Dashed, lineWidth: 2 as LineWidth, priceLineVisible: false, title: "预测" });

    const macdC = createChart(macdEl.current, {
      layout: { background: { type: ColorType.Solid, color: "#fff" }, textColor: "#94a3b8" },
      grid: { vertLines: { color: "#f1f5f9" }, horzLines: { color: "#f1f5f9" } },
      rightPriceScale: { borderColor: "#e2e8f0", scaleMargins: { top: 0.15, bottom: 0.15 } },
      timeScale: { visible: false }, handleScroll: { vertTouchDrag: false },
    });
    macdChart.current = macdC;
    macdHistS.current = macdC.addHistogramSeries({});
    macdLS.current = macdC.addLineSeries({ color: "#2563eb", lineWidth: 1 as LineWidth, priceLineVisible: false, lastValueVisible: false, title: "MACD" });
    macdSigS.current = macdC.addLineSeries({ color: "#f59e0b", lineWidth: 1 as LineWidth, priceLineVisible: false, lastValueVisible: false, title: "信号" });

    const rsiC = createChart(rsiEl.current, {
      layout: { background: { type: ColorType.Solid, color: "#fff" }, textColor: "#94a3b8" },
      grid: { vertLines: { color: "#f1f5f9" }, horzLines: { color: "#f1f5f9" } },
      rightPriceScale: { borderColor: "#e2e8f0", scaleMargins: { top: 0.12, bottom: 0.12 } },
      timeScale: { visible: false }, handleScroll: { vertTouchDrag: false },
    });
    rsiChart.current = rsiC;
    rsiS.current = rsiC.addLineSeries({ color: "#8b5cf6", lineWidth: 1 as LineWidth, priceLineVisible: false, title: "RSI" });
    rsiS.current.createPriceLine({ price: 70, color: "rgba(239,68,68,0.5)", lineStyle: LineStyle.Dashed, lineWidth: 1, title: "超买" });
    rsiS.current.createPriceLine({ price: 30, color: "rgba(16,185,129,0.5)", lineStyle: LineStyle.Dashed, lineWidth: 1, title: "超卖" });

    mc.timeScale().subscribeVisibleLogicalRangeChange((r) => {
      if (r && !syncRef.current) { syncRef.current = true; macdC.timeScale().setVisibleLogicalRange(r); rsiC.timeScale().setVisibleLogicalRange(r); syncRef.current = false; }
    });

    mc.timeScale().fitContent();
    const ro = new ResizeObserver(() => syncedResize());
    ro.observe(mainEl.current);
    return () => { ro.disconnect(); [mc, macdC, rsiC].forEach((c) => c.remove()); };
  }, []);

  useEffect(() => { candleS.current?.setData(prices.map(toCandle)); volS.current?.setData(prices.map((p) => ({ time: p.trading_date as any, value: p.volume, color: p.close >= p.open ? "rgba(16,185,129,0.3)" : "rgba(239,68,68,0.3)" }))); }, [prices]);
  useEffect(() => { ma5S.current?.setData(indicators.map((i) => toLine(i.ma5, i.trading_date)).filter((v): v is LineData => v !== null)); }, [indicators]);
  useEffect(() => { ma20S.current?.setData(indicators.map((i) => toLine(i.ma20, i.trading_date)).filter((v): v is LineData => v !== null)); }, [indicators]);
  useEffect(() => { if (!bollUS.current || !bollLS.current) return; bollUS.current.setData(boll.map((b) => ({ time: b.time, value: b.upper }))); bollLS.current.setData(boll.map((b) => ({ time: b.time, value: b.lower }))); }, [boll]);
  useEffect(() => { if (predLine.length) predS.current?.setData(predLine); else predS.current?.setData([]); }, [predLine]);
  useEffect(() => {
    if (!macdLS.current || !macdSigS.current || !macdHistS.current) return;
    macdLS.current.setData(indicators.map((i) => toLine(i.macd, i.trading_date)).filter((v): v is LineData => v !== null));
    macdSigS.current.setData(indicators.map((i) => toLine(i.macd_signal, i.trading_date)).filter((v): v is LineData => v !== null));
    const hd: HistogramData[] = [];
    indicators.forEach((i) => { if (i.macd_hist != null) hd.push({ time: i.trading_date as any, value: Math.abs(i.macd_hist), color: i.macd_hist >= 0 ? "rgba(16,185,129,0.5)" : "rgba(239,68,68,0.5)" }); });
    macdHistS.current.setData(hd);
  }, [indicators]);
  useEffect(() => { rsiS.current?.setData(indicators.map((i) => toLine(i.rsi, i.trading_date)).filter((v): v is LineData => v !== null)); }, [indicators]);

  // Toggle visibility
  useEffect(() => {
    ma5S.current?.applyOptions({ visible: viz.ma5 });
    ma20S.current?.applyOptions({ visible: viz.ma20 });
    bollUS.current?.applyOptions({ visible: viz.boll });
    bollLS.current?.applyOptions({ visible: viz.boll });
  }, [viz]);

  const toggle = (k: "ma5" | "ma20" | "boll") => setViz((v) => ({ ...v, [k]: !v[k] }));

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 500, gap: 1, background: "#e2e8f0" }}>
      {/* Legend */}
      <div style={{ display: "flex", gap: 8, padding: "6px 12px", background: "#fff", borderBottom: "1px solid #e2e8f0", flexWrap: "wrap" }}>
        {[
          { key: "ma5", label: "MA5", color: "#f59e0b" },
          { key: "ma20", label: "MA20", color: "#8b5cf6" },
          { key: "boll", label: "BOLL", color: "rgba(37,99,235,0.6)" },
        ].map(({ key, label, color }) => (
          <button key={key} onClick={() => toggle(key as any)} style={{
            display: "flex", alignItems: "center", gap: 4, padding: "2px 10px",
            border: `1px solid ${(viz as any)[key] ? color : "#e2e8f0"}`, borderRadius: 4,
            background: (viz as any)[key] ? `${color}15` : "transparent",
            color: (viz as any)[key] ? color : "#94a3b8", cursor: "pointer",
            fontSize: 12, fontWeight: 500, transition: "all 0.15s",
          }}>
            <span style={{ width: 8, height: 8, borderRadius: "50%", background: color, flexShrink: 0 }} />
            {label}
          </button>
        ))}
        <span style={{ marginLeft: "auto", fontSize: 11, color: "#94a3b8", alignSelf: "center" }}>拖动缩放 · 十字光标</span>
      </div>

      <div ref={mainEl} style={{ flex: "3 1 0", minHeight: 280, background: "#fff" }} />
      <div ref={macdEl} style={{ flex: "1 1 0", minHeight: 100, background: "#fff" }} />
      <div ref={rsiEl} style={{ flex: "1 1 0", minHeight: 80, background: "#fff", borderBottom: "1px solid #e2e8f0" }} />
    </div>
  );
}
