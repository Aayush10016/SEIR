import { useCallback, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ComponentSummaryPanel } from '@/components/components/ComponentSummaryPanel'
import { DependencyGraph } from '@/components/dependency-graph/DependencyGraph'
import { GraphFilterBar } from '@/components/dependency-graph/GraphFilterBar'
import { EmptyState } from '@/components/ui/EmptyState'
import { ErrorState } from '@/components/ui/ErrorState'
import { PageHeader } from '@/components/ui/PageHeader'
import { PageSkeleton } from '@/components/ui/PageSkeleton'
import { Panel } from '@/components/ui/Panel'
import { useComponents, useDependencies } from '@/features/component-analysis/useComponents'
import { CURRENT_REPOSITORY_ID } from '@/lib/currentRepository'
import { relatedComponents, visibleNodeIds } from '@/lib/graph'
import type { GraphFilterMode } from '@/types'

export function GraphPage() {
  const [params, setParams] = useSearchParams()
  const [mode, setMode] = useState<GraphFilterMode>('ALL')
  const components = useComponents(CURRENT_REPOSITORY_ID)
  const dependencies = useDependencies(CURRENT_REPOSITORY_ID)

  const requestedId = params.get('component')
  const selectedId = components.data?.some((c) => c.id === requestedId) ? requestedId : null

  const select = useCallback(
    (id: string | null) => setParams(id ? { component: id } : {}, { replace: true }),
    [setParams],
  )
  const reset = useCallback(() => {
    setMode('ALL')
    setParams({}, { replace: true })
  }, [setParams])

  const visible = useMemo(
    () => (components.data && dependencies.data ? visibleNodeIds(components.data, dependencies.data, selectedId, mode) : new Set<string>()),
    [components.data, dependencies.data, selectedId, mode],
  )
  const shownComponents = useMemo(() => (components.data ?? []).filter((c) => visible.has(c.id)), [components.data, visible])
  const shownDependencies = useMemo(
    () => (dependencies.data ?? []).filter((d) => visible.has(d.sourceId) && visible.has(d.targetId)),
    [dependencies.data, visible],
  )

  if (components.isPending || dependencies.isPending) return <PageSkeleton />
  if (components.isError || dependencies.isError) {
    const failed = components.isError ? components : dependencies
    return (
      <ErrorState
        title="Unable to load the dependency graph."
        message={failed.error instanceof Error ? failed.error.message : undefined}
        onRetry={() => void failed.refetch()}
      />
    )
  }
  if (components.data.length === 0) {
    return <EmptyState title="No components to show" description="Analyze a repository first." />
  }

  const selected = components.data.find((c) => c.id === selectedId)
  const relations = selected ? relatedComponents(selected.id, components.data, dependencies.data) : null

  return (
    <>
      <PageHeader
        title="Dependency graph"
        description="How components depend on each other. Select a component to see its details and filter the graph around it."
      />
      <div className="space-y-4">
        <Panel title="Filter">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <GraphFilterBar mode={mode} onChange={setMode} hasSelection={selectedId !== null} />
            <p role="status" className="text-xs text-slate-500">
              Showing {shownComponents.length} of {components.data.length} components, {shownDependencies.length} relationships
            </p>
          </div>
        </Panel>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <Panel title="Graph">
            <DependencyGraph
              components={shownComponents}
              dependencies={shownDependencies}
              selectedId={selectedId}
              onSelect={select}
              onReset={reset}
              ariaLabel="Component dependency graph"
            />
          </Panel>
          <Panel title={selected ? 'Selected component' : 'Details'}>
            {selected && relations ? (
              <ComponentSummaryPanel
                component={selected}
                dependsOn={relations.dependsOn}
                dependedOnBy={relations.dependedOnBy}
                onSelectRelated={select}
                showGraphLink={false}
              />
            ) : (
              <p className="text-slate-500">Select a component in the graph to see its details here.</p>
            )}
          </Panel>
        </div>
      </div>
    </>
  )
}
