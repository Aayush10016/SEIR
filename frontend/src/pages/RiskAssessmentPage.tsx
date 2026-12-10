import { Link, useSearchParams } from 'react-router-dom'
import { EvidenceList } from '@/components/evidence/EvidenceList'
import { ChangeSelectorForm } from '@/components/impact/ChangeSelectorForm'
import { RecommendationCard } from '@/components/risk/RecommendationCard'
import { RiskBadge } from '@/components/risk/RiskBadge'
import { RiskFactorList } from '@/components/risk/RiskFactorList'
import { RiskSummary } from '@/components/risk/RiskSummary'
import { ButtonLink } from '@/components/ui/Button'
import { ErrorState } from '@/components/ui/ErrorState'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { Panel } from '@/components/ui/Panel'
import { QueryBoundary } from '@/components/ui/QueryBoundary'
import { Skeleton } from '@/components/ui/Skeleton'
import { useComponents } from '@/features/component-analysis/useComponents'
import { useComponentEvidence } from '@/features/evidence/useComponentEvidence'
import { useRecentAssessments } from '@/features/risk-assessment/useRecentAssessments'
import { useRiskAssessment } from '@/features/risk-assessment/useRiskAssessment'
import { CURRENT_REPOSITORY_ID } from '@/lib/currentRepository'
import { formatPercent, formatRelativeTime } from '@/lib/format'
import { changeTypeActions, changeTypeLabels } from '@/lib/labels'
import { parseChangeType } from '@/lib/params'

export function RiskAssessmentPage() {
  const [params, setParams] = useSearchParams()
  const componentId = params.get('component')
  const changeType = parseChangeType(params.get('change')) ?? (componentId ? 'REMOVE' : null)

  const components = useComponents(CURRENT_REPOSITORY_ID)
  const recent = useRecentAssessments(CURRENT_REPOSITORY_ID)
  const risk = useRiskAssessment(componentId, changeType)
  const evidence = useComponentEvidence(componentId ?? undefined)

  const nameOf = (id: string) => components.data?.find((c) => c.id === id)?.name ?? id

  return (
    <>
      <PageHeader title="Risk Assessment" description="The risk of a specific change, the evidence behind it, and what to do about it." />
      <div className="space-y-6">
        <Panel title="Change to assess">
          {components.isPending && <Skeleton className="h-16" />}
          {components.isError && <ErrorState title="Unable to load components." onRetry={() => void components.refetch()} />}
          {components.data && (
            <ChangeSelectorForm
              key={`${componentId}-${changeType}`}
              components={components.data}
              initialComponentId={componentId}
              initialChangeType={changeType}
              submitLabel="Assess risk"
              onSubmit={(id, change) => setParams({ component: id, change })}
            />
          )}
        </Panel>

        {!componentId || !changeType ? (
          <Panel title="Recent assessments" padded={false}>
            <QueryBoundary query={recent} errorTitle="Unable to load recent assessments.">
              {(items) =>
                items.length === 0 ? (
                  <div className="p-4">
                    <EmptyState title="No assessments yet" description="Choose a component and a change above." />
                  </div>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {items.map((item) => (
                      <li key={item.id}>
                        <Link
                          to={`/risk?component=${item.componentId}&change=${item.changeType}`}
                          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50"
                        >
                          <span>
                            <span className="font-medium text-accent">{changeTypeLabels[item.changeType]}</span>{' '}
                            <span className="font-mono">{nameOf(item.componentId)}</span>
                          </span>
                          <span className="flex items-center gap-3 text-xs text-slate-500">
                            <RiskBadge level={item.level} />
                            Evidence support {formatPercent(item.confidence)}
                            <span>{formatRelativeTime(item.assessedAt)}</span>
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )
              }
            </QueryBoundary>
          </Panel>
        ) : (
          <QueryBoundary query={risk} errorTitle="Unable to load the risk assessment." loading={<Skeleton className="h-72 w-full" />}>
            {(assessment) => (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-base font-semibold text-slate-900">
                    Change: {changeTypeActions[assessment.changeType]} <span className="font-mono">{nameOf(assessment.componentId)}</span>
                  </h2>
                  <div className="flex gap-2">
                    <ButtonLink to={`/impact?component=${assessment.componentId}&change=${assessment.changeType}`}>View impact analysis</ButtonLink>
                    <ButtonLink to={`/components/${assessment.componentId}`}>Component details</ButtonLink>
                  </div>
                </div>

                <Panel title="Assessment">
                  <RiskSummary level={assessment.level} confidence={assessment.confidence} />
                </Panel>

                <QueryBoundary query={evidence} errorTitle="Unable to load evidence.">
                  {(items) => (
                    <>
                      <Panel title="Risk factors" description="The overall rating is driven by the highest known factor. Unknown factors are never counted as low." padded={false}>
                        <RiskFactorList factors={assessment.factors} evidence={items} />
                      </Panel>
                      <div className="grid gap-6 lg:grid-cols-2">
                        <Panel title="Evidence summary">
                          <EvidenceList evidence={items} />
                        </Panel>
                        <Panel title="Explanation and recommendation">
                          <RecommendationCard assessment={assessment} evidence={items} />
                        </Panel>
                      </div>
                    </>
                  )}
                </QueryBoundary>
              </div>
            )}
          </QueryBoundary>
        )}
      </div>
    </>
  )
}
