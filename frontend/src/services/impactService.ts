import type { ChangeType, ImpactAnalysis } from '@/types'
import { env } from '@/lib/env'
import { getMockImpact } from '@/mock/shopappEngine'
import { mockResponse } from '@/mock/mockResponse'
import { apiClient } from './apiClient'

export const impactService = {
  async getImpact(componentId: string, changeType: ChangeType): Promise<ImpactAnalysis> {
    if (env.useMock) return mockResponse(getMockImpact(componentId, changeType), 400)
    const { data } = await apiClient.get<ImpactAnalysis>(`/components/${componentId}/impact`, { params: { changeType } })
    return data
  },
}
