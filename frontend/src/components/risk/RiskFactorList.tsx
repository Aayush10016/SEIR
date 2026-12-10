import type { Evidence, RiskFactor } from '@/types'
import { Table, Td, Th } from '@/components/ui/Table'
import { evidenceSourceLabels, riskFactorLabels } from '@/lib/labels'
import { RiskBadge } from './RiskBadge'

interface RiskFactorListProps {
  factors: RiskFactor[]
  evidence: Evidence[]
}

export function RiskFactorList({ factors, evidence }: RiskFactorListProps) {
  const byId = new Map(evidence.map((e) => [e.id, e]))
  return (
    <Table>
      <thead>
        <tr>
          <Th>Factor</Th>
          <Th>Assessment</Th>
          <Th>Basis</Th>
          <Th>Evidence</Th>
        </tr>
      </thead>
      <tbody>
        {factors.map((factor) => (
          <tr key={factor.id} className="align-top">
            <Td className="whitespace-nowrap font-medium text-slate-900">{riskFactorLabels[factor.kind]}</Td>
            <Td>
              <RiskBadge level={factor.level} />
            </Td>
            <Td className="text-slate-700">{factor.summary}</Td>
            <Td className="whitespace-nowrap text-xs">
              {factor.evidenceIds.map((id) => {
                const item = byId.get(id)
                return item ? (
                  <a key={id} href={`#evidence-${id}`} className="block text-accent hover:underline">
                    {evidenceSourceLabels[item.source]}
                  </a>
                ) : null
              })}
            </Td>
          </tr>
        ))}
      </tbody>
    </Table>
  )
}
