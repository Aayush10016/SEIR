import type { ActivityLevel, Component, RiskLevel } from '@/types'

export type SortKey = 'name' | 'type' | 'packageName' | 'dependencyCount' | 'dependentCount' | 'gitActivity' | 'riskLevel'
export type SortDirection = 'asc' | 'desc'

const riskRank: Record<RiskLevel, number> = { UNKNOWN: 0, LOW: 1, MEDIUM: 2, HIGH: 3 }
const activityRank: Record<ActivityLevel, number> = { LOW: 1, MEDIUM: 2, HIGH: 3 }

function compare(a: Component, b: Component, key: SortKey): number {
  switch (key) {
    case 'riskLevel':
      return riskRank[a.riskLevel] - riskRank[b.riskLevel]
    case 'gitActivity':
      return activityRank[a.gitActivity] - activityRank[b.gitActivity]
    case 'dependencyCount':
    case 'dependentCount':
      return a[key] - b[key]
    default:
      return a[key].localeCompare(b[key])
  }
}

export function sortComponents(components: Component[], key: SortKey, direction: SortDirection): Component[] {
  const sign = direction === 'asc' ? 1 : -1
  return [...components].sort((a, b) => sign * compare(a, b, key) || a.name.localeCompare(b.name))
}
