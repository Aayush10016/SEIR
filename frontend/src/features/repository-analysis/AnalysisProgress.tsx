import { Ban, Check, Circle, CircleDashed, LoaderCircle, Minus, SkipForward, X, type LucideIcon } from 'lucide-react'
import type { AnalysisStage, AnalysisStageStatus, AnalysisStatus } from '@/types'
import { ButtonLink } from '@/components/ui/Button'
import { analysisDurationMs, isAnalysisFinished, stageStatusLabel } from '@/lib/analysis'
import { formatDuration } from '@/lib/format'
import { AnalysisStateBadge } from './AnalysisStateBadge'

const icons: Record<AnalysisStageStatus, { Icon: LucideIcon; className: string }> = {
  COMPLETED: { Icon: Check, className: 'text-accent' },
  RUNNING: { Icon: LoaderCircle, className: 'text-accent motion-safe:animate-spin' },
  PENDING: { Icon: Circle, className: 'text-slate-300' },
  UNAVAILABLE: { Icon: Minus, className: 'text-slate-500' },
  NOT_CONFIGURED: { Icon: CircleDashed, className: 'text-slate-500' },
  FAILED: { Icon: X, className: 'text-risk-high-dot' },
  SKIPPED: { Icon: SkipForward, className: 'text-slate-400' },
}

const detailStatuses: AnalysisStageStatus[] = ['UNAVAILABLE', 'NOT_CONFIGURED', 'FAILED', 'SKIPPED']

export function AnalysisStageList({ stages }: { stages: AnalysisStage[] }) {
  return (
    <ol className="divide-y divide-slate-100">
      {stages.map((stage) => {
        const { Icon, className } = icons[stage.status]
        return (
          <li key={stage.key} className="flex items-start gap-3 py-2 first:pt-0 last:pb-0">
            <Icon aria-hidden="true" size={16} className={`mt-0.5 shrink-0 ${className}`} />
            <div className="min-w-0 flex-1">
              <p className={stage.status === 'PENDING' ? 'text-slate-500' : 'font-medium text-slate-900'}>{stage.label}</p>
              {stage.detail && detailStatuses.includes(stage.status) && (
                <p className="text-xs text-slate-500">{stage.detail}</p>
              )}
            </div>
            <span className="shrink-0 text-xs text-slate-600">{stageStatusLabel(stage)}</span>
          </li>
        )
      })}
    </ol>
  )
}

export function AnalysisProgress({ status }: { status: AnalysisStatus }) {
  const duration = analysisDurationMs(status)
  return (
    <div>
      <div aria-live="polite" className="mb-3 flex items-center gap-2">
        <AnalysisStateBadge state={status.state} />
        {isAnalysisFinished(status.state) && duration !== null && (
          <span className="text-slate-600">in {formatDuration(duration)}</span>
        )}
      </div>

      {status.state === 'FAILED' && (
        <div role="alert" className="mb-3 flex gap-2 rounded border border-risk-high-border bg-risk-high-bg p-3 text-risk-high-fg">
          <Ban aria-hidden="true" size={16} className="mt-0.5 shrink-0" />
          <div>
            <p className="font-medium">Analysis failed</p>
            <p className="text-slate-700">{status.failureReason}</p>
            <p className="mt-1 text-slate-700">Check the repository URL and branch, then analyze again.</p>
          </div>
        </div>
      )}

      <AnalysisStageList stages={status.stages} />

      {status.state === 'COMPLETED' && (
        <div className="mt-4 border-t border-slate-100 pt-4">
          <ButtonLink to="/analysis" variant="primary">View analysis results</ButtonLink>
        </div>
      )}
    </div>
  )
}
