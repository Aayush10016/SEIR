import { RISK_LEVELS, riskLevelLabels } from '@/lib/labels'
import { riskStyles } from '@/components/risk/riskStyles'

export function GraphLegend({ mode }: { mode: 'risk' | 'impact' }) {
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-600">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-medium">{mode === 'impact' ? 'Impact level' : 'Baseline risk'}</span>
        {RISK_LEVELS.map((level) => (
          <span key={level} className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className={`h-2 w-2 rounded-full ${riskStyles[level].dot}`} />
            {riskLevelLabels[level]}
          </span>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-medium">Edges</span>
        <span className="inline-flex items-center gap-1.5">
          <svg aria-hidden="true" width="24" height="6"><line x1="0" y1="3" x2="24" y2="3" stroke="#64748b" strokeWidth="1.5" /></svg>
          Code dependency
        </span>
        <span className="inline-flex items-center gap-1.5">
          <svg aria-hidden="true" width="24" height="6"><line x1="0" y1="3" x2="24" y2="3" stroke="#64748b" strokeWidth="1.5" strokeDasharray="5 4" /></svg>
          Configuration reference
        </span>
        <span>An arrow points from a component to what it depends on.</span>
      </div>
    </div>
  )
}
