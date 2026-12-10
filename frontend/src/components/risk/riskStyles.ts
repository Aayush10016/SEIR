import type { RiskLevel } from '@/types'

export const riskStyles: Record<RiskLevel, { badge: string; dot: string; border: string }> = {
  LOW: { badge: 'border-risk-low-border bg-risk-low-bg text-risk-low-fg', dot: 'bg-risk-low-dot', border: 'border-risk-low-dot' },
  MEDIUM: { badge: 'border-risk-medium-border bg-risk-medium-bg text-risk-medium-fg', dot: 'bg-risk-medium-dot', border: 'border-risk-medium-dot' },
  HIGH: { badge: 'border-risk-high-border bg-risk-high-bg text-risk-high-fg', dot: 'bg-risk-high-dot', border: 'border-risk-high-dot' },
  UNKNOWN: { badge: 'border-risk-unknown-border bg-risk-unknown-bg text-risk-unknown-fg', dot: 'bg-risk-unknown-dot', border: 'border-risk-unknown-dot' },
}

/** Raw colors for canvas elements such as the graph mini-map. */
export const riskColors: Record<RiskLevel, string> = {
  LOW: '#16a34a',
  MEDIUM: '#d97706',
  HIGH: '#dc2626',
  UNKNOWN: '#94a3b8',
}
