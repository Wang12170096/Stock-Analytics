const API_BASE = "/api";
const FETCH_TIMEOUT = 15000;

/* ── Types ── */

export interface Post {
  id: number;
  title: string;
  content: string;
  author_name: string;
  created_at: string;
  comment_count: number;
}

export interface PostDetail {
  id: number;
  title: string;
  content: string;
  author_name: string;
  created_at: string;
  comments: Comment[];
}

export interface Comment {
  id: number;
  post_id: number;
  content: string;
  author_name: string;
  created_at: string;
}

export interface WatchlistItem {
  id: number;
  symbol: string;
  added_at: string;
}

export interface TradeRecord {
  id: number;
  symbol: string;
  type: string;
  price: number;
  quantity: number;
  trade_date: string;
  notes: string | null;
  created_at: string;
}

export interface UserProfile {
  id: number;
  display_name: string;
  avatar_emoji: string;
  bio: string | null;
  updated_at: string;
}

export interface CreatePostPayload {
  title: string;
  content: string;
  author_name?: string;
}

export interface CreateCommentPayload {
  content: string;
  author_name?: string;
}

export interface CreateTradePayload {
  symbol: string;
  type: "buy" | "sell";
  price: number;
  quantity: number;
  trade_date: string;
  notes?: string | null;
}

export interface UpdateProfilePayload {
  display_name: string;
  avatar_emoji: string;
  bio: string;
}

/* ── Notes ── */

export interface NoteItem {
  id: number;
  symbol: string;
  content: string;
  created_at: string;
  updated_at: string;
}

export interface CreateNotePayload {
  symbol: string;
  content: string;
}

/* ── Helpers ── */

async function fetchWithTimeout(url: string, timeoutMs = FETCH_TIMEOUT): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function handleResponse<T>(resp: Response): Promise<T> {
  if (!resp.ok) {
    const body = await resp.json().catch(() => ({ detail: "" }));
    const msg = body.detail || (resp.status === 0 ? "无法连接后端" : `HTTP ${resp.status}`);
    throw new Error(msg);
  }
  return resp.json();
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const resp = await fetchWithTimeout(API_BASE + path, FETCH_TIMEOUT);
  return handleResponse<T>(resp);
}

async function postJson<T>(path: string, body: unknown): Promise<T> {
  const resp = await fetchWithTimeout(API_BASE + path, FETCH_TIMEOUT);
  // need fetch POST... wait, the generic helpers need to support POST too

  return handleResponse<T>(resp);
}

/* ── Generic request helpers ── */

async function get<T>(path: string): Promise<T> {
  const resp = await fetchWithTimeout(API_BASE + path, FETCH_TIMEOUT);
  return handleResponse<T>(resp);
}

async function apiPost<T>(path: string, body: unknown): Promise<T> {
  const resp = await fetch(API_BASE + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: new AbortController().signal,
  });
  return handleResponse<T>(resp);
}

async function apiPut<T>(path: string, body: unknown): Promise<T> {
  const resp = await fetch(API_BASE + path, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: new AbortController().signal,
  });
  return handleResponse<T>(resp);
}

async function apiDelete(path: string): Promise<void> {
  const resp = await fetch(API_BASE + path, {
    method: "DELETE",
    signal: new AbortController().signal,
  });
  if (!resp.ok) {
    const body = await resp.json().catch(() => ({ detail: "" }));
    throw new Error(body.detail || `HTTP ${resp.status}`);
  }
}

/* ── Forum API ── */

export function getPosts(): Promise<Post[]> {
  return get("/forum/posts");
}

export function getPost(postId: number): Promise<PostDetail> {
  return get(`/forum/posts/${postId}`);
}

export function createPost(payload: CreatePostPayload): Promise<Post> {
  return apiPost("/forum/posts", payload);
}

export function createComment(postId: number, payload: CreateCommentPayload): Promise<Comment> {
  return apiPost(`/forum/posts/${postId}/comments`, payload);
}

/* ── Watchlist API ── */

export function getWatchlist(): Promise<WatchlistItem[]> {
  return get("/watchlist");
}

export function addToWatchlist(symbol: string): Promise<WatchlistItem> {
  return apiPost("/watchlist", { symbol });
}

export function removeFromWatchlist(symbol: string): Promise<void> {
  return apiDelete(`/watchlist/${symbol}`);
}

/* ── Trade API ── */

export function getTrades(): Promise<TradeRecord[]> {
  return get("/trades");
}

export function createTrade(payload: CreateTradePayload): Promise<TradeRecord> {
  return apiPost("/trades", payload);
}

/* ── Profile API ── */

export function getProfile(): Promise<UserProfile> {
  return get("/profile");
}

export function updateProfile(payload: UpdateProfilePayload): Promise<UserProfile> {
  return apiPut("/profile", payload);
}

/* ── Notes API ── */

export function getNotes(): Promise<NoteItem[]> {
  return get("/notes");
}

export function createNote(payload: CreateNotePayload): Promise<NoteItem> {
  return apiPost("/notes", payload);
}

export function deleteNote(id: number): Promise<void> {
  return apiDelete(`/notes/${id}`);
}
