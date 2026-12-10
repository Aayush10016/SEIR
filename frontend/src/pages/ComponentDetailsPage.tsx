import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { EvidenceList } from '@/components/evidence/EvidenceList'
import { RecommendationCard } from '@/components/risk/RecommendationCard'
import { RiskFactorList } from '@/components/risk/RiskFactorList'
import { RiskSummary } from '@/components/risk/RiskSummary'
import { ButtonLink } from '@/components/ui/Button'
import { ErrorState } from '@/components/ui/ErrorState'
import { controlClass } from '@/components/ui/Field'
import { MetricGrid } from '@/components/ui/MetricGrid'
import { PageHeader } from '@/components/ui/PageHeader'
import { PageSkeleton } from '@/components/ui/PageSkeleton'
import { Panel } from '@/components/ui/Panel'
import { QueryBoundary } from '@/components/ui/QueryBoundary'
import { RiskBadge } from '@/components/risk/RiskBadge'
import { useComponent, useComponents, useDependencies } from '@/features/component-analysis/useComponents'
import { useComponentEvidence } from '@/features/evidence/useComponentEvidence'
import { useImpactAnalysis } from '@/features/impact-analysis/useImpactAnalysis'
import { useRiskAssessment } from '@/features/risk-assessment/useRiskAssessment'
import { CURRENT_REPOSITORY_ID } from '@/lib/currentRepository'
import { relatedComponents } from '@/lib/graph'
import { CHANGE_TYPES, changeTypeActions, componentTypeLabels, dependencyKindLabels } from '@/lib/labels'
import { pickOption } from '@/lib/params'
import type { ChangeType } from '@/types'

export function ComponentDetailsPage() {
  const { componentId } = useParams()
  const [changeType, setChangeType] = useState<ChangeType>('REMOVE')

  const component = useComponent(componentId)
  const evidence = useComponentEvidence(componentId)
  const risk = useRiskAssessment(componentId, changeType)
  const impact = useImpactAnalysis(componentId, changeType)
  const all = useComponents(CURRENT_REPOSITORY_ID)
  const dependencies = useDependencies(CURRENT_REPOSITORY_ID)

  if (component.isPending) return <PageSkeleton />
  if (component.isError) {
    return (
      <div className="space-y-4">
        <ErrorState
          title="Unable to load component analysis."
          message={component.error instanceof Error ? component.error.message : undefined}
          onRetry={() => void component.refetch()}
        />
        <Link to="/components" className="text-accent hover:underline">Back to components</Link>
      </div>
    )
  }

  const c = component.data
  const relations = all.data && dependencies.data ? relatedComponents(c.id, all.data, dependencies.data) : null

  return (
    <>
      <p className="mb-2 text-xs">
        <Link to="/components" className="text-accent hover:underline">Components</Link>
      </p>
      <PageHeader
        title={c.name}
        meta={[
          { label: 'Package', value: <span className="font-mono">{c.packageName}</span> },
          { label: 'Type', value: componentTypeLabels[c.type] },
          { label: 'Baseline risk', value: <RiskBadge level={c.riskLevel} /> },
        ]}
        actions={
          <div className="flex flex-wrap gap-2">
            <ButtonLink to={`/impact?component=${c.id}&change=${changeType}`} variant="primary">Analyze impact</ButtonLink>
            <ButtonLink to={`/graph?component=${c.id}`}>View dependency graph</ButtonLink>
          </div>
        }
      />
      <p className="-mt-4 mb-6 break-all font-mono text-xs text-slate-500">{c.path}</p>

      <div className="space-y-6">
        <Panel
          title="Risk summary"
          description="Risk depends on the kind of change. Pick one to see how the assessment changes."
          actions={
            <div>
              <label htmlFor="change-type" className="sr-only">Change type</label>
              <select
                id="change-type"
                value={changeType}
                onChange={(e) => setChangeType(pickOption(CHANGE_TYPES, e.target.value, 'REMOVE'))}
                className={controlClass}
              >
                {CHANGE_TYPES.map((t) => (
                  <option key={t} value={t}>{changeTypeActions[t]}</option>
                ))}
              </select>
            </div>
          }
        >
          <QueryBoundary query={risk} errorTitle="Unable to load the risk assessment.">
            {(assessment) => <RiskSummary level={assessment.level} confidence={assessment.confidence} />}
          </QueryBoundary>
        </Panel>

        <Panel title="Impact summary" description={`If this component is changed (${changeTypeActions[changeType].toLowerCase()}).`} padded={false}>
          <QueryBoundary query={impact} errorTitle="Unable to load the impact summary.">
            {(result) => (
              <MetricGrid
                metrics={[
                  { label: 'Dependencies', value: c.dependencyCount },
                  { label: 'Dependents', value: c.dependentCount },
                  { label: 'Directly affected', value: result.directlyAffected },
                  { label: 'Indirectly affected', value: result.indirectlyAffected },
                  { label: 'Configuration references', value: result.configurationReferences },
                  { label: 'External references', value: result.externalReferenceCount },
                ]}
              />
            )}
          </QueryBoundary>
        </Panel>

        <div className="grid gap-6 lg:grid-cols-2">
          <Panel title="Evidence" description="What SEIR found, and what it could not find.">
            <QueryBoundary query={evidence} errorTitle="Unable to load evidence.">
              {(items) => <EvidenceList evidence={items} />}
            </QueryBoundary>
          </Panel>
          <Panel title="Relationships">
            {relations ? (
              <div className="space-y-4">
                {[
                  { title: 'Depends on', list: relations.dependsOn },
                  { title: 'Depended on by', list: relations.dependedOnBy },
                ].map(({ title, list }) => (
                  <div key={title}>
                    <h3 className="text-xs font-semibold text-slate-500">{title}</h3>
                    {list.length === 0 ? (
                      <p className="mt-1 text-slate-500">None</p>
                    ) : (
                      <ul className="mt-1 divide-y divide-slate-100">
                        {list.map(({ component: related, dependency }) => (
                          <li key={dependency.id} className="flex items-baseline justify-between gap-3 py-1.5">
                            <Link to={`/components/${related.id}`} className="font-mono text-accent hover:underline">
                              {related.name}
                            </Link>
                            <span className="text-xs text-slate-500">
                              {dependencyKindLabels[dependency.kind]}
                              {dependency.location && <span className="block font-mono">{dependency.location}</span>}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-slate-500">Loading relationships…</p>
            )}
          </Panel>
        </div>

        <Panel title="Risk factors" description={`For ${changeTypeActions[changeType].toLowerCase()}. The overall rating is driven by the highest known factor.`} padded={false}>
          <QueryBoundary query={risk} errorTitle="Unable to load risk factors.">
            {(assessment) => (
              <QueryBoundary query={evidence} errorTitle="Unable to load evidence.">
                {(items) => <RiskFactorList factors={assessment.factors} evidence={items} />}
              </QueryBoundary>
            )}
          </QueryBoundary>
        </Panel>

        <Panel title="Recommendation">
          <QueryBoundary query={risk} errorTitle="Unable to load the recommendation.">
            {(assessment) => (
              <QueryBoundary query={evidence} errorTitle="Unable to load evidence.">
                {(items) => <RecommendationCard assessment={assessment} evidence={items} />}
              </QueryBoundary>
            )}
          </QueryBoundary>
        </Panel>
      </div>
    </>
  )
}
