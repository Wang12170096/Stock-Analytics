import { useState } from "react";
import Sidebar from "./components/Sidebar";
import ChartView from "./components/ChartView";
import SearchView from "./components/SearchView";
import ForumView from "./components/forum/ForumView";
import ProfileView from "./components/profile/ProfileView";
import ToolboxView from "./components/tools/ToolboxView";

type ActiveView = "chart" | "search" | "tools" | "forum" | "profile";

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>("chart");
  const [pendingSymbol, setPendingSymbol] = useState<string | null>(null);

  const handleSearchSelect = (symbol: string) => {
    setPendingSymbol(symbol);
    setActiveView("chart");
  };

  return (
    <div className="app-shell">
      <Sidebar activeView={activeView} onNavigate={(v) => setActiveView(v as ActiveView)} />
      <div className="app-content">
        <header className="app-header">
          <div className="header-left" />
          <div className="header-center" />
          <div className="header-right" />
        </header>

        <main className="app-main">
          {activeView === "chart" && <ChartView key={pendingSymbol} initialSymbol={pendingSymbol} />}
          {activeView === "search" && <SearchView onSelect={handleSearchSelect} />}
          {activeView === "tools" && <ToolboxView />}
          {activeView === "forum" && <ForumView />}
          {activeView === "profile" && <ProfileView />}
        </main>

        <footer className="app-footer">
          <p>Stock Analytics Platform &copy; {new Date().getFullYear()} &mdash; 数据来源: 东方财富</p>
        </footer>
      </div>
    </div>
  );
}
