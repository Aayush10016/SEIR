import { useMemo, useState } from 'react'
import { ComponentSummaryPanel } from '@/components/components/ComponentSummaryPanel'
import { EmptyState } from '@/components/ui/EmptyState'
import { ErrorState } from '@/components/ui/ErrorState'
import { Button } from '@/components/ui/Button'
import { PageHeader } from '@/components/ui/PageHeader'
import { Panel } from '@/components/ui/Panel'
import { Skeleton } from '@/components/ui/Skeleton'
import { ComponentFiltersBar } from '@/features/component-analysis/ComponentFiltersBar'
import { ComponentTable } from '@/features/component-analysis/ComponentTable'
import { useComponents, useDependencies } from '@/features/component-analysis/useComponents'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { DEFAULT_COMPONENT_FILTERS, hasActiveFilters } from '@/lib/componentFilters'
import { sortComponents, type SortDirection, type SortKey } from '@/lib/componentSort'
import { CURRENT_REPOSITORY_ID } from '@/lib/currentRepository'
import { relatedComponents } from '@/lib/graph'
import type { ComponentFilters } from '@/types'

export function ComponentsPage() {
  const [filters, setFilters] = useState<ComponentFilters>(DEFAULT_COMPONENT_FILTERS)
  const [sort, setSort] = useState<{ key: SortKey; direction: SortDirection }>({ key: 'riskLevel', direction: 'desc' })
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const debouncedSearch = useDebouncedValue(filters.search)
  const effectiveFilters = useMemo(() => ({ ...filters, search: debouncedSearch }), [filters, debouncedSearch])

  const all = useComponents(CURRENT_REPOSITORY_ID)
  const list = useComponents(CURRENT_REPOSITORY_ID, effectiveFilters)
  const dependencies = useDependencies(CURRENT_REPOSITORY_ID)

  const packages = useMemo(() => [...new Set((all.data ?? []).map((c) => c.packageName))].sort(), [all.data])
  const sorted = useMemo(() => sortComponents(list.data ?? [], sort.key, sort.direction), [list.data, sort])
  const selected = all.data?.find((c) => c.id === selectedId)
  const relations = selected && all.data && dependencies.data ? relatedComponents(selected.id, all.data, dependencies.data) : null

  const clearFilters = () => setFilters(DEFAULT_COMPONENT_FILTERS)
  const toggleSort = (key: SortKey) =>
    setSort((prev) => (prev.key === key ? { key, direction: prev.direction === 'asc' ? 'desc' : 'asc' } : { key, direction: 'asc' }))

  function renderList() {
    if (list.isPending) return <Skeleton className="m-4 h-56" />
    if (list.isError) {
      return (
        <div className="p-4">
          <ErrorState
            title="Unable to load components."
            message={list.error instanceof Error ? list.error.message : undefined}
            onRetry={() => void list.refetch()}
          />
        </div>
      )
    }
    if (sorted.length === 0) {
      return (
        <div className="p-4">
          <EmptyState
            title="No components match your current filters."
            description="Try a different search or clear the filters."
            action={<Button onClick={clearFilters}>Clear filters</Button>}
          />
        </div>
      )
    }
    return (
      <ComponentTable
        components={sorted}
        selectedId={selectedId}
        onSelect={setSelectedId}
        sortKey={sort.key}
        sortDirection={sort.direction}
        onSort={toggleSort}
      />
    )
  }

  return (
    <>
      <PageHeader title="Components" description="Search and filter the components found in the repository. Select one to see its relationships." />
      <div className="space-y-6">
        <Panel title="Filters">
          <ComponentFiltersBar
            filters={filters}
            onChange={setFilters}
            onClear={clearFilters}
            canClear={hasActiveFilters(filters)}
            packages={packages}
          />
        </Panel>
        <Panel
          title="Components"
          padded={false}
          actions={
            <p role="status" className="text-xs text-slate-500">
              {list.data && all.data ? `Showing ${list.data.length} of ${all.data.length}` : ''}
              {list.isFetching && !list.isPending ? ' (updating)' : ''}
            </p>
          }
        >
          {renderList()}
        </Panel>
        {selected && relations && (
          <Panel title="Selected component">
            <ComponentSummaryPanel component={selected} dependsOn={relations.dependsOn} dependedOnBy={relations.dependedOnBy} />
          </Panel>
        )}
      </div>
    </>
  )
}
