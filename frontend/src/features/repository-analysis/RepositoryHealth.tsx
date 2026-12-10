import type { RepositoryHealthMetrics } from '@/types'
import { MetricGrid } from '@/components/ui/MetricGrid'
import { Panel } from '@/components/ui/Panel'
import { formatNumber } from '@/lib/format'

export function RepositoryHealth({ health }: { health: RepositoryHealthMetrics }) {
  return (
    <Panel title="Repository health" padded={false}>
      <MetricGrid
        metrics={[
          { label: 'Components', value: formatNumber(health.componentCount) },
          { label: 'Dependencies', value: formatNumber(health.dependencyCount) },
          { label: 'Configuration references', value: formatNumber(health.configReferenceCount) },
          { label: 'Git commits', value: formatNumber(health.commitCount) },
          { label: 'Contributors', value: formatNumber(health.contributorCount) },
          { label: 'High-risk components', value: formatNumber(health.highRiskCount) },
        ]}
      />
    </Panel>
  )
}
