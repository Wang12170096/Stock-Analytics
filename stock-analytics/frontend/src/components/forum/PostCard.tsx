import type { Post } from "../../api/socialApi";

interface Props {
  post: Post;
  onClick: () => void;
}

export default function PostCard({ post, onClick }: Props) {
  const preview =
    post.content.length > 120
      ? post.content.slice(0, 120) + "..."
      : post.content;

  const dateStr = new Date(post.created_at).toLocaleDateString("zh-CN", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  return (
    <button className="post-card" onClick={onClick}>
      <div className="post-card-top">
        <h3 className="post-card-title">{post.title}</h3>
        <span className="post-card-comments">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          </svg>
          {post.comment_count}
        </span>
      </div>
      <p className="post-card-preview">{preview}</p>
      <div className="post-card-meta">
        <span className="post-card-author">{post.author_name}</span>
        <span className="post-card-date">{dateStr}</span>
      </div>
    </button>
  );
}
