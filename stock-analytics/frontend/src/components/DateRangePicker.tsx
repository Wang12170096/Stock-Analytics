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
  const [customStart, setCustomStart] = useState('')
  const [customEnd, setCustomEnd] = useState('')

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

  const applyCustom = () => {
    if (!customStart || !customEnd) return
    if (customStart > customEnd) {
      alert('开始日期不能晚于结束日期')
      return
    }
    setActivePreset(-1)
    onRangeChange(customStart, customEnd)
  }

  return (
    <div className="date-range-picker">
      <div className="drp-presets">
        {PRESETS.map((p, i) => (
          <button
            key={p.label}
            className={"drp-preset-btn" + (i === activePreset ? " active" : "")}
            onClick={() => applyPreset(p.days, i)}
          >
            {p.label}
          </button>
        ))}
      </div>
      <div className="drp-custom">
        <input
          type="date"
          className="drp-input"
          aria-label="开始日期"
          value={customStart}
          onChange={(e) => setCustomStart(e.target.value)}
        />
        <span className="drp-sep">至</span>
        <input
          type="date"
          className="drp-input"
          aria-label="结束日期"
          value={customEnd}
          onChange={(e) => setCustomEnd(e.target.value)}
        />
        <button
          className="drp-apply"
          onClick={applyCustom}
          disabled={!customStart || !customEnd}
          title="按所选日期范围刷新"
        >
          应用
        </button>
      </div>
    </div>
  )
}
