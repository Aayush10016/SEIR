import axios from 'axios'
import type { AnalysisRequest, AnalysisStatus } from '@/types'
import { env } from '@/lib/env'
import { getMockAnalysis, getMockLatestAnalysis, startMockAnalysis } from '@/mock/analysisEngine'
import { mockResponse } from '@/mock/mockResponse'
import { apiClient } from './apiClient'

export const analysisService = {
  async startAnalysis(repositoryId: string, request: AnalysisRequest): Promise<AnalysisStatus> {
    if (env.useMock) return mockResponse(startMockAnalysis(request), 200)
    const { data } = await apiClient.post<AnalysisStatus>(`/repositories/${repositoryId}/analyses`, request)
    return data
  },

  async getAnalysis(repositoryId: string, analysisId: string): Promise<AnalysisStatus> {
    if (env.useMock) return mockResponse(getMockAnalysis(analysisId), 100)
    const { data } = await apiClient.get<AnalysisStatus>(`/repositories/${repositoryId}/analyses/${analysisId}`)
    return data
  },

  /** Resolves to null when the repository has never been analyzed (HTTP 404). */
  async getLatestAnalysis(repositoryId: string): Promise<AnalysisStatus | null> {
    if (env.useMock) return mockResponse(getMockLatestAnalysis())
    try {
      const { data } = await apiClient.get<AnalysisStatus>(`/repositories/${repositoryId}/analyses/latest`)
      return data
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 404) return null
      throw error
    }
  },
}
