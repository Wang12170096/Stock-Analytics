/** Analysis panel with plain-language signal explanations. */
import type { Indicator } from "../api/stockApi";

interface AnalysisData {
  trading_days: number;
  date_range: [string, string];
  latest_close: number;
  price_change: number;
  price_change_pct: number;
  period_high: number;
  period_low: number;
  avg_volume: number;
  daily_volatility_pct: number;
  signals: {
    rsi_value: number | null;
    rsi_signal: string;
    macd_signal: string;
    ma5_direction: string;
    ma20_direction: string;
    ma5_ma20_relation: string;
  };
}

interface Props {
  analysis: AnalysisData | null;
  indicators: Indicator[];
}

/* ── 信号解释字典 ── */
const RSI_HINTS: Record<string, { text: string; color: string; icon: string }> = {
  overbought: { text: "短期涨幅过大，RSI已进入超买区间，需警惕获利盘回吐导致的技术性回调", color: "var(--red)", icon: "⚠️" },
  oversold: { text: "短期跌幅过深，RSI已进入超卖区间，卖方力量衰竭后可能出现技术性反弹", color: "var(--green)", icon: "✅" },
  normal: { text: "RSI处于40-60正常区间，市场多空力量相对均衡，无明显极端信号", color: "var(--text-muted)", icon: "➡️" },
};

const MACD_HINTS: Record<string, { text: string; color: string; icon: string }> = {
  golden_cross: { text: "MACD快线上穿慢线形成金叉，是经典的中期看涨信号，通常预示上升趋势启动", color: "var(--green)", icon: "📈" },
  dead_cross: { text: "MACD快线下穿慢线形成死叉，是经典的中期看跌信号，通常预示下跌趋势延续", color: "var(--red)", icon: "📉" },
};

const MA_RELATION_HINTS: Record<string, { text: string; color: string; icon: string }> = {
  golden_cross: { text: "MA5站上MA20形成多头排列，短期均价高于中期均价，说明近期买入力量更强，上升趋势确立", color: "var(--green)", icon: "📈" },
  dead_cross: { text: "MA5跌破MA20形成空头排列，短期均价低于中期均价，说明近期卖出力量更强，下跌趋势进行中", color: "var(--red)", icon: "📉" },
  parallel: { text: "MA5与MA20走势趋同粘合，市场方向暂不明朗，可能正在酝酿新的趋势方向", color: "var(--text-muted)", icon: "➡️" },
};

const MA_DIR_HINTS: Record<string, { text: string }> = {
  above_price: { text: "价格站上均线，均线对股价形成支撑" },
  below_price: { text: "价格跌破均线，均线对股价形成压力" },
  flat: { text: "价格与均线持平" },
};

function signalBadge(text: string, type: "bull" | "bear" | "neutral") {
  const colors = { bull: "var(--green)", bear: "var(--red)", neutral: "var(--text-muted)" };
  const bg = { bull: "var(--green-bg)", bear: "var(--red-bg)", neutral: "transparent" };
  return (
    <span
      style={{
        display: "inline-block",
        padding: "1px 8px",
        borderRadius: 4,
        fontSize: 12,
        fontWeight: 600,
        color: colors[type],
        background: bg[type],
      }}
    >
      {text}
    </span>
  );
}

