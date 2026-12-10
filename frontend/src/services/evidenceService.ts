import type { Evidence } from '@/types'
import { env } from '@/lib/env'
import { getMockEvidence } from '@/mock/shopappEngine'
import { mockResponse } from '@/mock/mockResponse'
import { apiClient } from './apiClient'

export const evidenceService = {
  async listEvidence(componentId: string): Promise<Evidence[]> {
    if (env.useMock) return mockResponse(getMockEvidence(componentId), 200)
    const { data } = await apiClient.get<Evidence[]>(`/components/${componentId}/evidence`)
    return data
  },
}
