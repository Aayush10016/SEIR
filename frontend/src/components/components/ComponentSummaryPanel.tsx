import { Link } from 'react-router-dom'
import type { Component, EvidenceSource } from '@/types'
import { ButtonLink } from '@/components/ui/Button'
import { RiskBadge } from '@/components/risk/RiskBadge'
import type { Relation } from '@/lib/graph'
import { activityLabels, componentTypeLabels, dependencyKindLabels, evidenceSourceLabels } from '@/lib/labels'
import { formatRelativeTime } from '@/lib/format'

interface ComponentSummaryPanelProps {
  component: Component
  dependsOn: Relation[]
  dependedOnBy: Relation[]
  /** When given, related components are buttons that select them (graph); otherwise links to their details. */
  onSelectRelated?: (id: string) => void
  showGraphLink?: boolean
}

function RelationList({ title, relations, onSelect }: { title: string; relations: Relation[]; onSelect?: (id: string) => void }) {
  return (
    <div>
      <h3 className="text-xs font-semibold text-slate-500">{title}</h3>
      {relations.length === 0 ? (
        <p className="mt-1 text-xs text-slate-500">None</p>
      ) : (
        <ul className="mt-1 space-y-1">
          {relations.map(({ component, dependency }) => (
            <li key={dependency.id} className="flex items-baseline justify-between gap-2">
              {onSelect ? (
                <button type="button" onClick={() => onSelect(component.id)} className="font-mono text-xs text-accent hover:underline">
                  {component.name}
                </button>
              ) : (
                <Link to={`/components/${component.id}`} className="font-mono text-xs text-accent hover:underline">
                  {component.name}
                </Link>
              )}
              <span className="text-xs text-slate-500">{dependencyKindLabels[dependency.kind]}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

const missing = (sources: EvidenceSource[]) => sources.map((s) => evidenceSourceLabels[s]).join(', ')

export function ComponentSummaryPanel({ component, dependsOn, dependedOnBy, onSelectRelated, showGraphLink = true }: ComponentSummaryPanelProps) {
  return (
    <div className="space-y-4">
      <div>
        <p className="break-all font-mono font-semibold text-slate-900">{component.name}</p>
        <p className="break-all font-mono text-xs text-slate-500">{component.path}</p>
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
        <div>
          <dt className="text-xs text-slate-500">Type</dt>
          <dd>{componentTypeLabels[component.type]}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Risk</dt>
          <dd>
            <RiskBadge level={component.riskLevel} />
          </dd>
        </div>
        <div className="col-span-2">
          <dt className="text-xs text-slate-500">Package</dt>
          <dd className="font-mono text-xs">{component.packageName}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Git activity</dt>
          <dd>
            {activityLabels[component.gitActivity]}, {formatRelativeTime(component.lastModifiedAt)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Missing evidence</dt>
          <dd>{component.missingEvidence.length === 0 ? 'None' : missing(component.missingEvidence)}</dd>
        </div>
      </dl>
      <RelationList title="Depends on" relations={dependsOn} onSelect={onSelectRelated} />
      <RelationList title="Depended on by" relations={dependedOnBy} onSelect={onSelectRelated} />
      <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4">
        <ButtonLink to={`/components/${component.id}`} variant="primary">Details</ButtonLink>
        <ButtonLink to={`/impact?component=${component.id}`}>Analyze impact</ButtonLink>
        <ButtonLink to={`/risk?component=${component.id}`}>Risk assessment</ButtonLink>
        {showGraphLink && <ButtonLink to={`/graph?component=${component.id}`}>Dependency graph</ButtonLink>}
      </div>
    </div>
  )
}
