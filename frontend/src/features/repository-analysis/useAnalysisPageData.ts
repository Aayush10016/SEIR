import { useMemo } from 'react'
import { CURRENT_REPOSITORY_ID } from '@/lib/currentRepository'
import { buildRepositoryHealth } from '@/lib/dashboard'
import { useComponents, useDependencies } from '@/features/component-analysis/useComponents'
import { useCurrentRepository } from './useCurrentRepository'
import { useLatestAnalysis } from './useAnalysis'

export function useAnalysisPageData() {
  const repository = useCurrentRepository()
  const analysis = useLatestAnalysis()
  const components = useComponents(CURRENT_REPOSITORY_ID)
  const dependencies = useDependencies(CURRENT_REPOSITORY_ID)

  const queries = [repository, analysis, components, dependencies]
  const failed = queries.find((q) => q.isError)
  const error = failed ? failed.error : null
  const isPending = !failed && queries.some((q) => q.isPending)

  const data = useMemo(
    () =>
      repository.data && analysis.data !== undefined && components.data && dependencies.data
        ? {
            repository: repository.data,
            analysis: analysis.data,
            health: buildRepositoryHealth(repository.data, components.data, dependencies.data),
          }
        : undefined,
    [repository.data, analysis.data, components.data, dependencies.data],
  )

  const refetch = () => {
    if (repository.isError) void repository.refetch()
    if (analysis.isError) void analysis.refetch()
    if (components.isError) void components.refetch()
    if (dependencies.isError) void dependencies.refetch()
  }

  return { data, isPending, error, refetch }
}
