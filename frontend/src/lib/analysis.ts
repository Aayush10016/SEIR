import type { AnalysisStage, AnalysisState, AnalysisStatus } from '@/types'

export const isAnalysisFinished = (state: AnalysisState) => state === 'COMPLETED' || state === 'FAILED'

export const analysisStateLabels: Record<AnalysisState, string> = {
  QUEUED: 'Queued',
  RUNNING: 'Running',
  COMPLETED: 'Completed',
  FAILED: 'Failed',
}

const stageStatusLabels: Record<AnalysisStage['status'], string> = {
  COMPLETED: 'Completed',
  RUNNING: 'Running',
  PENDING: 'Pending',
  UNAVAILABLE: 'Unavailable',
  NOT_CONFIGURED: 'Not configured',
  FAILED: 'Failed',
  SKIPPED: 'Skipped',
}

export function stageStatusLabel(stage: AnalysisStage): string {
  // For runtime evidence a completed stage means the evidence is available.
  if (stage.key === 'runtime' && stage.status === 'COMPLETED') return 'Available'
  return stageStatusLabels[stage.status]
}

export function analysisDurationMs(status: AnalysisStatus): number | null {
  if (!status.completedAt) return null
  return new Date(status.completedAt).getTime() - new Date(status.startedAt).getTime()
}
