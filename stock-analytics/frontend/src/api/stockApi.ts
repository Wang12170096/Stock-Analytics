const API_BASE = "/api";
const FETCH_TIMEOUT = 15000;

export interface StockPrice { symbol: string; trading_date: string; open: number; high: number; low: number; close: number; volume: number; }
export interface Indicator { symbol: string; trading_date: string; ma5: number | null; ma20: number | null; rsi: number | null; macd: number | null; macd_signal: number | null; macd_hist: number | null; }
export interface Prediction { symbol: string; target_date: string; predicted_price: number; lower_bound: number; upper_bound: number; model_name: string; }
export interface StockDetail { symbol: string; prices: StockPrice[]; indicators: Indicator[]; prediction: Prediction[] | null; }
export interface SearchResult { symbol: string; name: string; exchange: string; }
export interface PredictResponse { symbol: string; predictions: Prediction[]; disclaimer: string; }
export interface PopularStock { symbol: string; name: string; exchange: string; }
export interface AnalysisData {
  symbol: string; trading_days: number; date_range: [string, string];
  latest_close: number; price_change: number; price_change_pct: number;
  period_high: number; period_low: number; avg_volume: number; daily_volatility_pct: number;
  signals: { rsi_value: number | null; rsi_signal: string; macd_signal: string; ma5_direction: string; ma20_direction: string; ma5_ma20_relation: string; };
}

export interface ResearchDataPoint { label: string; value: string }
export interface ResearchDimension {
  key: string; name: string; icon: string; weight: number;
  available: boolean; score?: number; level?: string;
  data_points?: ResearchDataPoint[]; reasoning?: string; reason?: string;
}
export interface ResearchReport {
  symbol: string;
  generated_at: string;
  composite_score: number;
  conclusion: { label: string; icon: string; hint: string };
  confidence: { level: string; coverage_pct: number; available: string };
  summary: string;
  fundamentals?: {
    latest_close?: number;
    circulating_mktcap_yi?: number;
    pe_ttm?: number;
    pb?: number;
  };
  dimensions: ResearchDimension[];
  unavailable: { name: string; reason: string }[];
  methodology: string;
  disclaimer: string;
}

export interface MarketSnapshotRow {
  symbol: string; name: string; price: number | null;
  change_pct: number | null; volume: number | null; amount: number | null;
}
export interface MarketOverview {
  total: number;
  as_of: string;
  source?: string;
  note?: string;
  summary: { up: number; down: number; flat: number; limit_up: number; limit_down: number; up_ratio_pct: number };
  gainers: MarketSnapshotRow[];
  losers: MarketSnapshotRow[];
  active: MarketSnapshotRow[];
  amount_rank: MarketSnapshotRow[];
}

async function fetchWithTimeout(url: string, timeoutMs = FETCH_TIMEOUT): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const resp = await fetch(url, { signal: ctrl.signal });
    return resp;
  } finally {
    clearTimeout(timer);
  }
}

async function handleResponse<T>(resp: Response): Promise<T> {
  if (!resp.ok) {
    const body = await resp.json().catch(() => ({ detail: "" }));
    const msg = body.detail || (resp.status === 0 ? "无法连接后端，请确认后端已启动 (port 8000)" : `HTTP ${resp.status}`);
    throw new Error(msg);
  }
  return resp.json();
}

export async function getPopularStocks(): Promise<PopularStock[]> {
  const resp = await fetchWithTimeout(API_BASE + "/stocks/popular", 5000);
  return (await handleResponse<{ stocks: PopularStock[] }>(resp)).stocks;
}

export interface QuoteItem {
  symbol: string; close: number; change: number;
  change_pct: number; limit_warn: string | null;
}
export async function getBatchQuotes(symbols: string[]): Promise<QuoteItem[]> {
  if (!symbols.length) return [];
  const resp = await fetchWithTimeout(API_BASE + "/stocks/batch?symbols=" + encodeURIComponent(symbols.join(",")), 10000);
  return (await handleResponse<{ stocks: QuoteItem[] }>(resp)).stocks;
}
export async function searchStocks(query: string): Promise<SearchResult[]> {
  const resp = await fetchWithTimeout(API_BASE + "/stocks/search?q=" + encodeURIComponent(query), 45000);
  return (await handleResponse<{ results: SearchResult[] }>(resp)).results;
}
export async function getStockDetail(symbol: string, startDate?: string, endDate?: string): Promise<StockDetail> {
  const params = new URLSearchParams();
  if (startDate) params.set("start_date", startDate);
  if (endDate) params.set("end_date", endDate);
  const qs = params.toString();
  const resp = await fetchWithTimeout(API_BASE + "/stocks/" + symbol + (qs ? "?" + qs : ""), FETCH_TIMEOUT);
  return handleResponse<StockDetail>(resp);
}
export async function getPrediction(symbol: string, days = 5): Promise<PredictResponse> {
  const resp = await fetchWithTimeout(API_BASE + "/stocks/" + symbol + "/predict?days=" + days, FETCH_TIMEOUT);
  return handleResponse<PredictResponse>(resp);
}
export async function getAnalysis(symbol: string): Promise<AnalysisData> {
  const resp = await fetchWithTimeout(API_BASE + "/stocks/" + symbol + "/analysis", FETCH_TIMEOUT);
  return handleResponse<AnalysisData>(resp);
}
export async function getResearch(symbol: string): Promise<ResearchReport> {
  const resp = await fetchWithTimeout(API_BASE + "/stocks/" + symbol + "/research", 90000);
  return handleResponse<ResearchReport>(resp);
}
export async function getMarketOverview(limit = 20): Promise<MarketOverview> {
  const resp = await fetchWithTimeout(API_BASE + "/market/overview?limit=" + limit, 90000);
  return handleResponse<MarketOverview>(resp);
}
