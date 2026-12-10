import { useSearchParams } from 'react-router-dom'
import { EmptyState } from '@/components/ui/EmptyState'
import { ErrorState } from '@/components/ui/ErrorState'
import { PageHeader } from '@/components/ui/PageHeader'
import { PageSkeleton } from '@/components/ui/PageSkeleton'
import { Panel } from '@/components/ui/Panel'
import { Skeleton } from '@/components/ui/Skeleton'
import { AnalysisProgress } from '@/features/repository-analysis/AnalysisProgress'
import { RepositoryAnalysisForm } from '@/features/repository-analysis/RepositoryAnalysisForm'
import { useAnalysis, useLatestAnalysis, useStartAnalysis } from '@/features/repository-analysis/useAnalysis'
import { useCurrentRepository } from '@/features/repository-analysis/useCurrentRepository'
import { isAnalysisFinished } from '@/lib/analysis'

function errorMessage(error: unknown): string | undefined {
  return error instanceof Error ? error.message : undefined
}

export function RepositoryPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const analysisId = searchParams.get('analysis')

  const repository = useCurrentRepository()
  const latest = useLatestAnalysis()
  const active = useAnalysis(analysisId)
  const start = useStartAnalysis()

  if (repository.isPending) return <PageSkeleton />
  if (repository.isError) {
    return <ErrorState title="Unable to load the repository." message={errorMessage(repository.error)} onRetry={() => void repository.refetch()} />
  }

  const isRunning = start.isPending || (active.data !== undefined && !isAnalysisFinished(active.data.state))

  function renderProgress() {
    if (analysisId) {
      if (active.isPending) return <Skeleton className="h-64" />
      if (active.isError) {
        return <ErrorState title="Unable to load analysis progress." message={errorMessage(active.error)} onRetry={() => void active.refetch()} />
      }
      return <AnalysisProgress status={active.data} />
    }
    if (latest.isPending) return <Skeleton className="h-64" />
    if (latest.isError) {
      return <ErrorState title="Unable to load the latest analysis." message={errorMessage(latest.error)} onRetry={() => void latest.refetch()} />
    }
    if (!latest.data) {
      return <EmptyState title="No analysis yet" description="Choose evidence sources and analyze the repository to see progress here." />
    }
    return <AnalysisProgress status={latest.data} />
  }

  return (
    <>
      <PageHeader
        title="Repositories"
        description="Choose a repository and the evidence sources to use, then run an analysis."
      />
      <div className="grid gap-6 lg:grid-cols-5">
        <Panel title="Analyze a repository" className="lg:col-span-2">
          <RepositoryAnalysisForm
            repository={repository.data}
            disabled={isRunning}
            onSubmit={(request) =>
              start.mutate(request, { onSuccess: (status) => setSearchParams({ analysis: status.id }) })
            }
          />
          {start.isError && (
            <p role="alert" className="mt-3 text-risk-high-fg">
              Unable to start the analysis. {errorMessage(start.error)}
            </p>
          )}
        </Panel>
        <Panel
          title={analysisId ? 'Analysis progress' : 'Latest analysis'}
          description="Each stage reports its own outcome, including evidence that could not be collected."
          className="lg:col-span-3"
        >
          {renderProgress()}
        </Panel>
      </div>
    </>
  )
}
