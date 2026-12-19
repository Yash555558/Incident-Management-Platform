import { cva } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const badgeVariants = cva(
  'inline-flex w-fit shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors [&>svg]:size-3 [&>svg]:pointer-events-none',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-primary/15 text-emerald-300',
        secondary: 'border-border bg-secondary text-zinc-300',
        outline: 'border-border bg-transparent text-zinc-300',
        healthy: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300',
        warning: 'border-amber-500/25 bg-amber-500/10 text-amber-300',
        critical: 'border-red-500/25 bg-red-500/10 text-red-300',
        info: 'border-blue-500/25 bg-blue-500/10 text-blue-300',
        destructive: 'border-red-500/25 bg-red-500/10 text-red-300',
      },
    },
    defaultVariants: {
      variant: 'secondary',
    },
  }
)

export function Badge({ className, variant, ...props }) {
  return (
    <span
      data-slot="badge"
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  )
}

export { badgeVariants }
