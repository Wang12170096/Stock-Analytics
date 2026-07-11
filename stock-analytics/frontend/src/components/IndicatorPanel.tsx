import { useState } from "react";
import type { Indicator } from "../api/stockApi";

interface Props {
  indicators: Indicator[];
}

/* ── 指标解释字典 ── */
const EXPLAIN: Record<string, string> = {
  MA5: "5日均线 — 过去5日收盘价的平均值，反映短期趋势。价格在MA5上方说明短期偏强，下方则偏弱。",
  MA20: "20日均线 — 过去20日收盘价的平均值，反映中期趋势。常被视为重要的支撑位（下跌时托底）或压力位（上涨时压制）。",
  RSI: "相对强弱指标（0-100）— 高于70为「超买」区间，短期可能回调；低于30为「超卖」区间，短期可能反弹。",
  MACD: "MACD线（快线）— 12日均线与26日均线的差值。正值表示短期趋势向上，负值表示向下。",
  "MACD 信号": "MACD信号线（慢线）— MACD线的9日均值。当MACD线上穿信号线（金叉）为看涨信号，下穿（死叉）为看跌信号。",
  "MACD 柱": "MACD柱状线 — MACD线与信号线的差值。柱体越长说明趋势动能越强，由绿转红（或反之）暗示趋势可能反转。",
};

export default function IndicatorPanel({ indicators }: Props) {
  if (indicators.length === 0) return null;

  const last = indicators[indicators.length - 1];
  const prev = indicators.length > 1 ? indicators[indicators.length - 2] : null;

  const metrics = [
    { key: "MA5", label: "MA5", value: last.ma5, color: "#f59e0b", prev: prev?.ma5 },
    { key: "MA20", label: "MA20", value: last.ma20, color: "#8b5cf6", prev: prev?.ma20 },
    { key: "RSI", label: "RSI", value: last.rsi, color: "#26a69a", prev: prev?.rsi, format: (v: number) => v.toFixed(1) },
    { key: "MACD", label: "MACD", value: last.macd, color: "#4fc3f7", prev: prev?.macd },
    { key: "MACD 信号", label: "信号", value: last.macd_signal, color: "#ff7043", prev: prev?.macd_signal },
    { key: "MACD 柱", label: "柱状", value: last.macd_hist, color: "#66bb6a", prev: prev?.macd_hist },
  ];

  return (
    <div className="indicator-panel">
      <div className="indicator-grid">
        {metrics.map((m) => {
          const numVal = m.value !== null && m.value !== undefined ? m.value : null;
          const numPrev = m.prev !== null && m.prev !== undefined ? m.prev : null;
          const change = numVal !== null && numPrev !== null ? numVal - numPrev : null;
          const displayVal = numVal !== null ? (m.format ? m.format(numVal) : numVal.toFixed(2)) : "--";
          const valColor =
            m.label === "RSI" && numVal !== null
              ? numVal > 70
                ? "var(--red)"
                : numVal < 30
                ? "var(--green)"
                : m.color
              : m.color;

          return (
            <IndicatorItem
              key={m.key}
              label={m.label}
              explainKey={m.key}
              value={displayVal}
              color={valColor}
              change={change}
            />
          );
        })}
      </div>
    </div>
  );
}

function IndicatorItem({
  label,
  explainKey,
  value,
  color,
  change,
}: {
  label: string;
  explainKey: string;
  value: string;
  color: string;
  change: number | null;
}) {
  const [showTip, setShowTip] = useState(false);
  const tip = EXPLAIN[explainKey] || "";

  return (
    <div
      className="indicator-item"
      onMouseEnter={() => setShowTip(true)}
      onMouseLeave={() => setShowTip(false)}
    >
      <div className="indicator-label-row">
        <span className="indicator-label">{label}</span>
        {tip && (
          <span className="tooltip-trigger" onClick={(e) => { e.stopPropagation(); setShowTip(!showTip); }}>
            ?
          </span>
        )}
      </div>
      <div className="indicator-value" style={{ color }}>
        {value}
      </div>
      {change !== null && (
        <div className={`indicator-change ${change >= 0 ? "up" : "down"}`}>
          {change >= 0 ? "+" : ""}
          {change.toFixed(2)}
        </div>
      )}

      {/* Tooltip */}
      {showTip && tip && (
        <div className="tooltip-bubble">
          <div className="tooltip-bubble-text">{tip}</div>
        </div>
      )}
    </div>
  );
}
