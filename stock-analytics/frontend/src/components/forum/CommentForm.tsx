import { useState } from "react";
import * as api from "../../api/socialApi";
import type { Comment } from "../../api/socialApi";

interface Props {
  postId: number;
  onAdded: (comment: Comment) => void;
}

export default function CommentForm({ postId, onAdded }: Props) {
  const [content, setContent] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;
    setSubmitting(true);
    try {
      const comment = await api.createComment(postId, { content: content.trim() });
      onAdded(comment);
      setContent("");
    } catch (e: any) {
      alert(e.message || "评论失败");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className="comment-form" onSubmit={handleSubmit}>
      <textarea
        className="form-textarea comment-input"
        placeholder="写评论..."
        value={content}
        onChange={(e) => setContent(e.target.value)}
        maxLength={2000}
        rows={3}
        required
      />
      <div className="comment-form-actions">
        <button type="submit" className="btn btn-primary btn-sm" disabled={submitting}>
          {submitting ? "发送中..." : "发送"}
        </button>
      </div>
    </form>
  );
}
