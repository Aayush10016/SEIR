import type { ImpactAnalysis } from '@/types'
import { MetricGrid } from '@/components/ui/MetricGrid'

export function ImpactSummary({ impact }: { impact: ImpactAnalysis }) {
  return (
    <MetricGrid
      columnsClass="md:grid-cols-4"
      metrics={[
        { label: 'Directly affected', value: impact.directlyAffected },
        { label: 'Indirectly affected', value: impact.indirectlyAffected },
        { label: 'Configuration references', value: impact.configurationReferences },
        { label: 'External references', value: impact.externalReferenceCount },
      ]}
    />
  )
}
