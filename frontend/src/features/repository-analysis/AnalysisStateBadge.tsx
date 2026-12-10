import type { AnalysisState } from '@/types'
import { Badge } from '@/components/ui/Badge'
import { analysisStateLabels } from '@/lib/analysis'

const styles: Record<AnalysisState, string> = {
  QUEUED: 'border-risk-unknown-border bg-risk-unknown-bg text-risk-unknown-fg',
  RUNNING: 'border-accent-border bg-accent-soft text-accent',
  COMPLETED: 'border-accent-border bg-accent-soft text-accent',
  FAILED: 'border-risk-high-border bg-risk-high-bg text-risk-high-fg',
}

export function AnalysisStateBadge({ state }: { state: AnalysisState }) {
  return <Badge className={styles[state]}>{analysisStateLabels[state]}</Badge>
}
