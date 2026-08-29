import { useState } from "react";

interface DataPoint { label: string; value: string }
interface Dimension {
  key: string; name: string; icon: string; weight: number;
  available: boolean; score?: number; level?: string;
  data_points?: DataPoint[]; reasoning?: string; reason?: string;
}
export interface ResearchReport {
  symbol: string;
  generated_at: string;
  composite_score: number;
  conclusion: { label: string; icon: string; hint: string };
  confidence: { level: string; coverage_pct: number; available: string };
  summary: string;
  fundamentals?: {
    latest_close?: number;
    circulating_mktcap_yi?: number;
    pe_ttm?: number;
    pb?: number;
  };
  dimensions: Dimension[];
  unavailable: { name: string; reason: string }[];
  methodology: string;
  disclaimer: string;
}

const LEVEL_COLOR: Record<string, string> = {
  "偏多": "var(--green)",
  "谨慎偏多": "var(--green)",
  "中性": "var(--text-muted)",
  "震荡": "var(--text-muted)",
  "谨慎偏空": "var(--red)",
  "偏空": "var(--red)",
};

function scoreColor(s: number): string {
  if (s >= 20) return "var(--green)";
  if (s <= -20) return "var(--red)";
  return "var(--text-muted)";
}

export default function ResearchPanel({ report }: { report: ResearchReport }) {
  const [showMethod, setShowMethod] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  if (!report) return null;

  const score = report.composite_score;
  const gaugePos = Math.max(-100, Math.min(100, score));
  const c = report.conclusion;

  return (
    <div className="research-panel fade-in">
      {/* ── 综合研判头部 ── */}
      <div className="research-header">
        <div className="research-title">
          🧭 多维研判 <span className="research-symbol">{report.symbol}</span>
          <span className="research-time">生成于 {report.generated_at.slice(0, 16).replace("T", " ")}</span>
        </div>
      </div>

      <div className="research-hero">
        <div className="research-score-block">
          <div className="research-score-label">综合评分</div>
          <div className="research-score" style={{ color: scoreColor(score) }}>
            {score > 0 ? "+" : ""}{score}
          </div>
          <div className="research-gauge">
            <div className="research-gauge-track">
              <div className="research-gauge-fill" style={{ left: `${(gaugePos + 100) / 2}%` }} />
            </div>
            <div className="research-gauge-scale">
              <span>偏空 -100</span>
              <span>0</span>
              <span>偏多 +100</span>
            </div>
          </div>
        </div>

        <div className="research-conclusion-block">
          <div className="research-conclusion-badge" style={{ background: LEVEL_COLOR[c.label] + "1a", color: LEVEL_COLOR[c.label], borderColor: LEVEL_COLOR[c.label] + "55" }}>
            {c.icon} 综合研判: {c.label}
          </div>
          <div className="research-conclusion-hint">{c.hint}</div>
          <div className="research-confidence">
            数据置信度: <strong>{report.confidence.level}</strong>（{report.confidence.coverage_pct}% 权重覆盖，{report.confidence.available}）
          </div>
        </div>
      </div>

      <div className="research-summary">{report.summary}</div>

      {/* ── 基本面速览 ── */}
      {report.fundamentals && (report.fundamentals.latest_close !== undefined || report.fundamentals.pe_ttm !== undefined) && (
        <div className="research-fundamentals">
          <span className="rf-title">📋 基本面速览</span>
          {report.fundamentals.latest_close !== undefined && (
            <span className="rf-item">最新收盘 <strong>{report.fundamentals.latest_close.toFixed(2)}</strong></span>
          )}
          {report.fundamentals.circulating_mktcap_yi !== undefined && (
            <span className="rf-item">流通市值 <strong>{report.fundamentals.circulating_mktcap_yi} 亿</strong></span>
          )}
          {report.fundamentals.pe_ttm !== undefined && (
            <span className="rf-item">PE(TTM) <strong>{report.fundamentals.pe_ttm.toFixed(2)}</strong></span>
          )}
          {report.fundamentals.pb !== undefined && (
            <span className="rf-item">PB <strong>{report.fundamentals.pb.toFixed(2)}</strong></span>
          )}
        </div>
      )}

      {/* ── 维度卡片 ── */}
      <div className="research-dims">
        {report.dimensions.map((d) => {
          const avail = d.available;
          const s = d.score ?? 0;
          return (
            <div
              key={d.key}
              className={"research-dim" + (expanded === d.key ? " expanded" : "")}
              onClick={() => setExpanded(expanded === d.key ? null : d.key)}
              style={avail ? { borderLeftColor: LEVEL_COLOR[d.level ?? "中性"] } : undefined}
            >
              <div className="research-dim-head">
                <span className="research-dim-icon">{d.icon}</span>
                <span className="research-dim-name">{d.name}</span>
                <span className="research-dim-weight">{Math.round(d.weight * 100)}%</span>
                {avail ? (
                  <span className="research-dim-score" style={{ color: LEVEL_COLOR[d.level ?? "中性"] }}>
                    {s > 0 ? "+" : ""}{s.toFixed(1)} {d.level}
                  </span>
                ) : (
                  <span className="research-dim-na">数据缺失</span>
                )}
                <span className="research-dim-toggle">{expanded === d.key ? "▲" : "▼"}</span>
              </div>

              {avail && expanded === d.key && d.data_points && d.data_points.length > 0 && (
                <div className="research-dim-body">
                  <div className="research-dim-points">
                    {d.data_points.map((p, i) => (
                      <div key={i} className="research-point">
                        <span className="research-point-label">{p.label}</span>
                        <span className="research-point-value">{p.value}</span>
                      </div>
                    ))}
                  </div>
                  {d.reasoning && <div className="research-dim-reason">💡 {d.reasoning}</div>}
                </div>
              )}
              {!avail && expanded === d.key && (
                <div className="research-dim-body">
                  <div className="research-dim-na-body">⚠️ {d.reason ?? "该维度当前无数据"}</div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* ── 方法说明 & 免责 ── */}
      <div className="research-footer">
        <button className="research-method-toggle" onClick={() => setShowMethod(!showMethod)}>
          {showMethod ? "▲" : "▼"} 查看评分方法与数据来源
        </button>
        {showMethod && <div className="research-method">{report.methodology}</div>}
        <div className="research-disclaimer">⚠️ {report.disclaimer}</div>
      </div>
    </div>
  );
}
