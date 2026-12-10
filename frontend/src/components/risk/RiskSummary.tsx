import type { RiskLevel } from '@/types'
import { formatPercent } from '@/lib/format'
import { RiskBadge } from './RiskBadge'

interface RiskSummaryProps {
  level: RiskLevel
  /** 0-1 evidence support. */
  confidence: number
}

export function RiskSummary({ level, confidence }: RiskSummaryProps) {
  return (
    <div className="grid gap-6 sm:grid-cols-2">
      <div>
        <p className="text-xs text-slate-500">Overall risk</p>
        <div className="mt-1.5">
          <RiskBadge level={level} large />
        </div>
      </div>
      <div>
        <p className="text-xs text-slate-500">Evidence support</p>
        <p className="mt-1 text-xl font-semibold tabular-nums text-slate-900">{formatPercent(confidence)}</p>
        <div
          role="meter"
          aria-label="Evidence support"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(confidence * 100)}
          className="mt-1.5 h-1.5 max-w-xs overflow-hidden rounded-full bg-slate-200"
        >
          <div className="h-full bg-accent" style={{ width: formatPercent(confidence) }} />
        </div>
        <p className="mt-1.5 max-w-sm text-xs text-slate-500">
          How strongly the available evidence supports this rating. It is not the probability that the change is safe.
        </p>
      </div>
    </div>
  )
}
