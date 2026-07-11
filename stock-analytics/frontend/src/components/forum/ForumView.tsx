import { useState, useEffect } from "react";
import * as api from "../../api/socialApi";
import type { Post } from "../../api/socialApi";
import PostCard from "./PostCard";
import PostDetail from "./PostDetail";

export default function ForumView() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const loadPosts = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getPosts();
      setPosts(data);
    } catch (e: any) {
      setError(e.message || "加载失败");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadPosts(); }, []);

  if (selectedId !== null) {
    return <PostDetail postId={selectedId} onBack={() => { setSelectedId(null); loadPosts(); }} />;
  }

  return (
    <div className="forum-view fade-in">
      <div className="forum-header">
        <h2 className="forum-title">社区论坛</h2>
        <span className="forum-subtitle">{posts.length} 篇帖子</span>
      </div>

      {loading && (
        <div className="loading-container">
          <div className="loading-spinner" />
          <p>加载中...</p>
        </div>
      )}

      {error && (
        <div className="error-container">
          <span>{error}</span>
          <button onClick={loadPosts} className="retry-btn">重试</button>
        </div>
      )}

      {!loading && !error && (
        <div className="post-list">
          {posts.map((p) => (
            <PostCard key={p.id} post={p} onClick={() => setSelectedId(p.id)} />
          ))}
          {posts.length === 0 && (
            <div className="empty-state">
              <span style={{ fontSize: 40 }}>💬</span>
              <p>还没有帖子，快来发表第一篇吧！</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
