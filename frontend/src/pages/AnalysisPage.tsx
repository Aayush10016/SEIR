import { Link } from 'react-router-dom'
import { EmptyState } from '@/components/ui/EmptyState'
import { ErrorState } from '@/components/ui/ErrorState'
import { ButtonLink } from '@/components/ui/Button'
import { MetricGrid } from '@/components/ui/MetricGrid'
import { PageHeader } from '@/components/ui/PageHeader'
import { PageSkeleton } from '@/components/ui/PageSkeleton'
import { Panel } from '@/components/ui/Panel'
import { AnalysisStageList } from '@/features/repository-analysis/AnalysisProgress'
import { AnalysisStateBadge } from '@/features/repository-analysis/AnalysisStateBadge'
import { useAnalysisPageData } from '@/features/repository-analysis/useAnalysisPageData'
import { EvidenceCoverage } from '@/features/evidence/EvidenceCoverage'
import { analysisDurationMs } from '@/lib/analysis'
import { formatDateTime, formatDuration, formatNumber, formatRelativeTime } from '@/lib/format'

const nextSteps = [
  { to: '/components', label: 'View components', description: 'Browse components with their dependencies and evidence.' },
  { to: '/graph', label: 'Dependency graph', description: 'Explore how components depend on each other.' },
  { to: '/impact', label: 'Impact analysis', description: 'See what a change to a component could affect.' },
  { to: '/risk', label: 'Risk assessment', description: 'Review risk, supporting evidence and recommendations.' },
]

export function AnalysisPage() {
  const { data, isPending, error, refetch } = useAnalysisPageData()

  if (isPending) return <PageSkeleton />
  if (error || !data) {
    return <ErrorState title="Unable to load analysis results." message={error instanceof Error ? error.message : undefined} onRetry={refetch} />
  }
  if (!data.analysis) {
    return (
      <>
        <PageHeader title="Analysis" />
        <EmptyState
          title="This repository has not been analyzed yet"
          description="Run an analysis to see components, dependencies and evidence."
          action={<ButtonLink to="/repository" variant="primary">Go to Repositories</ButtonLink>}
        />
      </>
    )
  }

  const { repository, analysis, health } = data
  const duration = analysisDurationMs(analysis)
  const requested = [
    'Static analysis',
    analysis.request.options.gitHistory && 'Git history',
    analysis.request.options.configuration && 'Configuration',
    analysis.request.options.runtime && 'Runtime evidence',
  ].filter(Boolean)

  return (
    <>
      <PageHeader
        title="Analysis"
        meta={[
          { label: 'Repository', value: repository.name },
          { label: 'Branch', value: <span className="font-mono">{analysis.request.branch}</span> },
          { label: 'Status', value: <AnalysisStateBadge state={analysis.state} /> },
          ...(analysis.completedAt ? [{ label: 'Completed', value: formatRelativeTime(analysis.completedAt) }] : []),
        ]}
        actions={<ButtonLink to="/repository" variant="primary">Run new analysis</ButtonLink>}
      />
      <div className="space-y-6">
        <Panel title="Results" padded={false}>
          <MetricGrid
            metrics={[
              { label: 'Components', value: formatNumber(health.componentCount) },
              { label: 'Dependencies', value: formatNumber(health.dependencyCount) },
              { label: 'Configuration references', value: formatNumber(health.configReferenceCount) },
              { label: 'Git commits', value: formatNumber(health.commitCount) },
              { label: 'Contributors', value: formatNumber(health.contributorCount) },
              { label: 'Analysis duration', value: duration === null ? 'In progress' : formatDuration(duration) },
            ]}
          />
        </Panel>

        <div className="grid gap-6 lg:grid-cols-2">
          <Panel title="Run details">
            <dl className="space-y-3">
              <div>
                <dt className="text-xs text-slate-500">Repository URL</dt>
                <dd className="break-all font-mono text-xs text-slate-900">{analysis.request.repositoryUrl}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Started</dt>
                <dd className="text-slate-900">{formatDateTime(analysis.startedAt)}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Evidence sources requested</dt>
                <dd className="text-slate-900">{requested.join(', ')}</dd>
              </div>
            </dl>
          </Panel>
          <EvidenceCoverage coverage={repository.evidenceCoverage} />
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <Panel title="Analysis stages">
            <AnalysisStageList stages={analysis.stages} />
          </Panel>
          <Panel title="Continue the workflow" padded={false}>
            <ul className="divide-y divide-slate-100">
              {nextSteps.map((step) => (
                <li key={step.to}>
                  <Link to={step.to} className="block px-4 py-3 hover:bg-slate-50">
                    <span className="font-medium text-accent">{step.label}</span>
                    <span className="block text-xs text-slate-500">{step.description}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
    </>
  )
}
