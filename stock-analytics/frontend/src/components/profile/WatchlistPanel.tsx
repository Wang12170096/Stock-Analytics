import { useState, useEffect, useCallback } from "react";
import * as api from "../../api/socialApi";
import * as stockApi from "../../api/stockApi";
import type { WatchlistItem } from "../../api/socialApi";
import type { PopularStock, QuoteItem } from "../../api/stockApi";

interface Props {
  onSelect?: (symbol: string) => void;
}

export default function WatchlistPanel({ onSelect }: Props) {
  const [items, setItems] = useState<WatchlistItem[]>([]);
  const [quotes, setQuotes] = useState<Map<string, QuoteItem>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [symbol, setSymbol] = useState("");
  const [adding, setAdding] = useState(false);
  const [popular, setPopular] = useState<PopularStock[]>([]);

  const load = useCallback(async () => {
    try {
      const data = await api.getWatchlist();
      setItems(data);
      const q = await stockApi.getBatchQuotes(data.map((i) => i.symbol));
      setQuotes(new Map(q.map((item) => [item.symbol, item])));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    stockApi.getPopularStocks().then(setPopular).catch(() => {});
  }, []);

  const handleAdd = async () => {
    if (!symbol.trim()) return;
    setAdding(true);
    try {
      const item = await api.addToWatchlist(symbol.trim());
      setItems((prev) => [item, ...prev]);
      setSymbol("");
      load();
    } catch (e: any) {
      alert(e.message || "添加失败");
    } finally {
      setAdding(false);
    }
  };

  const quickAdd = async (sym: string) => {
    try {
      const item = await api.addToWatchlist(sym);
      setItems((prev) => [item, ...prev]);
      load();
    } catch (e: any) {
      alert(e.message || "添加失败");
    }
  };

  const handleRemove = async (sym: string) => {
    try {
      await api.removeFromWatchlist(sym);
      setItems((prev) => prev.filter((i) => i.symbol !== sym));
      setQuotes((prev) => {
        const next = new Map(prev);
        next.delete(sym);
        return next;
      });
    } catch (e: any) {
      alert(e.message || "删除失败");
    }
  };

  const addedSymbols = new Set(items.map((i) => i.symbol));

  if (loading) {
    return (
      <div className="loading-container">
        <div className="loading-spinner" />
      </div>
    );
  }

  return (
    <div className="watchlist-panel">
      {/* ── 热门推荐 ── */}
      {popular.length > 0 && (
        <div className="watchlist-recommend">
          <h4 className="recommend-title">🌟 热门推荐（点击一键添加）</h4>
          <div className="recommend-grid">
            {popular.slice(0, 24).map((s) => (
              <button
                key={s.symbol}
                className={"recommend-chip" + (addedSymbols.has(s.symbol) ? " added" : "")}
                onClick={() => {
                  if (!addedSymbols.has(s.symbol)) quickAdd(s.symbol);
                }}
                disabled={addedSymbols.has(s.symbol)}
                title={`${s.name} (${s.exchange})`}
              >
                <span className="chip-symbol">{s.symbol}</span>
                <span className="chip-name">{s.name}</span>
                {addedSymbols.has(s.symbol) && <span className="chip-added">✓</span>}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="watchlist-add">
        <input
          className="form-input"
          type="text"
          placeholder="输入6位A股代码，如 600519"
          value={symbol}
          onChange={(e) => setSymbol(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleAdd()}
        />
        <button className="btn btn-primary" onClick={handleAdd} disabled={adding}>
          {adding ? "添加中..." : "添加"}
        </button>
      </div>

      {error && <div className="error-container"><span>{error}</span></div>}

      <div className="watchlist-grid">
        {items.map((item) => {
          const q = quotes.get(item.symbol);
          const pct = q?.change_pct;
          return (
            <div
              key={item.id}
              className={"watchlist-item" + (onSelect ? " clickable" : "")}
              onClick={() => onSelect && onSelect(item.symbol)}
            >
              <div className="watchlist-item-info">
                <span className="watchlist-symbol">{item.symbol}</span>
                <span className="watchlist-date">
                  {new Date(item.added_at).toLocaleDateString("zh-CN")}
                </span>
              </div>
              {q && (
                <div className="watchlist-quote">
                  {q.limit_warn && (
                    <span className={"watchlist-limit " + (q.change_pct >= 0 ? "up" : "down")}>
                      {q.limit_warn}
                    </span>
                  )}
                  <span className="watchlist-price">{q.close.toFixed(2)}</span>
                  <span className={"watchlist-pct " + (pct !== undefined && pct >= 0 ? "up" : "down")}>
                    {pct !== undefined ? (pct >= 0 ? "+" : "") + pct.toFixed(2) + "%" : "--"}
                  </span>
                </div>
              )}
              <button
                className="watchlist-remove"
                onClick={(e) => {
                  e.stopPropagation();
                  handleRemove(item.symbol);
                }}
                title="移除"
              >
                ✕
              </button>
            </div>
          );
        })}
        {items.length === 0 && !error && (
          <div className="empty-state">
            <span style={{ fontSize: 40 }}>⭐</span>
            <p>还没有自选股，在上方输入代码或点击热门推荐添加</p>
          </div>
        )}
      </div>
    </div>
  );
}
