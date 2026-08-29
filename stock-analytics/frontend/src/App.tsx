import { useState } from "react";
import Sidebar from "./components/Sidebar";
import ChartView from "./components/ChartView";
import SearchView from "./components/SearchView";
import MarketView from "./components/MarketView";
import ForumView from "./components/forum/ForumView";
import ProfileView from "./components/profile/ProfileView";
import ToolboxView from "./components/tools/ToolboxView";
import "./app.css";

type ActiveView = "chart" | "search" | "market" | "tools" | "forum" | "profile";

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>("chart");
  const [pendingSymbol, setPendingSymbol] = useState<string | null>(null);
  // 已访问过的视图保持挂载(不重加载),仅切换显示
  const [visited, setVisited] = useState<Set<ActiveView>>(new Set(["chart"]));

  const handleSearchSelect = (symbol: string) => {
    setPendingSymbol(symbol);
    setActiveView("chart");
  };

  const navigate = (v: ActiveView) => {
    setActiveView(v);
    setVisited((prev) => {
      if (prev.has(v)) return prev;
      const next = new Set(prev);
      next.add(v);
      return next;
    });
  };

  const paneCls = (v: ActiveView) => "view-pane" + (activeView === v ? " active" : "");

  return (
    <div className="app-shell">
      <Sidebar activeView={activeView} onNavigate={(v) => navigate(v as ActiveView)} />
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
          <div className={paneCls("chart")}>
            <ChartView initialSymbol={pendingSymbol} />
          </div>
          {visited.has("search") && (
            <div className={paneCls("search")}>
              <SearchView onSelect={handleSearchSelect} />
            </div>
          )}
          {visited.has("market") && (
            <div className={paneCls("market")}>
              <MarketView onSelect={handleSearchSelect} />
            </div>
          )}
          {visited.has("tools") && (
            <div className={paneCls("tools")}>
              <ToolboxView />
            </div>
          )}
          {visited.has("forum") && (
            <div className={paneCls("forum")}>
              <ForumView />
            </div>
          )}
          {visited.has("profile") && (
            <div className={paneCls("profile")}>
              <ProfileView onSelect={handleSearchSelect} />
            </div>
          )}
        </main>

        <footer className="app-footer">
          <p>Stock Analytics Platform &copy; {new Date().getFullYear()} — 数据来源: 新浪财经 / 东方财富 / 百度股市通</p>
        </footer>
      </div>
    </div>
  );
}
