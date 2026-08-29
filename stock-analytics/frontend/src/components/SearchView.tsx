import { useState, useEffect, useRef } from "react";
import * as api from "../api/stockApi";
import * as socialApi from "../api/socialApi";
import type { SearchResult, PopularStock } from "../api/stockApi";

interface Props {
  onSelect: (symbol: string) => void;
}

const CATEGORIES = [
  {
    label: "沪市主板",
    symbols: ["600519", "600036", "601318", "600276", "600887", "600030", "601398", "601166", "601012", "600900", "600809", "600031", "600585", "600690", "601899", "600050", "601857", "600104", "600048", "601088", "600309", "600570", "600436", "601888", "600406"],
  },
  {
    label: "深市主板",
    symbols: ["000858", "000333", "000651", "000001", "002415", "000568", "002594", "000002", "002475", "000725", "002142", "000063", "002352", "000538", "002714", "002230"],
  },
  {
    label: "创业板",
    symbols: ["300750", "300059", "300015", "300124", "300274", "300014", "300760", "300498"],
  },
  {
    label: "科创板",
    symbols: ["688981", "688036", "688111"],
  },
];

export default function SearchView({ onSelect }: Props) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [popular, setPopular] = useState<PopularStock[]>([]);
  const [watchlist, setWatchlist] = useState<string[]>([]);
  const debounceRef = useRef<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api.getPopularStocks().then(setPopular).catch(() => {});
    socialApi.getWatchlist().then((items) => setWatchlist(items.map((i) => i.symbol))).catch(() => {});
    inputRef.current?.focus();
  }, []);

  const toggleWatch = async (sym: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      if (watchlist.includes(sym)) {
        await socialApi.removeFromWatchlist(sym);
        setWatchlist((prev) => prev.filter((s) => s !== sym));
      } else {
        await socialApi.addToWatchlist(sym);
        setWatchlist((prev) => (prev.includes(sym) ? prev : [...prev, sym]));
      }
    } catch (err) {
      alert(err instanceof Error ? err.message : "操作失败");
    }
  };

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (query.trim().length < 1) {
      setResults([]);
      setHasSearched(false);
      return;
    }
    debounceRef.current = window.setTimeout(async () => {
      setLoading(true);
      try {
        const res = await api.searchStocks(query.trim());
        setResults(res);
        setHasSearched(true);
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 300);
  }, [query]);

  const popularMap = new Map(popular.map((s) => [s.symbol, s.name]));

  return (
    <div className="search-view fade-in">
      {/* ── 搜索区 ── */}
      <div className="search-hero">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="11" cy="11" r="8" />
          <path d="m21 21-4.35-4.35" />
        </svg>
        <input
          ref={inputRef}
          className="search-input"
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="输入股票代码或名称搜索，如 600519、茅台"
          autoFocus
        />
        {query && (
          <button className="search-clear" onClick={() => setQuery("")}>
            ✕
          </button>
        )}
        {loading && <div className="search-spinner" />}
      </div>

      {/* ── 搜索结果 ── */}
      {hasSearched && (
        <div className="search-results">
          {results.length === 0 ? (
            <div className="empty-state">
              <span style={{ fontSize: 32 }}>🔍</span>
              <p>未找到匹配"{query}"的股票，试试其他关键词</p>
            </div>
          ) : (
            <div className="search-results-count">找到 {results.length} 只匹配股票</div>
          )}

          <div className="search-results-grid">
            {results.map((r) => (
              <button
                key={r.symbol}
                className="search-result-card"
                onClick={() => onSelect(r.symbol)}
              >
                <div className="search-result-left">
                  <span className="search-result-symbol">{r.symbol}</span>
                  <span className="search-result-name">{r.name}</span>
                </div>
                <div className="search-result-right">
                  <span className={"search-result-exch " + (r.exchange === "SZSE" ? "sz" : r.exchange === "SSE" ? "sh" : "")}>
                    {r.exchange === "SZSE" ? "深市" : r.exchange === "SSE" ? "沪市" : r.exchange}
                  </span>
                  <span
                    className={"search-star" + (watchlist.includes(r.symbol) ? " on" : "")}
                    onClick={(e) => toggleWatch(r.symbol, e)}
                    title={watchlist.includes(r.symbol) ? "从自选移除" : "加入自选"}
                  >
                    {watchlist.includes(r.symbol) ? "★" : "☆"}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ── 热门分类 ── */}
      {!hasSearched && (
        <div className="search-categories">
          {CATEGORIES.map((cat) => (
            <div key={cat.label} className="search-section">
              <h3 className="search-section-title">{cat.label}</h3>
              <div className="search-category-grid">
                {cat.symbols.map((sym) => {
                  const name = popularMap.get(sym);
                  return (
                    <button
                      key={sym}
                      className="search-category-chip"
                      onClick={() => onSelect(sym)}
                    >
                      <span className="chip-symbol">{sym}</span>
                      {name && <span className="chip-name">{name}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
