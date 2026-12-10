import { useQuery } from '@tanstack/react-query'
import type { ChangeType } from '@/types'
import { impactService } from '@/services/impactService'

export function useImpactAnalysis(componentId: string | null | undefined, changeType: ChangeType | null) {
  return useQuery({
    queryKey: ['impact', componentId, changeType],
    queryFn: () => {
      if (!componentId || !changeType) throw new Error('Choose a component and a change type.')
      return impactService.getImpact(componentId, changeType)
    },
    enabled: Boolean(componentId && changeType),
  })
}
