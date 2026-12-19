import { useEffect, useState } from 'react'
import { tones } from '../alerts/catalog'

export const statuses = {
  OPEN: 'border border-red-500/25 bg-red-500/10 text-red-300',
  ACKNOWLEDGED: 'border border-amber-500/25 bg-amber-500/10 text-amber-300',
  INVESTIGATING: 'border border-blue-500/25 bg-blue-500/10 text-blue-300',
  RESOLVED: 'border border-emerald-500/25 bg-emerald-500/10 text-emerald-300',
}

export function Badges({ item }) {
  return <div className="flex flex-wrap gap-1.5 font-mono text-[11px] font-medium">
    <span className={'rounded-md px-2 py-0.5 ' + tones[item.severity]}>{item.severity}</span>
    <span className={'rounded-md px-2 py-0.5 ' + statuses[item.status]}>{item.status}</span>
  </div>
}

export function Age({ item }) {
  const [extra, setExtra] = useState(0)
  useEffect(() => {
    setExtra(0)
    if (item.resolvedAt) return
    const started = Date.now()
    const timer = setInterval(() => setExtra(Date.now() - started), 1000)
    return () => clearInterval(timer)
  }, [item])
  return duration(item.metrics.ageMs + (item.resolvedAt ? 0 : extra))
}

export function duration(ms) {
  if (ms == null) return 'Pending'
  const seconds = Math.floor(ms / 1000)
  if (seconds < 60) return seconds + 's'
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return minutes + 'm ' + seconds % 60 + 's'
  return Math.floor(minutes / 60) + 'h ' + minutes % 60 + 'm'
}
