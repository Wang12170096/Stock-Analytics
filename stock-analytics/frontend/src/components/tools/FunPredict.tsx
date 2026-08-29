/** 趣味预测 - ARIMA 模型娱乐版。
 *  娱乐功能:用统计模型画一条"脑洞预测线",仅供娱乐,准确率约等于掷硬币。
 */
import { useEffect, useState } from "react";
import * as api from "../../api/stockApi";
import type { Prediction } from "../../api/stockApi";

export default function FunPredict() {
  const [symbol, setSymbol] = useState("600519");
  const [days, setDays] = useState(5);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<Prediction[] | null>(null);
  const [tipIdx, setTipIdx] = useState(0);

  const TIPS = [
    "本预测由统计学模型生成,准确率约等于掷硬币 🪙",
    "如果预测有用,作者早就财务自由了 😅",
    "历史走势是随机漫步的,模型只是画出想象线 ✏️",
    "本页面唯一确定的事:看完你会想喝杯奶茶 🧋",
    "预测仅供参考,参考的意思是:看看就好 👀",
  ];

  useEffect(() => {
    const timer = setInterval(() => setTipIdx((i) => (i + 1) % TIPS.length), 4000);
    return () => clearInterval(timer);
  }, []);

  const run = async (sym: string, d: number) => {
    setLoading(true);
    setError(null);
    try {
      const resp = await api.getPrediction(sym, d);
      setData(resp.predictions);
    } catch (e) {
      setError(e instanceof Error ? e.message : "获取失败,试试热门股票如 600519");
      setData(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    run(symbol, days);
  }, []); // initial load

  return (
    <div className="fun-predict fade-in">
      <div className="fun-predict-header">
        <span className="fun-predict-title">🎲 AI 趣味预测</span>
        <span className="fun-predict-badge">娱乐功能 · 图一乐</span>
      </div>

      <div className="fun-predict-controls">
        <input
          className="form-input"
          style={{ width: 120 }}
          value={symbol}
          onChange={(e) => setSymbol(e.target.value.toUpperCase().trim())}
          placeholder="股票代码"
        />
        <select
          className="form-input"
          style={{ width: 90 }}
          value={days}
          onChange={(e) => setDays(Number(e.target.value))}
        >
          {[3, 5, 10].map((n) => (
            <option key={n} value={n}>未来{n}天</option>
          ))}
        </select>
        <button className="btn btn-primary btn-sm" onClick={() => run(symbol, days)} disabled={loading || !symbol}>
          {loading ? "推演中..." : "开一卦"}
        </button>
      </div>

      <div className="fun-predict-tip">💬 {TIPS[tipIdx]}</div>

      {error && <div className="error-container">{error}</div>}

      {data && data.length > 0 && (
        <div className="fun-predict-result">
          <div className="fun-predict-line">
            {data.map((p, i) => (
              <div key={p.target_date} className="fun-predict-point">
                <div className="fun-predict-date">{p.target_date.slice(5)}</div>
                <div className="fun-predict-bar" style={{ height: `${Math.max(18, Math.abs(p.predicted_price - (data[0]?.predicted_price ?? 0)) * 2 + 18)}px` }} />
                <div className="fun-predict-price">{p.predicted_price.toFixed(2)}</div>
              </div>
            ))}
          </div>
          <div className="fun-predict-note">
            🎯 {symbol} 未来 {days} 个交易日的"脑洞轨迹":起点 {data[0].predicted_price.toFixed(2)},终点 {data[data.length - 1].predicted_price.toFixed(2)}。
            <br />
            <span className="fun-predict-disclaimer">基于 ARIMA(5,1,0) 统计模型,仅供娱乐,不构成任何投资建议。</span>
          </div>
        </div>
      )}
    </div>
  );
}
