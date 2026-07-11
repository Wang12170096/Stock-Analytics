import { useState, useCallback, useRef } from 'react'
import type { StockDetail, Prediction } from '../api/stockApi'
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
  error: string | null
  symbol: string
  detail: StockDetail | null
  predictions: Prediction[] | null
  analysis: AnalysisData | null
  disclaimer: string | null
}

export function useStockData() {
  const [state, setState] = useState<StockDataState>({
    loading: false,
    error: null,
    symbol: '',
    detail: null,
    predictions: null,
    analysis: null,
    disclaimer: null,
  })
  const abortRef = useRef<AbortController | null>(null)

  const fetchData = useCallback(async (symbol: string, startDate?: string, endDate?: string) => {
    if (!symbol.trim()) return

    if (abortRef.current) abortRef.current.abort()
    abortRef.current = new AbortController()

    const sym = symbol.toUpperCase().trim()
    setState(prev => ({ ...prev, loading: true, error: null, symbol: sym }))

    try {
      const [detail, predResp, analysis] = await Promise.all([
        api.getStockDetail(sym, startDate, endDate),
        api.getPrediction(sym, 5).catch(() => null),
        api.getAnalysis(sym).catch(() => null),
      ])

      setState({
        loading: false,
        error: null,
        symbol: sym,
        detail,
        predictions: predResp?.predictions ?? null,
        analysis,
        disclaimer: predResp?.disclaimer ?? null,
      })
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return
      setState(prev => ({
        ...prev,
        loading: false,
        error: err instanceof Error ? err.message : 'Failed to fetch data',
      }))
    }
  }, [])

  const clear = useCallback(() => {
    if (abortRef.current) abortRef.current.abort()
    setState({ loading: false, error: null, symbol: '', detail: null, predictions: null, analysis: null, disclaimer: null })
  }, [])

  return { ...state, fetchData, clear }
}
