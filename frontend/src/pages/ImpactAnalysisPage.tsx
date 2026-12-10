import { useSearchParams } from 'react-router-dom'
import { ChangeSelectorForm } from '@/components/impact/ChangeSelectorForm'
import { EmptyState } from '@/components/ui/EmptyState'
import { ErrorState } from '@/components/ui/ErrorState'
import { PageHeader } from '@/components/ui/PageHeader'
import { Panel } from '@/components/ui/Panel'
import { QueryBoundary } from '@/components/ui/QueryBoundary'
import { Skeleton } from '@/components/ui/Skeleton'
import { useComponents, useDependencies } from '@/features/component-analysis/useComponents'
import { ImpactResults } from '@/features/impact-analysis/ImpactResults'
import { useImpactAnalysis } from '@/features/impact-analysis/useImpactAnalysis'
import { CURRENT_REPOSITORY_ID } from '@/lib/currentRepository'
import { parseChangeType } from '@/lib/params'

export function ImpactAnalysisPage() {
  const [params, setParams] = useSearchParams()
  const componentId = params.get('component')
  // A link that names only a component analyzes removal, the most common question.
  const changeType = parseChangeType(params.get('change')) ?? (componentId ? 'REMOVE' : null)

  const components = useComponents(CURRENT_REPOSITORY_ID)
  const dependencies = useDependencies(CURRENT_REPOSITORY_ID)
  const impact = useImpactAnalysis(componentId, changeType)

  return (
    <>
      <PageHeader title="Impact Analysis" description="What could be affected if you change a component?" />
      <div className="space-y-6">
        <Panel title="Change to analyze">
          {components.isPending && <Skeleton className="h-16" />}
          {components.isError && (
            <ErrorState title="Unable to load components." onRetry={() => void components.refetch()} />
          )}
          {components.data && (
            <ChangeSelectorForm
              key={`${componentId}-${changeType}`}
              components={components.data}
              initialComponentId={componentId}
              initialChangeType={changeType}
              submitLabel="Analyze impact"
              onSubmit={(id, change) => setParams({ component: id, change })}
            />
          )}
        </Panel>

        {!componentId || !changeType ? (
          <EmptyState
            title="Choose a component and a change"
            description="SEIR will list the components, configuration entries and external references that could be affected."
          />
        ) : (
          <QueryBoundary query={impact} errorTitle="Unable to analyze impact." loading={<Skeleton className="h-64 w-full" />}>
            {(result) =>
              components.data && dependencies.data ? (
                <ImpactResults impact={result} components={components.data} dependencies={dependencies.data} />
              ) : (
                <Skeleton className="h-64 w-full" />
              )
            }
          </QueryBoundary>
        )}
      </div>
    </>
  )
}
