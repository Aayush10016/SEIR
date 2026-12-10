import { useEffect } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { AnalysisRequest } from '@/types'
import { CURRENT_REPOSITORY_ID } from '@/lib/currentRepository'
import { isAnalysisFinished } from '@/lib/analysis'
import { analysisService } from '@/services/analysisService'

const POLL_INTERVAL_MS = 800

export function useStartAnalysis() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (request: AnalysisRequest) => analysisService.startAnalysis(CURRENT_REPOSITORY_ID, request),
    onSuccess: (status) => queryClient.setQueryData(['analysis', CURRENT_REPOSITORY_ID, status.id], status),
  })
}

/** Polls one analysis until it reaches a final state, then refreshes data that depends on the latest analysis. */
export function useAnalysis(analysisId: string | null) {
  const queryClient = useQueryClient()
  const query = useQuery({
    queryKey: ['analysis', CURRENT_REPOSITORY_ID, analysisId],
    queryFn: () => {
      if (!analysisId) throw new Error('No analysis selected.')
      return analysisService.getAnalysis(CURRENT_REPOSITORY_ID, analysisId)
    },
    enabled: analysisId !== null,
    refetchInterval: (q) => {
      const status = q.state.data
      return status && isAnalysisFinished(status.state) ? false : POLL_INTERVAL_MS
    },
  })

  const state = query.data?.state
  useEffect(() => {
    if (state !== 'COMPLETED') return
    void queryClient.invalidateQueries({ queryKey: ['repository'] })
    void queryClient.invalidateQueries({ queryKey: ['analysis', CURRENT_REPOSITORY_ID, 'latest'] })
  }, [state, queryClient])

  return query
}

export function useLatestAnalysis() {
  return useQuery({
    queryKey: ['analysis', CURRENT_REPOSITORY_ID, 'latest'],
    queryFn: () => analysisService.getLatestAnalysis(CURRENT_REPOSITORY_ID),
  })
}
