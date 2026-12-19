import { cn } from '@/lib/utils'

export function Skeleton({ className, ...props }) {
  return (
    <div
      data-slot="skeleton"
      className={cn('animate-pulse rounded-md bg-zinc-800/80', className)}
      {...props}
    />
  )
}
