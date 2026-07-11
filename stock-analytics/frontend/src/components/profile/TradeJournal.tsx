import { useState, useEffect } from "react";
import * as api from "../../api/socialApi";
import type { TradeRecord } from "../../api/socialApi";

const emptyForm = {
  symbol: "",
  type: "buy" as "buy" | "sell",
  price: "",
  quantity: "",
  trade_date: new Date().toISOString().split("T")[0],
  notes: "",
};

export default function TradeJournal() {
  const [trades, setTrades] = useState<TradeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [submitting, setSubmitting] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const data = await api.getTrades();
      setTrades(data);
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.symbol || !form.price || !form.quantity) return;
    setSubmitting(true);
    try {
      const trade = await api.createTrade({
        symbol: form.symbol.trim(),
        type: form.type,
        price: Number(form.price),
        quantity: Number(form.quantity),
        trade_date: form.trade_date,
        notes: form.notes || null,
      });
      setTrades((prev) => [trade, ...prev]);
      setForm(emptyForm);
      setShowForm(false);
    } catch (e: any) {
      alert(e.message || "添加失败");
    } finally {
      setSubmitting(false);
    }
  };

  const totalAmount = trades.reduce((sum, t) => {
    const val = t.price * t.quantity;
    return t.type === "buy" ? sum + val : sum - val;
  }, 0);

  if (loading) {
    return (
      <div className="loading-container">
        <div className="loading-spinner" />
      </div>
    );
  }

  return (
    <div className="trade-journal">
      <div className="trade-summary">
        <div className="trade-summary-item">
          <span className="trade-summary-label">交易次数</span>
          <span className="trade-summary-value">{trades.length}</span>
        </div>
        <div className="trade-summary-item">
          <span className="trade-summary-label">买入笔数</span>
          <span className="trade-summary-value" style={{ color: "var(--green)" }}>
            {trades.filter((t) => t.type === "buy").length}
          </span>
        </div>
        <div className="trade-summary-item">
          <span className="trade-summary-label">卖出笔数</span>
          <span className="trade-summary-value" style={{ color: "var(--red)" }}>
            {trades.filter((t) => t.type === "sell").length}
          </span>
        </div>
        <div className="trade-summary-item">
          <span className="trade-summary-label">净投入 (元)</span>
          <span className="trade-summary-value">
            {totalAmount.toLocaleString()}
          </span>
        </div>
      </div>

      <div style={{ marginBottom: 16 }}>
        {!showForm ? (
          <button className="btn btn-primary" onClick={() => setShowForm(true)}>
            + 新交易
          </button>
        ) : (
          <form className="trade-form" onSubmit={handleSubmit}>
            <h4 className="form-section-title">记录新交易</h4>
            <div className="trade-form-row">
              <div className="form-group" style={{ flex: 1 }}>
                <label className="form-label">股票代码</label>
                <input className="form-input" value={form.symbol} onChange={(e) => setForm((f) => ({ ...f, symbol: e.target.value }))} placeholder="600519" required />
              </div>
              <div className="form-group" style={{ flex: 1 }}>
                <label className="form-label">类型</label>
                <select className="form-input" value={form.type} onChange={(e) => setForm((f) => ({ ...f, type: e.target.value as "buy" | "sell" }))}>
                  <option value="buy">买入</option>
                  <option value="sell">卖出</option>
                </select>
              </div>
            </div>
            <div className="trade-form-row">
              <div className="form-group" style={{ flex: 1 }}>
                <label className="form-label">价格</label>
                <input className="form-input" type="number" step="0.01" value={form.price} onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))} placeholder="0.00" required />
              </div>
              <div className="form-group" style={{ flex: 1 }}>
                <label className="form-label">数量（股）</label>
                <input className="form-input" type="number" value={form.quantity} onChange={(e) => setForm((f) => ({ ...f, quantity: e.target.value }))} placeholder="100" required />
              </div>
              <div className="form-group" style={{ flex: 1 }}>
                <label className="form-label">日期</label>
                <input className="form-input" type="date" value={form.trade_date} onChange={(e) => setForm((f) => ({ ...f, trade_date: e.target.value }))} required />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">备注（可选）</label>
              <input className="form-input" value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} placeholder="交易原因或备注" />
            </div>
            <div className="form-actions">
              <button type="button" className="btn btn-secondary" onClick={() => setShowForm(false)}>取消</button>
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                {submitting ? "保存中..." : "记录交易"}
              </button>
            </div>
          </form>
        )}
      </div>

      {trades.length === 0 ? (
        <div className="empty-state">
          <span style={{ fontSize: 40 }}>📋</span>
          <p>还没有交易记录</p>
        </div>
      ) : (
        <div className="trade-list">
          {trades.map((t) => (
            <div key={t.id} className="trade-item">
              <div className="trade-item-main">
                <span className="trade-symbol">{t.symbol}</span>
                <span className={"trade-badge" + (t.type === "buy" ? " badge-buy" : " badge-sell")}>
                  {t.type === "buy" ? "买入" : "卖出"}
                </span>
                <span className="trade-price">{t.price.toFixed(2)}</span>
                <span className="trade-qty">{t.quantity} 股</span>
                <span className="trade-total">
                  {(t.price * t.quantity).toLocaleString()} 元
                </span>
              </div>
              <div className="trade-item-meta">
                <span>{t.trade_date}</span>
                {t.notes && <span className="trade-notes">{t.notes}</span>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
