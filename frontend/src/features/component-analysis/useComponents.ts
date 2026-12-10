import { keepPreviousData, useQuery } from '@tanstack/react-query'
import type { ComponentFilters } from '@/types'
import { DEFAULT_COMPONENT_FILTERS } from '@/lib/componentFilters'
import { componentService } from '@/services/componentService'
import { dependencyService } from '@/services/dependencyService'

export function useComponents(repositoryId: string, filters: ComponentFilters = DEFAULT_COMPONENT_FILTERS) {
  return useQuery({
    queryKey: ['components', repositoryId, filters],
    queryFn: () => componentService.listComponents(repositoryId, filters),
    placeholderData: keepPreviousData,
  })
}

export function useComponent(componentId: string | undefined) {
  return useQuery({
    queryKey: ['component', componentId],
    queryFn: () => {
      if (!componentId) throw new Error('No component selected.')
      return componentService.getComponent(componentId)
    },
    enabled: componentId !== undefined,
  })
}

export function useDependencies(repositoryId: string) {
  return useQuery({
    queryKey: ['dependencies', repositoryId],
    queryFn: () => dependencyService.listDependencies(repositoryId),
  })
}
