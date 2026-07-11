import { useState, useEffect, useCallback } from "react";
import * as api from "../../api/socialApi";
import type { NoteItem } from "../../api/socialApi";

export default function StockNotes() {
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [symbol, setSymbol] = useState("");
  const [content, setContent] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await api.getNotes();
      setNotes(data);
    } catch { /* silent */ }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleSubmit = async () => {
    if (!symbol.trim() || !content.trim()) return;
    setSubmitting(true);
    try {
      const note = await api.createNote({ symbol: symbol.trim(), content: content.trim() });
      setNotes((prev) => [note, ...prev]);
      setSymbol("");
      setContent("");
    } catch (e: any) {
      alert(e.message || "保存失败");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await api.deleteNote(id);
      setNotes((prev) => prev.filter((n) => n.id !== id));
    } catch (e: any) {
      alert(e.message || "删除失败");
    }
  };

  // Group notes by symbol
  const grouped: Record<string, NoteItem[]> = {};
  for (const n of notes) {
    if (!grouped[n.symbol]) grouped[n.symbol] = [];
    grouped[n.symbol].push(n);
  }

  if (loading) {
    return <div className="loading-container"><div className="loading-spinner" /></div>;
  }

  return (
    <div className="notes-view">
      {/* Add form */}
      <div className="notes-add">
        <div className="notes-add-row">
          <input
            className="form-input"
            style={{ width: 110, flexShrink: 0 }}
            placeholder="股票代码"
            value={symbol}
            onChange={(e) => setSymbol(e.target.value)}
          />
          <input
            className="form-input"
            style={{ flex: 1 }}
            placeholder="记录你的想法..."
            value={content}
            onChange={(e) => setContent(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
          />
          <button className="btn btn-primary btn-sm" onClick={handleSubmit} disabled={submitting}>
            {submitting ? "保存中..." : "保存"}
          </button>
        </div>
      </div>

      {/* Notes list */}
      {Object.keys(grouped).length === 0 ? (
        <div className="empty-state">
          <span style={{ fontSize: 40 }}>📝</span>
          <p>还没有笔记</p>
        </div>
      ) : (
        <div className="notes-list">
          {Object.entries(grouped).map(([sym, symNotes]) => (
            <div key={sym} className="notes-group">
              <div className="notes-group-header">{sym}</div>
              {symNotes.map((n) => (
                <div key={n.id} className="notes-item" onClick={() => handleDelete(n.id)} title="点击删除">
                  <div className="notes-item-content">{n.content}</div>
                  <div className="notes-item-date">
                    {new Date(n.updated_at).toLocaleDateString("zh-CN")}
                    <span className="notes-item-del">删除</span>
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
