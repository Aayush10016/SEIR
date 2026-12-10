import type { ReactNode } from 'react'

interface Metric {
  label: string
  value: ReactNode
}

interface MetricGridProps {
  metrics: Metric[]
  /** Tailwind column classes; defaults to six columns on wide screens. */
  columnsClass?: string
}

export function MetricGrid({ metrics, columnsClass = 'md:grid-cols-3 xl:grid-cols-6' }: MetricGridProps) {
  return (
    <dl className={`grid grid-cols-2 gap-px bg-slate-200 ${columnsClass}`}>
      {metrics.map((metric) => (
        <div key={metric.label} className="bg-white px-4 py-3">
          <dt className="text-xs text-slate-500">{metric.label}</dt>
          <dd className="mt-1 text-xl font-semibold tabular-nums text-slate-900">{metric.value}</dd>
        </div>
      ))}
    </dl>
  )
}
