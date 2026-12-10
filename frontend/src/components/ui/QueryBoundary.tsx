import type { ReactNode } from 'react'
import type { UseQueryResult } from '@tanstack/react-query'
import { ErrorState } from './ErrorState'
import { Skeleton } from './Skeleton'

interface QueryBoundaryProps<T> {
  query: UseQueryResult<T>
  errorTitle: string
  loading?: ReactNode
  children: (data: T) => ReactNode
}

/** Renders the loading, error and success states of one query so each section handles its own failure. */
export function QueryBoundary<T>({ query, errorTitle, loading, children }: QueryBoundaryProps<T>) {
  if (query.isPending) {
    return (
      <div role="status" aria-label="Loading">
        {loading ?? <Skeleton className="h-32 w-full" />}
      </div>
    )
  }
  if (query.isError) {
    return (
      <ErrorState
        title={errorTitle}
        message={query.error instanceof Error ? query.error.message : undefined}
        onRetry={() => void query.refetch()}
      />
    )
  }
  return <>{children(query.data)}</>
}
