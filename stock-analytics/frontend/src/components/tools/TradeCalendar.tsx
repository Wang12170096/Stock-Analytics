import { useMemo } from "react";

/** Generate a simple yearly trading calendar. */
export default function TradeCalendar() {
  const today = new Date();
  const currentYear = today.getFullYear();
  const currentMonth = today.getMonth();

  const months = useMemo(() => {
    const result: { month: number; year: number; days: (number | null)[] }[] = [];
    for (let m = 0; m < 12; m++) {
      const year = currentYear;
      const first = new Date(year, m, 1);
      const last = new Date(year, m + 1, 0);
      const daysInMonth = last.getDate();
      const startDay = first.getDay(); // 0=Sun
      const days: (number | null)[] = [];
      for (let i = 0; i < startDay; i++) days.push(null);
      for (let d = 1; d <= daysInMonth; d++) days.push(d);
      result.push({ month: m, year, days });
    }
    return result;
  }, [currentYear]);

  const MONTH_NAMES = ["一月","二月","三月","四月","五月","六月","七月","八月","九月","十月","十一月","十二月"];

  const isHoliday = (day: number | null, month: number): boolean => {
    if (day === null) return false;
    const d = new Date(currentYear, month, day);
    const wd = d.getDay();
    return wd === 0 || wd === 6;
  };

  const isToday = (day: number | null, month: number): boolean => {
    if (day === null) return false;
    return day === today.getDate() && month === currentMonth;
  };

  return (
    <div style={{ maxWidth: 900 }}>
      <div style={{ marginBottom: 14, display: "flex", gap: 12, alignItems: "center" }}>
        <h3 style={{ fontSize: 16, fontWeight: 700, color: "var(--text-primary)" }}>{currentYear}年 A股交易日历</h3>
        <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
          🟢 交易日 &nbsp;·&nbsp; ⚪ 休市 &nbsp;·&nbsp; 🔵 今天
        </span>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16 }}>
        {months.map(({ month, days }) => (
          <div key={month} style={{ background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: "var(--radius)", padding: 12 }}>
            <div style={{ fontWeight: 700, fontSize: 14, color: "var(--text-primary)", textAlign: "center", marginBottom: 8 }}>
              {MONTH_NAMES[month]}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 2, textAlign: "center", fontSize: 11, color: "var(--text-muted)", marginBottom: 4 }}>
              {["日","一","二","三","四","五","六"].map((wd) => <div key={wd} style={{ fontWeight: 600 }}>{wd}</div>)}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 2 }}>
              {days.map((d, i) => {
                const holiday = isHoliday(d, month);
                const now = isToday(d, month);
                return (
                  <div key={i} style={{
                    textAlign: "center", padding: "3px 0", fontSize: 12, borderRadius: 4,
                    background: now ? "var(--accent)" : holiday ? "transparent" : "rgba(16,185,129,0.08)",
                    color: now ? "#fff" : holiday ? "var(--text-muted)" : "var(--text-primary)",
                    fontWeight: now ? 700 : holiday ? 400 : 500,
                  }}>
                    {d ?? ""}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
