import type { Component, ComponentFilters } from '@/types'
import { env } from '@/lib/env'
import { DEFAULT_COMPONENT_FILTERS, filterComponents } from '@/lib/componentFilters'
import { mockComponents } from '@/mock/shopapp'
import { mockResponse } from '@/mock/mockResponse'
import { apiClient } from './apiClient'

/** Only non-default filters are sent. */
function toQueryParams(filters: ComponentFilters) {
  return {
    search: filters.search.trim() || undefined,
    risk: filters.risk === 'ALL' ? undefined : filters.risk,
    type: filters.type === 'ALL' ? undefined : filters.type,
    package: filters.packageName === 'ALL' ? undefined : filters.packageName,
    changedRecently: filters.changedRecently || undefined,
    runtimeUsage: filters.runtimeUsage === 'ALL' ? undefined : filters.runtimeUsage,
    evidence: filters.evidence === 'ALL' ? undefined : filters.evidence,
  }
}

export const componentService = {
  async listComponents(repositoryId: string, filters: ComponentFilters = DEFAULT_COMPONENT_FILTERS): Promise<Component[]> {
    if (env.useMock) return mockResponse(filterComponents(mockComponents, filters), 200)
    const { data } = await apiClient.get<Component[]>(`/repositories/${repositoryId}/components`, { params: toQueryParams(filters) })
    return data
  },

  async getComponent(componentId: string): Promise<Component> {
    if (env.useMock) {
      const component = mockComponents.find((c) => c.id === componentId)
      if (!component) throw new Error(`Component "${componentId}" was not found.`)
      return mockResponse(component, 200)
    }
    const { data } = await apiClient.get<Component>(`/components/${componentId}`)
    return data
  },
}
