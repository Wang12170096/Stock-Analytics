import { useState } from "react";
import ProfileCard from "./ProfileCard";
import WatchlistPanel from "./WatchlistPanel";
import TradeJournal from "./TradeJournal";

const TABS = [
  { id: "card", label: "个人名片" },
  { id: "watchlist", label: "自选股" },
  { id: "trades", label: "交易记录" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export default function ProfileView({ onSelect }: { onSelect?: (symbol: string) => void }) {
  const [tab, setTab] = useState<TabId>("card");

  return (
    <div className="profile-view fade-in">
      <div className="profile-tabs">
        {TABS.map((t) => (
          <button
            key={t.id}
            className={"profile-tab" + (tab === t.id ? " active" : "")}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="profile-content">
        {tab === "card" && <ProfileCard />}
        {tab === "watchlist" && <WatchlistPanel onSelect={onSelect} />}
        {tab === "trades" && <TradeJournal />}
      </div>
    </div>
  );
}
