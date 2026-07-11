import { useState, useMemo } from "react";

export default function CompoundCalc() {
  const [principal, setPrincipal] = useState(100000);
  const [rate, setRate] = useState(10);
  const [years, setYears] = useState(10);
  const [monthly, setMonthly] = useState(0);

  const result = useMemo(() => {
    const r = rate / 100;
    const n = years;
    let total = principal;
    const detail: { year: number; start: number; interest: number; end: number; monthlyTotal: number }[] = [];
    let monthlyTotal = 0;

    for (let y = 1; y <= n; y++) {
      const start = total;
      const yearInterest = total * r;
      total += yearInterest;
      // Monthly investment added at end of year (compounded at same rate)
      if (monthly > 0) {
        const monthlyInvested = monthly * 12;
        const monthReturn = monthlyInvested * r; // simplified: treat annual investment invested at year start
        total += monthlyInvested + monthReturn;
        monthlyTotal += monthlyInvested;
      }
      detail.push({ year: y, start: Math.round(start), interest: Math.round(yearInterest), end: Math.round(total), monthlyTotal: Math.round(monthlyTotal) });
    }

    return { total: Math.round(total), totalInterest: Math.round(total - principal - monthlyTotal), detail };
  }, [principal, rate, years, monthly]);

  return (
    <div style={{ maxWidth: 700 }}>
      <h3 style={{ fontSize: 16, fontWeight: 700, color: "var(--text-primary)", marginBottom: 18 }}>🧮 复利计算器</h3>

      <div className="calc-form" style={{ background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: "var(--radius)", padding: 20, marginBottom: 20 }}>
        <div className="calc-grid">
          <div className="form-group">
            <label className="form-label">本金 (元)</label>
            <input className="form-input" type="number" value={principal} onChange={(e) => setPrincipal(Number(e.target.value))} min={0} />
          </div>
          <div className="form-group">
            <label className="form-label">年化收益率 (%)</label>
            <input className="form-input" type="number" value={rate} onChange={(e) => setRate(Number(e.target.value))} min={0} max={100} step={0.5} />
          </div>
          <div className="form-group">
            <label className="form-label">投资年限 (年)</label>
            <input className="form-input" type="number" value={years} onChange={(e) => setYears(Number(e.target.value))} min={1} max={50} />
          </div>
          <div className="form-group">
            <label className="form-label">每月定投 (元)</label>
            <input className="form-input" type="number" value={monthly} onChange={(e) => setMonthly(Number(e.target.value))} min={0} />
          </div>
        </div>
      </div>

      {/* Summary */}
      <div className="calc-summary" style={{ display: "flex", gap: 16, flexWrap: "wrap", marginBottom: 20 }}>
        <div className="calc-stat" style={{ background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: "var(--radius)", padding: "14px 20px", flex: 1, minWidth: 130 }}>
          <div style={{ fontSize: 12, color: "var(--text-muted)" }}>最终总资产</div>
          <div style={{ fontSize: 22, fontWeight: 700, color: "var(--accent)" }}>{result.total.toLocaleString()}</div>
        </div>
        <div className="calc-stat" style={{ background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: "var(--radius)", padding: "14px 20px", flex: 1, minWidth: 130 }}>
          <div style={{ fontSize: 12, color: "var(--text-muted)" }}>总收益</div>
          <div style={{ fontSize: 22, fontWeight: 700, color: "var(--green)" }}>+{result.totalInterest.toLocaleString()}</div>
        </div>
        <div className="calc-stat" style={{ background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: "var(--radius)", padding: "14px 20px", flex: 1, minWidth: 130 }}>
          <div style={{ fontSize: 12, color: "var(--text-muted)" }}>总投入本金</div>
          <div style={{ fontSize: 22, fontWeight: 700, color: "var(--text-primary)" }}>{(principal + monthly * 12 * years).toLocaleString()}</div>
        </div>
      </div>

      {/* Detail table */}
      <div style={{ overflowX: "auto" }}>
        <table className="calc-table">
          <thead>
            <tr>
              <th>年份</th>
              <th>年初本金</th>
              <th>当年收益</th>
              <th>定投累计</th>
              <th>年末总资产</th>
            </tr>
          </thead>
          <tbody>
            {result.detail.map((d) => (
              <tr key={d.year}>
                <td>{d.year}</td>
                <td>{d.start.toLocaleString()}</td>
                <td style={{ color: "var(--green)" }}>+{d.interest.toLocaleString()}</td>
                <td>{d.monthlyTotal.toLocaleString()}</td>
                <td style={{ fontWeight: 700 }}>{d.end.toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
