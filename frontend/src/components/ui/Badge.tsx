import type { ReactNode } from 'react'

interface BadgeProps {
  className: string
  /** Optional colored dot; the text label always carries the meaning, never the color alone. */
  dotClassName?: string
  large?: boolean
  children: ReactNode
}

export function Badge({ className, dotClassName, large = false, children }: BadgeProps) {
  const size = large ? 'px-2.5 py-1 text-sm' : 'px-1.5 py-0.5 text-xs'
  return (
    <span className={`inline-flex items-center gap-1.5 rounded border font-medium ${size} ${className}`}>
      {dotClassName && <span aria-hidden="true" className={`h-2 w-2 rounded-full ${dotClassName}`} />}
      {children}
    </span>
  )
}
