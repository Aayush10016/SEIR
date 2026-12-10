import type { ReactNode } from 'react'
import type { Evidence, RiskAssessment } from '@/types'
import { EvidenceStatusBadge } from '@/components/evidence/EvidenceStatusBadge'
import { evidenceSourceLabels, riskFactorLabels } from '@/lib/labels'

interface RecommendationCardProps {
  assessment: RiskAssessment
  evidence: Evidence[]
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="text-xs font-semibold text-slate-500">{title}</h3>
      <div className="mt-1 text-slate-800">{children}</div>
    </section>
  )
}

/** Structured, evidence-grounded explanation. Every claim links back to the evidence it came from. */
export function RecommendationCard({ assessment, evidence }: RecommendationCardProps) {
  const { recommendation, factors } = assessment
  const evidenceById = new Map(evidence.map((e) => [e.id, e]))

  const usedFor = new Map<string, string[]>()
  for (const factor of factors) {
    for (const id of factor.evidenceIds) usedFor.set(id, [...(usedFor.get(id) ?? []), riskFactorLabels[factor.kind]])
  }

  return (
    <div className="space-y-5">
      <p className="text-xs text-slate-500">
        Generated from the evidence listed on this page. It does not use information outside it.
      </p>

      <Section title="Why this risk?">
        <p>{recommendation.reasoning}</p>
      </Section>

      <Section title="Evidence used">
        <ul className="space-y-1.5">
          {[...usedFor.entries()].map(([id, labels]) => {
            const item = evidenceById.get(id)
            if (!item) return null
            return (
              <li key={id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <a href={`#evidence-${id}`} className="font-medium text-accent hover:underline">
                  {evidenceSourceLabels[item.source]}
                </a>
                <EvidenceStatusBadge status={item.status} />
                <span className="text-xs text-slate-500">
                  {item.status === 'AVAILABLE' ? 'Used for' : 'Could not be used for'}: {labels.join(', ')}
                </span>
              </li>
            )
          })}
        </ul>
      </Section>

      <Section title="Uncertainty">
        <p className="border-l-2 border-risk-medium-dot pl-3">{recommendation.uncertainty}</p>
      </Section>

      <Section title="Recommendation">
        <p className="rounded border border-accent-border bg-accent-soft px-3 py-2 font-medium text-slate-900">{recommendation.summary}</p>
      </Section>

      <Section title="Suggested investigation">
        <ul className="list-disc space-y-1 pl-5">
          {recommendation.suggestedInvestigation.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ul>
      </Section>
    </div>
  )
}
