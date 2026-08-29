import { useEffect, useRef, useState } from "react";
import * as api from "../api/stockApi";
import type { MarketOverview, MarketSnapshotRow } from "../api/stockApi";

interface Props {
  onSelect: (symbol: string) => void;
}

type TabId = "gainers" | "losers" | "amount" | "active";

const TABS: { id: TabId; label: string }[] = [
  { id: "gainers", label: "涨幅榜" },
  { id: "losers", label: "跌幅榜" },
  { id: "amount", label: "成交额榜" },
  { id: "active", label: "成交活跃" },
];

function pctClass(v: number | null): string {
  if (v === null) return "";
  return v >= 0 ? "up" : "down";
}

function fmtPct(v: number | null): string {
  if (v === null) return "--";
  return (v >= 0 ? "+" : "") + v.toFixed(2) + "%";
}

function fmtAmt(v: number | null): string {
  if (v === null) return "--";
  return v.toFixed(2) + "亿";
}

export default function MarketView({ onSelect }: Props) {
  const [tab, setTab] = useState<TabId>("gainers");
  const [data, setData] = useState<MarketOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);
  const timerRef = useRef<number | null>(null);

  const load = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const d = await api.getMarketOverview(30);
      setData(d);
      setLastUpdated(Date.now());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "行情获取失败");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    timerRef.current = window.setInterval(() => load(true), 5 * 60 * 1000);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const filterRows = (rows: MarketSnapshotRow[]): MarketSnapshotRow[] => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) => r.symbol.toLowerCase().includes(q) || r.name.toLowerCase().includes(q)
    );
  };

  const s = data?.summary;
  const rows =
    data === null
      ? []
      : tab === "gainers"
      ? data.gainers
      : tab === "losers"
      ? data.losers
      : tab === "amount"
      ? data.amount_rank
      : data.active;

  return (
    <div className="market-view fade-in">
      <div className="market-header">
        <div>
          <h2 className="market-title">📊 A股全市场行情</h2>
          <div className="market-subtitle">
            {data ? `${data.total} 只股票快照` : "加载中..."}
            {data?.source === "db" && "（实时快照暂不可用,展示本地行情池）"}
            {data?.as_of ? ` · 快照时间 ${data.as_of}` : ""}
            {lastUpdated ? ` · 更新于 ${new Date(lastUpdated).toLocaleTimeString()}` : ""}
          </div>
        </div>
        <button className="btn btn-secondary btn-sm" onClick={() => load()} disabled={loading}>
          {loading ? "刷新中..." : "⟳ 刷新"}
        </button>
      </div>

      {data?.note && (
        <div className="error-container" style={{ background: "#fffbeb", borderColor: "#fde68a", color: "#92400e" }}>
          <span>⚠️ {data.note}</span>
        </div>
      )}

      {error && (
        <div className="error-container">
          <span>{error}</span>
          <button className="retry-btn" onClick={() => load()}>重试</button>
        </div>
      )}

      {/* 市场摘要 */}
      {s && (
        <div className="market-summary">
          <div className="market-summary-item">
            <span className="ms-label">上涨</span>
            <span className="ms-value up">{s.up}</span>
          </div>
          <div className="market-summary-item">
            <span className="ms-label">下跌</span>
            <span className="ms-value down">{s.down}</span>
          </div>
          <div className="market-summary-item">
            <span className="ms-label">平盘</span>
            <span className="ms-value">{s.flat}</span>
          </div>
          <div className="market-summary-item">
            <span className="ms-label">涨停</span>
            <span className="ms-value" style={{ color: "var(--red)" }}>{s.limit_up}</span>
          </div>
          <div className="market-summary-item">
            <span className="ms-label">跌停</span>
            <span className="ms-value" style={{ color: "var(--green)" }}>{s.limit_down}</span>
          </div>
          <div className="market-summary-item">
            <span className="ms-label">上涨占比</span>
            <span className="ms-value">{s.up_ratio_pct}%</span>
          </div>
        </div>
      )}

      {/* 榜单切换 + 搜索 */}
      <div className="market-toolbar">
        <div className="market-tabs">
          {TABS.map((t) => (
            <button
              key={t.id}
              className={"market-tab" + (tab === t.id ? " active" : "")}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
        <input
          className="form-input"
          style={{ width: 200 }}
          placeholder="筛选代码/名称"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {/* 榜单 */}
      <div className="market-table-wrap">
        <table className="market-table">
          <thead>
            <tr>
              <th>#</th>
              <th>代码</th>
              <th>名称</th>
              <th className="num">最新价</th>
              <th className="num">涨跌幅</th>
              <th className="num">成交量</th>
              <th className="num">成交额</th>
            </tr>
          </thead>
          <tbody>
            {filterRows(rows).map((r, i) => (
              <tr key={r.symbol} onClick={() => onSelect(r.symbol)} title="点击查看图表">
                <td className="rank">{i + 1}</td>
                <td className="mono">{r.symbol}</td>
                <td className="name">{r.name}</td>
                <td className="num">{r.price?.toFixed(2) ?? "--"}</td>
                <td className={"num " + pctClass(r.change_pct)}>{fmtPct(r.change_pct)}</td>
                <td className="num mono">{r.volume != null ? (r.volume / 10000).toFixed(0) + "万手" : "--"}</td>
                <td className="num mono">{fmtAmt(r.amount)}</td>
              </tr>
            ))}
            {filterRows(rows).length === 0 && (
              <tr><td colSpan={7} className="market-empty">没有匹配的股票</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {loading && !data && <div className="loading-container"><div className="loading-spinner" /><p>正在获取全市场行情(首次约需20秒)...</p></div>}
    </div>
  );
}
