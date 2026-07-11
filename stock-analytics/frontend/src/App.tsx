import { useState } from "react";
import Sidebar from "./components/Sidebar";
import ChartView from "./components/ChartView";
import SearchView from "./components/SearchView";
import ForumView from "./components/forum/ForumView";
import ProfileView from "./components/profile/ProfileView";
import ToolboxView from "./components/tools/ToolboxView";
import "./app.css";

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
          <div className="header-left">
            <div className="app-logo">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
              </svg>
              <h1>Stock Analytics</h1>
            </div>
          </div>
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
