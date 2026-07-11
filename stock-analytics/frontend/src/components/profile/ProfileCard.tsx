import { useState, useEffect } from "react";
import * as api from "../../api/socialApi";
import type { UserProfile } from "../../api/socialApi";

const EMOJI_OPTIONS = ["📈", "🐂", "🐻", "💰", "💎", "🚀", "📊", "🏦", "💹", "🦅", "🐉", "🔥", "⭐", "🎯", "💡", "🧠", "👑", "🤖", "🐯", "🦊"];

export default function ProfileCard() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ display_name: "", avatar_emoji: "📈", bio: "" });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.getProfile()
      .then((p) => {
        setProfile(p);
        setForm({ display_name: p.display_name, avatar_emoji: p.avatar_emoji, bio: p.bio || "" });
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      const updated = await api.updateProfile(form);
      setProfile(updated);
      setEditing(false);
    } catch (e: any) {
      alert(e.message || "保存失败");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="loading-container">
        <div className="loading-spinner" />
      </div>
    );
  }

  return (
    <div className="profile-card">
      {editing ? (
        <div className="profile-edit">
          <div className="form-group">
            <label className="form-label">选择头像</label>
            <div className="emoji-picker">
              {EMOJI_OPTIONS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  className={"emoji-option" + (form.avatar_emoji === emoji ? " selected" : "")}
                  onClick={() => setForm((f) => ({ ...f, avatar_emoji: emoji }))}
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">昵称</label>
            <input
              className="form-input"
              value={form.display_name}
              onChange={(e) => setForm((f) => ({ ...f, display_name: e.target.value }))}
              maxLength={50}
            />
          </div>
          <div className="form-group">
            <label className="form-label">简介</label>
            <textarea
              className="form-textarea"
              value={form.bio}
              onChange={(e) => setForm((f) => ({ ...f, bio: e.target.value }))}
              maxLength={500}
              rows={3}
              placeholder="介绍你自己..."
            />
          </div>
          <div className="form-actions">
            <button className="btn btn-secondary" onClick={() => setEditing(false)}>取消</button>
            <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
              {saving ? "保存中..." : "保存"}
            </button>
          </div>
        </div>
      ) : (
        <div className="profile-display">
          <div className="profile-avatar">{profile?.avatar_emoji || "📈"}</div>
          <h2 className="profile-name">{profile?.display_name || "投资者"}</h2>
          <p className="profile-bio">{profile?.bio || "还没有填写简介"}</p>
          <button className="btn btn-secondary" onClick={() => setEditing(true)}>
            编辑资料
          </button>
        </div>
      )}
    </div>
  );
}
