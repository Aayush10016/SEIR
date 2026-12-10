import { useQuery } from '@tanstack/react-query'
import { evidenceService } from '@/services/evidenceService'

export function useComponentEvidence(componentId: string | undefined) {
  return useQuery({
    queryKey: ['evidence', componentId],
    queryFn: () => {
      if (!componentId) throw new Error('No component selected.')
      return evidenceService.listEvidence(componentId)
    },
    enabled: componentId !== undefined,
  })
}
