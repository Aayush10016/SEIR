import { useQuery } from '@tanstack/react-query'
import type { ChangeType } from '@/types'
import { riskService } from '@/services/riskService'

export function useRiskAssessment(componentId: string | null | undefined, changeType: ChangeType | null) {
  return useQuery({
    queryKey: ['risk', componentId, changeType],
    queryFn: () => {
      if (!componentId || !changeType) throw new Error('Choose a component and a change type.')
      return riskService.getAssessment(componentId, changeType)
    },
    enabled: Boolean(componentId && changeType),
  })
}
