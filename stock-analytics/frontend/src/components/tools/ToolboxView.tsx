import { useState } from "react";
import TradeCalendar from "./TradeCalendar";
import PortfolioCards from "./PortfolioCards";
import StockNotes from "./StockNotes";
import CompoundCalc from "./CompoundCalc";

type TabId = "calendar" | "portfolio" | "notes" | "calculator";

const TABS: { id: TabId; label: string; icon: string }[] = [
  { id: "calendar", label: "交易日历", icon: "📅" },
  { id: "portfolio", label: "股池行情", icon: "📋" },
  { id: "notes", label: "快速笔记", icon: "📝" },
  { id: "calculator", label: "复利计算", icon: "🧮" },
];

export default function ToolboxView() {
  const [tab, setTab] = useState<TabId>("calendar");

  return (
    <div className="toolbox-view fade-in">
      <div className="toolbox-tabs">
        {TABS.map((t) => (
          <button
            key={t.id}
            className={"toolbox-tab" + (tab === t.id ? " active" : "")}
            onClick={() => setTab(t.id)}
          >
            <span>{t.icon}</span>
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      <div className="toolbox-content">
        {tab === "calendar" && <TradeCalendar />}
        {tab === "portfolio" && <PortfolioCards />}
        {tab === "notes" && <StockNotes />}
        {tab === "calculator" && <CompoundCalc />}
      </div>
    </div>
  );
}
