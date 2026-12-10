import type { ChangeType, RiskAssessment, RiskAssessmentSummary } from '@/types'
import { env } from '@/lib/env'
import { getMockRecentAssessments, getMockRiskAssessment } from '@/mock/shopappEngine'
import { mockResponse } from '@/mock/mockResponse'
import { apiClient } from './apiClient'

export const riskService = {
  async listRecentAssessments(repositoryId: string, limit: number): Promise<RiskAssessmentSummary[]> {
    if (env.useMock) return mockResponse(getMockRecentAssessments(limit))
    const { data } = await apiClient.get<RiskAssessmentSummary[]>(`/repositories/${repositoryId}/risk-assessments`, {
      params: { limit },
    })
    return data
  },

  async getAssessment(componentId: string, changeType: ChangeType): Promise<RiskAssessment> {
    if (env.useMock) return mockResponse(getMockRiskAssessment(componentId, changeType), 400)
    const { data } = await apiClient.get<RiskAssessment>(`/components/${componentId}/risk-assessment`, { params: { changeType } })
    return data
  },
}
