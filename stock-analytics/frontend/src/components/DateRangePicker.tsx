import { useState } from 'react'

interface Props {
  onRangeChange: (start: string, end: string) => void
}

const PRESETS = [
  { label: '1月', days: 30 },
  { label: '3月', days: 90 },
  { label: '6月', days: 180 },
  { label: '1年', days: 365 },
  { label: '全部', days: 0 },
]

export default function DateRangePicker({ onRangeChange }: Props) {
  const [activePreset, setActivePreset] = useState(1) // default 3 months

  const applyPreset = (days: number, idx: number) => {
    setActivePreset(idx)
    const end = new Date()
    const start = new Date()
    if (days > 0) start.setDate(start.getDate() - days)
    else start.setFullYear(start.getFullYear() - 10) // "all" - 10 years
    onRangeChange(
      start.toISOString().split('T')[0],
      end.toISOString().split('T')[0]
    )
  }

  return (
    <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
      {PRESETS.map((p, i) => (
        <button
          key={p.label}
          onClick={() => applyPreset(p.days, i)}
          style={{
            padding: '6px 12px',
            borderRadius: 6,
            border: `1px solid ${i === activePreset ? 'var(--accent)' : 'var(--border)'}`,
            background: i === activePreset ? 'rgba(79, 195, 247, 0.12)' : 'transparent',
            color: i === activePreset ? 'var(--accent)' : 'var(--text-secondary)',
            cursor: 'pointer',
            fontSize: 13,
            fontWeight: i === activePreset ? 600 : 400,
            transition: 'all 0.15s',
          }}
        >
          {p.label}
        </button>
      ))}
    </div>
  )
}
