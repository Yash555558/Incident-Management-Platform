import { useId } from 'react'
import { cn } from '@/lib/utils'

/**
 * Subtle SVG grid background inspired by Magic UI Grid Pattern (MIT).
 */
export function GridPattern({
  width = 36,
  height = 36,
  x = -1,
  y = -1,
  strokeDasharray = '0',
  className,
  ...props
}) {
  const id = useId()
  return (
    <svg
      aria-hidden="true"
      className={cn(
        'pointer-events-none absolute inset-0 h-full w-full fill-zinc-800/30 stroke-zinc-800/70',
        className
      )}
      {...props}
    >
      <defs>
        <pattern
          id={id}
          width={width}
          height={height}
          patternUnits="userSpaceOnUse"
          x={x}
          y={y}
        >
          <path
            d={`M.5 ${height}V.5H${width}`}
            fill="none"
            strokeDasharray={strokeDasharray}
          />
        </pattern>
      </defs>
      <rect width="100%" height="100%" strokeWidth={0} fill={`url(#${id})`} />
    </svg>
  )
}
