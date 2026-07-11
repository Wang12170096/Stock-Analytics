import { useState, useEffect, useCallback, useRef } from "react";
import * as api from "../../api/socialApi";
import type { WatchlistItem } from "../../api/socialApi";

interface Quote {
  symbol: string;
  close: number;
  change: number;
  change_pct: number;
  limit_warn: string | null;
}

export default function PortfolioCards() {
  const [items, setItems] = useState<WatchlistItem[]>([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [loading, setLoading] = useState(true);
  const timerRef = useRef<number | null>(null);

  const loadData = useCallback(async () => {
    try {
      const wl = await api.getWatchlist();
      setItems(wl);
      if (wl.length === 0) { setLoading(false); return; }

      const syms = wl.map((i) => i.symbol).join(",");
      const resp = await fetch(`/api/stocks/batch?symbols=${encodeURIComponent(syms)}`);
      const data = await resp.json();
      setQuotes(data.stocks || []);
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
    timerRef.current = window.setInterval(loadData, 60000);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [loadData]);

  if (loading) {
    return <div className="loading-container"><div className="loading-spinner" /></div>;
  }

  if (items.length === 0) {
    return (
      <div className="empty-state">
        <span style={{ fontSize: 40 }}>📋</span>
        <p>自选股为空，在"个人中心 → 自选股"中添加股票后再查看行情</p>
      </div>
    );
  }

  const quoteMap = new Map(quotes.map((q) => [q.symbol, q]));

  return (
    <div>
      <div style={{ marginBottom: 12, display: "flex", gap: 8, alignItems: "center" }}>
        <h3 style={{ fontSize: 16, fontWeight: 700, color: "var(--text-primary)" }}>自选股行情</h3>
        <span style={{ fontSize: 11, color: "var(--text-muted)" }}>每 60 秒自动刷新</span>
        <button className="btn btn-secondary btn-sm" onClick={loadData} style={{ marginLeft: "auto" }}>
          刷新
        </button>
      </div>
      <div className="portfolio-grid">
        {items.map((item) => {
          const q = quoteMap.get(item.symbol);
          return (
            <div key={item.id} className="portfolio-card">
              <div className="portfolio-symbol">{item.symbol}</div>
              {q ? (
                <>
                  <div className="portfolio-price">
                    {q.close.toFixed(2)}
                  </div>
                  <div className={"portfolio-change" + (q.change >= 0 ? " up" : " down")}>
                    {q.change >= 0 ? "+" : ""}{q.change.toFixed(2)} &nbsp;
                    {q.change_pct >= 0 ? "+" : ""}{q.change_pct.toFixed(2)}%
                  </div>
                  {q.limit_warn && (
                    <div className={"portfolio-limit " + (q.limit_warn.includes("涨停") ? "up" : "down")}>
                      {q.limit_warn}
                    </div>
                  )}
                </>
              ) : (
                <div className="portfolio-price" style={{ color: "var(--text-muted)", fontSize: 13 }}>暂无数据</div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
