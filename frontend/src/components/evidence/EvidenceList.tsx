import type { Evidence } from '@/types'
import { evidenceSourceLabels } from '@/lib/labels'
import { formatRelativeTime } from '@/lib/format'
import { EvidenceStatusBadge } from './EvidenceStatusBadge'

const severityText = { LOW: 'low', MEDIUM: 'medium', HIGH: 'high' } as const

/** One row per evidence source. Rows are anchored (#evidence-<id>) so factors and recommendations can link to them. */
export function EvidenceList({ evidence }: { evidence: Evidence[] }) {
  return (
    <ul className="divide-y divide-slate-100">
      {evidence.map((item) => (
        <li key={item.id} id={`evidence-${item.id}`} className="scroll-mt-4 py-3 first:pt-0 last:pb-0">
          <div className="flex items-start justify-between gap-4">
            <p className="font-medium text-slate-900">{evidenceSourceLabels[item.source]}</p>
            <EvidenceStatusBadge status={item.status} />
          </div>
          <p className="mt-1 text-slate-700">{item.summary}</p>
          {item.details && item.details.length > 0 && (
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs text-slate-600">
              {item.details.map((detail) => (
                <li key={detail}>{detail}</li>
              ))}
            </ul>
          )}
          {(item.severity || item.timestamp) && (
            <p className="mt-1 text-xs text-slate-500">
              {item.severity && <>Signal strength: {severityText[item.severity]}. </>}
              {item.timestamp && <>Last change {formatRelativeTime(item.timestamp)}.</>}
            </p>
          )}
        </li>
      ))}
    </ul>
  )
}
