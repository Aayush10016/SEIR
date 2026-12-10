const relativeTime = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })
const dateTime = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' })

export function formatRelativeTime(iso: string, now: number = Date.now()): string {
  const seconds = Math.round((new Date(iso).getTime() - now) / 1000)
  const abs = Math.abs(seconds)
  if (abs < 60) return 'just now'
  if (abs < 3600) return relativeTime.format(Math.round(seconds / 60), 'minute')
  if (abs < 86400) return relativeTime.format(Math.round(seconds / 3600), 'hour')
  return relativeTime.format(Math.round(seconds / 86400), 'day')
}

export const formatDateTime = (iso: string) => dateTime.format(new Date(iso))
export const formatPercent = (ratio: number) => `${Math.round(ratio * 100)}%`
export const formatNumber = (value: number) => value.toLocaleString('en')

export function formatDuration(ms: number): string {
  const seconds = ms / 1000
  if (seconds < 60) return `${seconds.toFixed(1)} s`
  return `${Math.floor(seconds / 60)} min ${Math.round(seconds % 60)} s`
}
