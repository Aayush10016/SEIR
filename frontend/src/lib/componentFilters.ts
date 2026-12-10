import type { Component, ComponentFilters } from '@/types'

export const RECENT_CHANGE_DAYS = 30

export const DEFAULT_COMPONENT_FILTERS: ComponentFilters = {
  search: '',
  risk: 'ALL',
  type: 'ALL',
  packageName: 'ALL',
  changedRecently: false,
  runtimeUsage: 'ALL',
  evidence: 'ALL',
}

export function hasActiveFilters(filters: ComponentFilters): boolean {
  return (Object.keys(DEFAULT_COMPONENT_FILTERS) as Array<keyof ComponentFilters>).some(
    (key) => filters[key] !== DEFAULT_COMPONENT_FILTERS[key],
  )
}

/** Pure filter. The mock service applies it as a backend would; the real service sends the filters as query params. */
export function filterComponents(components: Component[], filters: ComponentFilters, now: number = Date.now()): Component[] {
  const search = filters.search.trim().toLowerCase()
  const recentCutoff = now - RECENT_CHANGE_DAYS * 86_400_000
  return components.filter((c) => {
    if (search && ![c.name, c.path, c.packageName].some((v) => v.toLowerCase().includes(search))) return false
    if (filters.risk !== 'ALL' && c.riskLevel !== filters.risk) return false
    if (filters.type !== 'ALL' && c.type !== filters.type) return false
    if (filters.packageName !== 'ALL' && c.packageName !== filters.packageName) return false
    if (filters.changedRecently && new Date(c.lastModifiedAt).getTime() < recentCutoff) return false
    if (filters.runtimeUsage !== 'ALL' && c.runtimeUsage !== filters.runtimeUsage) return false
    if (filters.evidence === 'COMPLETE' && c.missingEvidence.length > 0) return false
    if (filters.evidence === 'INCOMPLETE' && c.missingEvidence.length === 0) return false
    return true
  })
}
