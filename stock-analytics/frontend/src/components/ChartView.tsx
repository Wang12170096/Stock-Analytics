import { useMemo } from "react";
import { useStockData } from "../hooks/useStockData";
import StockChart from "./StockChart";
import StockSearch from "./StockSearch";
import DateRangePicker from "./DateRangePicker";
import IndicatorPanel from "./IndicatorPanel";
import DisclaimerBanner from "./DisclaimerBanner";
import AnalysisPanel from "./AnalysisPanel";
import * as api from "../api/stockApi";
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

  const { loading, error, symbol, detail, predictions, analysis, disclaimer, fetchData } =
    useStockData();

  const [popularStocks, setPopularStocks] = useState<PopularStock[]>([]);

  useEffect(() => {
    api.getPopularStocks().then(setPopularStocks).catch(() => {});
  }, []);

  useEffect(() => {
    const sym = initialSymbol || DEFAULT_SYMBOL;
    fetchData(sym, dateRange.start, dateRange.end);
  }, [initialSymbol]);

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

  const [legendOpen, setLegendOpen] = useState(false);

  const currentName = useMemo(() => {
    const found = popularStocks.find((s) => s.symbol === symbol);
    return found ? found.name : "";
  }, [symbol, popularStocks]);

  return (
    <>
      {/* Quick Stock Picks */}
      {popularStocks.length > 0 && (
        <div className="stock-picks fade-in">
          {popularStocks.map((s) => (
            <button
              key={s.symbol}
              className={"stock-pick-btn" + (symbol === s.symbol ? " active" : "")}
              onClick={() => handleSearchSelect(s.symbol)}
            >
              {s.symbol}
              <span className="exchange-tag">{s.exchange}</span>
            </button>
          ))}
        </div>
      )}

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
            predictions={predictions}
          />
        </div>
      )}

      {/* Analysis */}
      {!loading && analysis && (
        <AnalysisPanel analysis={analysis} indicators={detail?.indicators || []} />
      )}

      {/* Disclaimer */}
      {disclaimer && <DisclaimerBanner text={disclaimer} />}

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
                <div className="legend-swatch legend-swatch-dash" />
                <span><strong>预测（蓝虚线）</strong>：基于ARIMA模型的历史数据推演，仅供参考不构成投资建议</span>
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
