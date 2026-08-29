import { useMemo, useRef } from "react";
import { useStockData } from "../hooks/useStockData";
import StockChart from "./StockChart";
import StockSearch from "./StockSearch";
import DateRangePicker from "./DateRangePicker";
import IndicatorPanel from "./IndicatorPanel";
import DisclaimerBanner from "./DisclaimerBanner";
import AnalysisPanel from "./AnalysisPanel";
import ResearchPanel from "./ResearchPanel";
import * as api from "../api/stockApi";
import * as socialApi from "../api/socialApi";
import type { PopularStock } from "../api/stockApi";
import { useState, useCallback, useEffect } from "react";

const DEFAULT_SYMBOL = "600519";

export default function ChartView({ initialSymbol }: { initialSymbol?: string | null }) {
  const [dateRange, setDateRange] = useState<{ start: string; end: string }>(
    () => {
      const end = new Date();
      const start = new Date();
      start.setDate(start.getDate() - 90);
      return {
        start: start.toISOString().split("T")[0],
        end: end.toISOString().split("T")[0],
      };
    }
  );

  const { loading, researchLoading, error, symbol, detail, research, analysis, fetchData } =
    useStockData();

  const [popularStocks, setPopularStocks] = useState<PopularStock[]>([]);
  const [watchlist, setWatchlist] = useState<string[]>([]);
  const [barMode, setBarMode] = useState<"watchlist" | "popular">("watchlist");
  const [watchlistLoading, setWatchlistLoading] = useState(true);
  const lastFetchedRef = useRef<string | null>(null);

  useEffect(() => {
    api.getPopularStocks().then(setPopularStocks).catch(() => {});
    socialApi
      .getWatchlist()
      .then((items) => setWatchlist(items.map((i) => i.symbol)))
      .catch(() => {})
      .finally(() => setWatchlistLoading(false));
  }, []);

  // Fetch when: ①用户从搜索/行情/自选跳转过来(initialSymbol 变化) ②首次进入时按自选/默认股票
  useEffect(() => {
    if (initialSymbol) {
      if (lastFetchedRef.current !== initialSymbol) {
        lastFetchedRef.current = initialSymbol;
        fetchData(initialSymbol, dateRange.start, dateRange.end);
      }
      return;
    }
    if (!watchlistLoading && !lastFetchedRef.current) {
      const sym = watchlist.length > 0 ? watchlist[0] : DEFAULT_SYMBOL;
      lastFetchedRef.current = sym;
      fetchData(sym, dateRange.start, dateRange.end);
    }
  }, [initialSymbol, watchlistLoading, watchlist, fetchData, dateRange]);

  const handleSearchSelect = useCallback(
    (sym: string) => {
      fetchData(sym, dateRange.start, dateRange.end);
    },
    [fetchData, dateRange]
  );

  const handleRangeChange = useCallback(
    (start: string, end: string) => {
      setDateRange({ start, end });
      if (symbol) fetchData(symbol, start, end);
    },
    [fetchData, symbol]
  );

  const handleRetry = useCallback(() => {
    const sym = symbol || DEFAULT_SYMBOL;
    fetchData(sym, dateRange.start, dateRange.end);
  }, [symbol, dateRange, fetchData]);

  const watched = watchlist.includes(symbol);

  const toggleWatch = useCallback(
    async (sym: string) => {
      try {
        if (watchlist.includes(sym)) {
          await socialApi.removeFromWatchlist(sym);
          setWatchlist((prev) => prev.filter((s) => s !== sym));
        } else {
          await socialApi.addToWatchlist(sym);
          setWatchlist((prev) => (prev.includes(sym) ? prev : [...prev, sym]));
        }
      } catch (e) {
        alert(e instanceof Error ? e.message : "操作失败");
      }
    },
    [watchlist]
  );

  const priceInfo = useMemo(() => {
    if (!detail?.prices || detail.prices.length === 0) return null;
    const latest = detail.prices[detail.prices.length - 1];
    const prev =
      detail.prices.length > 1
        ? detail.prices[detail.prices.length - 2]
        : null;
    const change = prev ? latest.close - prev.close : 0;
    const changePercent =
      prev && prev.close > 0 ? (change / prev.close) * 100 : 0;
    return { ...latest, change, changePercent };
  }, [detail]);

  const dataAsOf = useMemo(() => {
    if (!detail?.prices || detail.prices.length === 0) return null;
    return detail.prices[detail.prices.length - 1].trading_date;
  }, [detail]);

  const [legendOpen, setLegendOpen] = useState(false);

  const popularNameMap = useMemo(
    () => new Map(popularStocks.map((s) => [s.symbol, s.name])),
    [popularStocks]
  );

  const currentName = popularNameMap.get(symbol) || "";

  // Bar content: watchlist (with names when known) or popular picks
  const watchlistChips = watchlist.map((sym) => ({
    symbol: sym,
    name: popularNameMap.get(sym) || "",
  }));
  const showWatchlist = barMode === "watchlist";
  const barItems = showWatchlist ? watchlistChips : popularStocks;

  return (
    <>
      {/* Quick Stock Picks: 我的自选 / 热门推荐 */}
      <div className="stock-picks-bar fade-in">
        <div className="stock-picks-switch">
          <button
            className={"sp-switch-btn" + (showWatchlist ? " active" : "")}
            onClick={() => setBarMode("watchlist")}
          >
            ⭐ 我的自选{watchlist.length > 0 ? `(${watchlist.length})` : ""}
          </button>
          <button
            className={"sp-switch-btn" + (!showWatchlist ? " active" : "")}
            onClick={() => setBarMode("popular")}
          >
            🔥 热门推荐
          </button>
        </div>
        <div className="stock-picks">
          {barItems.length === 0 && showWatchlist && (
            <span className="stock-picks-empty">
              自选股为空 —— 在下方点 <strong>☆ 加自选</strong>,或去「个股搜索」添加
            </span>
          )}
          {barItems.map((s) => (
            <button
              key={s.symbol}
              className={"stock-pick-btn" + (symbol === s.symbol ? " active" : "")}
              onClick={() => handleSearchSelect(s.symbol)}
              title={s.name || s.symbol}
            >
              {showWatchlist && <span className="pick-star">★</span>}
              {s.symbol}
              {s.name && <span className="pick-name">{s.name}</span>}
              <span className="exchange-tag">
                {s.symbol.startsWith("6") || s.symbol.startsWith("688") ? "沪" : "深"}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Price Info Bar */}
      {priceInfo && (
        <div className="price-bar fade-in">
          <div className="price-bar-left">
            <div>
              <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                <span className="price-symbol">{symbol}</span>
                {currentName && (
                  <span style={{ fontSize: 13, color: "var(--text-muted)" }}>
                    {currentName}
                  </span>
                )}
              </div>
              <span className="price-value">
                {priceInfo.close.toFixed(2)}
                <span className="price-currency"> CNY</span>
              </span>
              <span
                className={"price-change " + (priceInfo.change >= 0 ? "up" : "down")}
              >
                {priceInfo.change >= 0 ? "+" : ""}
                {priceInfo.change.toFixed(2)} (
                {priceInfo.changePercent >= 0 ? "+" : ""}
                {priceInfo.changePercent.toFixed(2)}%)
              </span>
            </div>
          </div>
          <div className="price-bar-right">
            {dataAsOf && (
              <span className="price-detail">
                数据截至: <strong>{dataAsOf}</strong>
              </span>
            )}
            <span className="price-detail">
              高: <strong>{priceInfo.high.toFixed(2)}</strong>
            </span>
            <span className="price-detail">
              低: <strong>{priceInfo.low.toFixed(2)}</strong>
            </span>
            <span className="price-detail">
              开: <strong>{priceInfo.open.toFixed(2)}</strong>
            </span>
            <span className="price-detail">
              量: <strong>
                {priceInfo.volume >= 100000000
                  ? (priceInfo.volume / 100000000).toFixed(2) + "亿"
                  : priceInfo.volume >= 10000
                  ? (priceInfo.volume / 10000).toFixed(1) + "万"
                  : priceInfo.volume.toLocaleString()}
              </strong>
            </span>
            <button
              className={"watch-toggle" + (watched ? " added" : "")}
              onClick={() => toggleWatch(symbol)}
              disabled={!symbol}
              title={watched ? "从自选移除" : "加入自选"}
            >
              {watched ? "★ 已自选" : "☆ 加自选"}
            </button>
            <button
              className="refresh-btn"
              onClick={handleRetry}
              disabled={loading}
              title="重新获取最新数据"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 12a9 9 0 1 1-2.64-6.36" />
                <polyline points="21 3 21 9 15 9" />
              </svg>
              刷新
            </button>
          </div>
        </div>
      )}

      {/* Loading */}
      {loading && (
        <div className="loading-container">
          <div className="loading-spinner" />
          <p>正在获取数据...</p>
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="error-container fade-in">
          <span>{error}</span>
          <button onClick={handleRetry} className="retry-btn">
            重试
          </button>
        </div>
      )}

      {/* Indicators */}
      {!loading && detail?.indicators && detail.indicators.length > 0 && (
        <IndicatorPanel indicators={detail.indicators} />
      )}

      {/* Chart */}
      {!loading && detail?.prices && detail.prices.length > 0 && (
        <div className="chart-container fade-in">
          <StockChart
            prices={detail.prices}
            indicators={detail.indicators}
          />
        </div>
      )}

      {/* Multi-dimension research (异步加载,不阻塞图表) */}
      {!loading && researchLoading && !research && (
        <div className="research-loading fade-in">
          <div className="loading-spinner" />
          <p>多维研判计算中(拉取 7 个数据源)...</p>
        </div>
      )}
      {!loading && research && (
        <ResearchPanel report={research} />
      )}

      {/* Analysis */}
      {!loading && analysis && (
        <AnalysisPanel analysis={analysis} indicators={detail?.indicators || []} />
      )}

      {/* Disclaimer */}
      {research?.disclaimer && <DisclaimerBanner text={research.disclaimer} />}

      {/* Chart legend toggle */}
      <div className="chart-legend">
        <button className="chart-legend-toggle" onClick={() => setLegendOpen(!legendOpen)}>
          {legendOpen ? "▲" : "▼"} 图表图例说明
        </button>
        {legendOpen && (
          <div className="chart-legend-body fade-in">
            <div className="legend-grid">
              <div className="legend-item">
                <div className="legend-swatch legend-candle-up" />
                <span><strong>阳线（绿柱）</strong>：收盘价高于开盘价，当日上涨</span>
              </div>
              <div className="legend-item">
                <div className="legend-swatch legend-candle-down" />
                <span><strong>阴线（红柱）</strong>：收盘价低于开盘价，当日下跌</span>
              </div>
              <div className="legend-item">
                <div className="legend-swatch" style={{ background: "#f59e0b" }} />
                <span><strong>MA5（黄线）</strong>：5日均线，反映短期趋势</span>
              </div>
              <div className="legend-item">
                <div className="legend-swatch" style={{ background: "#8b5cf6" }} />
                <span><strong>MA20（紫线）</strong>：20日均线，反映中期趋势，是重要支撑/压力参考</span>
              </div>
              <div className="legend-item">
                <div className="legend-swatch" style={{ background: "rgba(37,99,235,0.6)" }} />
                <span><strong>BOLL（蓝虚线）</strong>：布林带，由MA20±2倍标准差构成。价格触及上轨可能超买，触及下轨可能超卖</span>
              </div>
              <div className="legend-item">
                <span style={{ fontWeight: 600, color: "#8b5cf6" }}>RSI 副图：</span>
                <span>70以上超买（红线）、30以下超卖（绿线），中间区域为正常波动</span>
              </div>
              <div className="legend-item">
                <span style={{ fontWeight: 600, color: "#2563eb" }}>MACD 副图：</span>
                <span>蓝线=MACD，黄线=信号线，<span style={{ color: "#10b981" }}>绿柱</span>/<span style={{ color: "#ef4444" }}>红柱</span>=动能柱。金叉/死叉是重要的趋势反转信号</span>
              </div>
              <div className="legend-item">
                <span style={{ fontWeight: 600, color: "var(--text-secondary)" }}>操作提示：</span>
                <span>拖拽缩放查看细节，十字光标精确定位某日价格。点击MA5/MA20/BOLL按钮可切换显示</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
