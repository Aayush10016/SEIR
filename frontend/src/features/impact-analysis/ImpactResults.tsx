import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { Component, Dependency, ImpactAnalysis } from '@/types'
import { AffectedComponentsTable } from '@/components/impact/AffectedComponentsTable'
import { ImpactSummary } from '@/components/impact/ImpactSummary'
import { DependencyGraph, type GraphAnnotation } from '@/components/dependency-graph/DependencyGraph'
import { RiskBadge } from '@/components/risk/RiskBadge'
import { ButtonLink } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { Panel } from '@/components/ui/Panel'
import { EvidenceStatusBadge } from '@/components/evidence/EvidenceStatusBadge'
import { changeTypeActions, relationshipLabels } from '@/lib/labels'

interface ImpactResultsProps {
  impact: ImpactAnalysis
  components: Component[]
  dependencies: Dependency[]
}

export function ImpactResults({ impact, components, dependencies }: ImpactResultsProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const names = useMemo(() => new Map(components.map((c) => [c.id, c.name])), [components])
  const nameOf = (id: string) => names.get(id) ?? id
  const affectedById = useMemo(() => new Map(impact.affected.map((a) => [a.componentId, a])), [impact.affected])

  const graphIds = useMemo(() => new Set([impact.componentId, ...impact.affected.map((a) => a.componentId)]), [impact])
  const graphComponents = useMemo(() => components.filter((c) => graphIds.has(c.id)), [components, graphIds])
  const annotations = useMemo<Record<string, GraphAnnotation>>(() => {
    const result: Record<string, GraphAnnotation> = { [impact.componentId]: { isTarget: true } }
    for (const a of impact.affected) result[a.componentId] = { impactLevel: a.impactLevel }
    return result
  }, [impact])

  const select = (id: string | null) => setSelectedId(id && affectedById.has(id) ? id : null)
  const selected = selectedId ? affectedById.get(selectedId) : undefined

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-slate-900">
          Impact of {changeTypeActions[impact.changeType].toLowerCase()} on <span className="font-mono">{nameOf(impact.componentId)}</span>
        </h2>
        <div className="flex gap-2">
          <ButtonLink to={`/risk?component=${impact.componentId}&change=${impact.changeType}`} variant="primary">View risk assessment</ButtonLink>
          <ButtonLink to={`/components/${impact.componentId}`}>Component details</ButtonLink>
        </div>
      </div>

      <Panel title="Potential impact" padded={false}>
        <ImpactSummary impact={impact} />
      </Panel>

      <Panel title="Affected components" description="Sorted by impact level. Select a component to highlight it in the graph." padded={false}>
        {impact.affected.length === 0 ? (
          <div className="p-4">
            <EmptyState
              title="No other component depends on this one."
              description="The analyzed code shows no impact on other components. External references and runtime usage are still unverified."
            />
          </div>
        ) : (
          <AffectedComponentsTable affected={impact.affected} components={components} selectedId={selectedId} onSelect={setSelectedId} />
        )}
      </Panel>

      {impact.externalReferences.length > 0 && (
        <Panel title="External references" description="Possible users outside the analyzed code base. SEIR could not verify these.">
          <ul className="divide-y divide-slate-100">
            {impact.externalReferences.map((ref) => (
              <li key={ref.id} className="flex items-start justify-between gap-4 py-2 first:pt-0 last:pb-0">
                <p>{ref.description}</p>
                <EvidenceStatusBadge status="UNKNOWN" />
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {impact.affected.length > 0 && (
        <Panel title="Impact graph" description="The changed component and everything affected by it. Arrows point from a component to what it depends on.">
          <DependencyGraph
            components={graphComponents}
            dependencies={dependencies}
            selectedId={selectedId}
            onSelect={select}
            onReset={() => setSelectedId(null)}
            annotations={annotations}
            canvasClassName="h-[460px]"
            ariaLabel="Impact graph"
          />
          {selected && (
            <dl className="mt-4 grid gap-x-6 gap-y-2 border-t border-slate-100 pt-4 sm:grid-cols-3">
              <div>
                <dt className="text-xs text-slate-500">Selected component</dt>
                <dd>
                  <Link to={`/components/${selected.componentId}`} className="font-mono text-accent hover:underline">{nameOf(selected.componentId)}</Link>
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Relationship and impact</dt>
                <dd className="flex items-center gap-2">
                  {relationshipLabels[selected.relationship]}
                  <RiskBadge level={selected.impactLevel} />
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Path to changed component</dt>
                <dd className="font-mono text-xs">{selected.path.map(nameOf).join(' → ')}</dd>
              </div>
            </dl>
          )}
        </Panel>
      )}
    </div>
  )
}
