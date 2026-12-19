import { useEffect, useRef, useState } from 'react'

/**
 * Subtle one-time numeric counter inspired by Magic UI Number Ticker (MIT).
 * Respects prefers-reduced-motion and renders the exact value for screen readers.
 */
export function NumberTicker({ value, duration = 500, className }) {
  const isNumber = typeof value === 'number' && Number.isFinite(value)
  const [display, setDisplay] = useState(isNumber ? value : null)
  const hasAnimated = useRef(false)

  useEffect(() => {
    if (!isNumber) {
      setDisplay(null)
      return
    }
    const reduced = typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

    if (reduced || hasAnimated.current || value === 0) {
      setDisplay(value)
      return
    }

    hasAnimated.current = true
    const start = performance.now()
    let frame

    function tick(now) {
      const progress = Math.min((now - start) / duration, 1)
      const eased = 1 - Math.pow(1 - progress, 3)
      setDisplay(Math.round(value * eased))
      if (progress < 1) {
        frame = requestAnimationFrame(tick)
      } else {
        setDisplay(value)
      }
    }

    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [value, isNumber, duration])

  if (!isNumber) return <span className={className}>—</span>
  return (
    <span className={className} aria-label={value.toLocaleString()}>
      {(display ?? value).toLocaleString()}
    </span>
  )
}
