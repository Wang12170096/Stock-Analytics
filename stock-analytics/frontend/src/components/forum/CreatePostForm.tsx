import { useState } from "react";
import * as api from "../../api/socialApi";
import type { Post } from "../../api/socialApi";

interface Props {
  onCreated: (post: Post) => void;
  onCancel: () => void;
}

export default function CreatePostForm({ onCreated, onCancel }: Props) {
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    setSubmitting(true);
    try {
      const post = await api.createPost({ title: title.trim(), content: content.trim() });
      onCreated(post);
    } catch (e: any) {
      alert(e.message || "发帖失败");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className="create-post-form" onSubmit={handleSubmit}>
      <h3 className="form-section-title">发布新帖</h3>
      <div className="form-group">
        <input
          className="form-input"
          type="text"
          placeholder="标题"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={200}
          required
        />
      </div>
      <div className="form-group">
        <textarea
          className="form-textarea"
          placeholder="分享你的观点..."
          value={content}
          onChange={(e) => setContent(e.target.value)}
          maxLength={5000}
          rows={5}
          required
        />
      </div>
      <div className="form-actions">
        <button type="button" className="btn btn-secondary" onClick={onCancel}>
          取消
        </button>
        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting ? "发布中..." : "发布"}
        </button>
      </div>
    </form>
  );
}
