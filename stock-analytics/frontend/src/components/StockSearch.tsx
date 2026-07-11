import { useState, useEffect, useRef } from 'react'
import type { SearchResult } from '../api/stockApi'
import * as api from '../api/stockApi'

interface Props {
  onSelect: (symbol: string) => void
  currentSymbol: string
}

export default function StockSearch({ onSelect, currentSymbol }: Props) {
  const [query, setQuery] = useState(currentSymbol)
  const [results, setResults] = useState<SearchResult[]>([])
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const debounceRef = useRef<number | null>(null)

  useEffect(() => {
    setQuery(currentSymbol)
  }, [currentSymbol])

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    if (query.trim().length < 1) {
      setResults([])
      return
    }
    debounceRef.current = window.setTimeout(async () => {
      setLoading(true)
      try {
        const res = await api.searchStocks(query.trim())
        setResults(res.slice(0, 8))
        setOpen(true)
      } catch {
        setResults([])
      } finally {
        setLoading(false)
      }
    }, 300)
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current) }
  }, [query])

  const select = (symbol: string) => {
    setQuery(symbol)
    setOpen(false)
    onSelect(symbol)
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && query.trim()) {
      const sym = query.trim().toUpperCase();
      setOpen(false)
      setQuery(sym)
      onSelect(sym)
    }
  }

  return (
    <div style={{ position: 'relative', flex: 1, maxWidth: 400 }}>
      <div style={{
        display: 'flex',
        alignItems: 'center',
        background: 'var(--bg-card)',
        border: '1px solid var(--border)',
        borderRadius: 8,
        padding: '0 12px',
        transition: 'border-color 0.2s',
      }}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
          <circle cx="11" cy="11" r="8" />
          <path d="m21 21-4.35-4.35" />
        </svg>
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={e => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          onFocus={() => results.length > 0 && setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 200)}
          placeholder="🔍 输入6位A股代码搜索，如 601857 中国石油"
          style={{
            flex: 1,
            background: 'transparent',
            border: 'none',
            outline: 'none',
            color: 'var(--text-primary)',
            padding: '10px 8px',
            fontSize: 14,
          }}
        />
        {loading && (
          <div style={{
            width: 16, height: 16,
            border: '2px solid var(--text-muted)',
            borderTopColor: 'var(--accent)',
            borderRadius: '50%',
            animation: 'spin 0.6s linear infinite',
            flexShrink: 0,
          }} />
        )}
      </div>
      {open && results.length > 0 && (
        <div style={{
          position: 'absolute',
          top: '100%',
          left: 0,
          right: 0,
          marginTop: 4,
          background: 'var(--bg-card)',
          border: '1px solid var(--border)',
          borderRadius: 8,
          overflow: 'hidden',
          zIndex: 100,
          boxShadow: 'var(--shadow)',
        }}>
          {results.map(r => (
            <button
              key={r.symbol}
              onClick={() => select(r.symbol)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                width: '100%',
                padding: '10px 14px',
                background: 'transparent',
                border: 'none',
                color: 'var(--text-primary)',
                cursor: 'pointer',
                fontSize: 14,
                textAlign: 'left',
                transition: 'background 0.15s',
              }}
              onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-hover)')}
              onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
            >
              <span style={{ fontWeight: 600, color: 'var(--accent)', minWidth: 70 }}>{r.symbol}</span>
              <span style={{ color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>{r.name}</span>
              <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>{r.exchange}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
