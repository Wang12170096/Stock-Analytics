import { useState, useEffect } from "react";
import * as api from "../../api/socialApi";
import type { PostDetail, Comment } from "../../api/socialApi";
import CommentForm from "./CommentForm";

interface Props {
  postId: number;
  onBack: () => void;
}

export default function PostDetail({ postId, onBack }: Props) {
  const [post, setPost] = useState<PostDetail | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getPost(postId);
      setPost(data);
      setComments(data.comments || []);
    } catch (e: any) {
      setError(e.message || "加载失败");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [postId]);

  if (loading) {
    return (
      <div className="loading-container">
        <div className="loading-spinner" />
        <p>加载中...</p>
      </div>
    );
  }

  if (error || !post) {
    return (
      <div className="error-container">
        <span>{error || "帖子不存在"}</span>
        <button onClick={onBack} className="retry-btn">返回</button>
      </div>
    );
  }

  const dateStr = new Date(post.created_at).toLocaleDateString("zh-CN", {
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <div className="post-detail fade-in">
      <button className="back-btn" onClick={onBack}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="15 18 9 12 15 6" />
        </svg>
        返回列表
      </button>

      <article className="post-article">
        <h2 className="post-article-title">{post.title}</h2>
        <div className="post-article-meta">
          <span>{post.author_name}</span>
          <span>{dateStr}</span>
        </div>
        <div className="post-article-content">{post.content}</div>
      </article>

      <section className="comments-section">
        <h3 className="comments-title">评论 ({comments.length})</h3>

        <div className="comment-list">
          {comments.map((c) => (
            <div key={c.id} className="comment-item">
              <div className="comment-header">
                <span className="comment-author">{c.author_name}</span>
                <span className="comment-date">
                  {new Date(c.created_at).toLocaleDateString("zh-CN", {
                    month: "short",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
              <p className="comment-content">{c.content}</p>
            </div>
          ))}
          {comments.length === 0 && (
            <p className="empty-state" style={{ padding: 20, fontSize: 14 }}>
              暂无评论，来说点什么吧
            </p>
          )}
        </div>

        <CommentForm
          postId={postId}
          onAdded={(c) => setComments((prev) => [...prev, c])}
        />
      </section>
    </div>
  );
}