export default function AnalysisPanel({ analysis, indicators }: Props) {
  if (!analysis) return null;

  const s = analysis.signals;
  const lastInd = indicators.length > 0 ? indicators[indicators.length - 1] : null;

  const rsiHint = RSI_HINTS[s.rsi_signal] || RSI_HINTS.normal;
  const macdHint = MACD_HINTS[s.macd_signal] || { text: "MACD处于中性区域，暂无明显方向信号", color: "var(--text-muted)", icon: "➡️" };
  const maRelHint = MA_RELATION_HINTS[s.ma5_ma20_relation] || MA_RELATION_HINTS.parallel;
  const ma5DirHint = MA_DIR_HINTS[s.ma5_direction] || MA_DIR_HINTS.flat;
  const ma20DirHint = MA_DIR_HINTS[s.ma20_direction] || MA_DIR_HINTS.flat;

  return (
    <div className="analysis-panel fade-in">
      {/* ── 统计摘要 ── */}
      <div className="analysis-section">
        <div className="analysis-title">📊 统计摘要</div>
        <div className="analysis-grid">
          <div className="analysis-item">
            <span className="a-label">最新收盘价</span>
            <span className="a-value">{analysis.latest_close.toFixed(2)}</span>
          </div>
          <div className="analysis-item">
            <span className="a-label">区间涨跌幅</span>
            <span className={"a-value " + (analysis.price_change >= 0 ? "up" : "down")}>
              {analysis.price_change >= 0 ? "+" : ""}
              {analysis.price_change.toFixed(2)} ({analysis.price_change_pct >= 0 ? "+" : ""}
              {analysis.price_change_pct.toFixed(2)}%)
            </span>
          </div>
          <div className="analysis-item">
            <span className="a-label">区间最高价</span>
            <span className="a-value">{analysis.period_high.toFixed(2)}</span>
          </div>
          <div className="analysis-item">
            <span className="a-label">区间最低价</span>
            <span className="a-value">{analysis.period_low.toFixed(2)}</span>
          </div>
          <div className="analysis-item">
            <span className="a-label">日均成交量</span>
            <span className="a-value">
              {analysis.avg_volume >= 100000000
                ? (analysis.avg_volume / 100000000).toFixed(2) + "亿"
                : analysis.avg_volume >= 10000
                ? (analysis.avg_volume / 10000).toFixed(0) + "万"
                : analysis.avg_volume.toLocaleString()}
            </span>
          </div>
          <div className="analysis-item">
            <span className="a-label">日均波动率</span>
            <span className="a-value">{analysis.daily_volatility_pct.toFixed(2)}%</span>
          </div>
          <div className="analysis-item">
            <span className="a-label">交易日数</span>
            <span className="a-value">{analysis.trading_days}</span>
          </div>
          <div className="analysis-item">
            <span className="a-label">日期范围</span>
            <span className="a-value" style={{ fontSize: 12 }}>
              {analysis.date_range[0]} ~ {analysis.date_range[1]}
            </span>
          </div>
        </div>
      </div>

      {/* ── 技术信号解读 ── */}
      <div className="analysis-section">
        <div className="analysis-title">🔍 技术信号解读</div>

        {/* RSI */}
        <div className="signal-block">
          <div className="signal-row">
            <span className="a-label">
              RSI ({s.rsi_value?.toFixed(1) ?? "--"})
            </span>
            {s.rsi_signal === "overbought"
              ? signalBadge("超买", "bear")
              : s.rsi_signal === "oversold"
              ? signalBadge("超卖", "bull")
              : signalBadge("正常", "neutral")}
          </div>
          <div className="signal-hint" style={{ color: rsiHint.color }}>
            {rsiHint.icon} {rsiHint.text}
          </div>
        </div>

        {/* MACD */}
        <div className="signal-block">
          <div className="signal-row">
            <span className="a-label">MACD</span>
            {s.macd_signal === "golden_cross"
              ? signalBadge("金叉", "bull")
              : s.macd_signal === "dead_cross"
              ? signalBadge("死叉", "bear")
              : signalBadge("中性", "neutral")}
          </div>
          <div className="signal-hint" style={{ color: macdHint.color }}>
            {macdHint.icon} {macdHint.text}
          </div>
        </div>

        {/* MA 关系 */}
        <div className="signal-block">
          <div className="signal-row">
            <span className="a-label">MA5 / MA20 关系</span>
            {s.ma5_ma20_relation === "golden_cross"
              ? signalBadge("多头排列", "bull")
              : s.ma5_ma20_relation === "dead_cross"
              ? signalBadge("空头排列", "bear")
              : signalBadge("粘合", "neutral")}
          </div>
          <div className="signal-hint" style={{ color: maRelHint.color }}>
            {maRelHint.icon} {maRelHint.text}
          </div>
        </div>

        {/* 收盘 vs MA5 */}
        <div className="signal-block">
          <div className="signal-row">
            <span className="a-label">收盘价 vs MA5</span>
            {s.ma5_direction === "above_price"
              ? signalBadge("在MA5上方", "bull")
              : s.ma5_direction === "below_price"
              ? signalBadge("在MA5下方", "bear")
              : signalBadge("持平", "neutral")}
          </div>
          <div className="signal-hint" style={{ color: "var(--text-secondary)" }}>
            📍 {ma5DirHint.text}
          </div>
        </div>

        {/* 收盘 vs MA20 */}
        <div className="signal-block">
          <div className="signal-row">
            <span className="a-label">收盘价 vs MA20</span>
            {s.ma20_direction === "above_price"
              ? signalBadge("在MA20上方", "bull")
              : s.ma20_direction === "below_price"
              ? signalBadge("在MA20下方", "bear")
              : signalBadge("持平", "neutral")}
          </div>
          <div className="signal-hint" style={{ color: "var(--text-secondary)" }}>
            📍 {ma20DirHint.text}
          </div>
        </div>
      </div>

      {/* ── 最新指标数值 ── */}
      {lastInd && (
        <div className="analysis-section" style={{ minWidth: 160 }}>
          <div className="analysis-title">📋 最新指标值</div>
          <div className="analysis-signals">
            <div className="signal-row">
              <span className="a-label">MA5</span>
              <span className="a-value">{lastInd.ma5?.toFixed(2) ?? "--"}</span>
            </div>
            <div className="signal-row">
              <span className="a-label">MA20</span>
              <span className="a-value">{lastInd.ma20?.toFixed(2) ?? "--"}</span>
            </div>
            <div className="signal-row">
              <span className="a-label">MACD</span>
              <span className="a-value">{lastInd.macd?.toFixed(2) ?? "--"}</span>
            </div>
            <div className="signal-row">
              <span className="a-label">MACD 信号</span>
              <span className="a-value">{lastInd.macd_signal?.toFixed(2) ?? "--"}</span>
            </div>
          </div>
        </div>
      )}

      {/* ── 使用建议 ── */}
      <div className="analysis-section" style={{ minWidth: 200, maxWidth: 300 }}>
        <div className="analysis-title">💡 使用建议</div>
        <div className="analysis-tips">
          <ul>
            <li>技术指标是参考工具，不能替代基本面分析</li>
            <li>多个信号同向共振时参考价值更高</li>
            <li>RSI超买≠立即下跌，强势股可长期超买</li>
            <li>单日成交量异常放大需关注消息面</li>
            <li>均线金叉/死叉在震荡市容易频繁假信号</li>
            <li>建议结合公司财报、行业新闻综合判断</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
