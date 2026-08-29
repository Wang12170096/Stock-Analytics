import { useState, useCallback, useRef } from 'react'
import type { StockDetail, ResearchReport } from '../api/stockApi'
import * as api from '../api/stockApi'

export interface AnalysisData {
  trading_days: number;
  date_range: [string, string];
  latest_close: number;
  price_change: number;
  price_change_pct: number;
  period_high: number;
  period_low: number;
  avg_volume: number;
  daily_volatility_pct: number;
  signals: {
    rsi_value: number | null;
    rsi_signal: string;
    macd_signal: string;
    ma5_direction: string;
    ma20_direction: string;
    ma5_ma20_relation: string;
  };
}

interface StockDataState {
  loading: boolean
  researchLoading: boolean
  error: string | null
  symbol: string
  detail: StockDetail | null
  research: ResearchReport | null
  analysis: AnalysisData | null
}

export function useStockData() {
  const [state, setState] = useState<StockDataState>({
    loading: false,
    researchLoading: false,
    error: null,
    symbol: '',
    detail: null,
    research: null,
    analysis: null,
  })
  const abortRef = useRef<AbortController | null>(null)
  const researchSeq = useRef(0)

  const fetchData = useCallback(async (symbol: string, startDate?: string, endDate?: string) => {
    if (!symbol.trim()) return

    if (abortRef.current) abortRef.current.abort()
    abortRef.current = new AbortController()

    const sym = symbol.toUpperCase().trim()
    const seq = ++researchSeq.current
    // 图表与统计(快)与多维研判(慢)解耦:先出图表,研判异步返回
    setState(prev => ({ ...prev, loading: true, error: null, symbol: sym, research: null, researchLoading: true }))

    try {
      const [detail, analysis] = await Promise.all([
        api.getStockDetail(sym, startDate, endDate),
        api.getAnalysis(sym).catch(() => null),
      ])
      setState({
        loading: false,
        researchLoading: true,
        error: null,
        symbol: sym,
        detail,
        research: null,
        analysis,
      })
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return
      setState(prev => ({
        ...prev,
        loading: false,
        researchLoading: false,
        error: err instanceof Error ? err.message : 'Failed to fetch data',
      }))
      return
    }

    // 研判报告异步加载(不阻塞图表),带竞态保护
    api.getResearch(sym).then((r) => {
      if (researchSeq.current === seq) {
        setState(prev => (prev.symbol === sym ? { ...prev, research: r, researchLoading: false } : prev))
      }
    }).catch(() => {
      if (researchSeq.current === seq) {
        setState(prev => (prev.symbol === sym ? { ...prev, researchLoading: false } : prev))
      }
    })
  }, [])

  const clear = useCallback(() => {
    if (abortRef.current) abortRef.current.abort()
    researchSeq.current++
    setState({ loading: false, researchLoading: false, error: null, symbol: '', detail: null, research: null, analysis: null })
  }, [])

  return { ...state, fetchData, clear }
}
