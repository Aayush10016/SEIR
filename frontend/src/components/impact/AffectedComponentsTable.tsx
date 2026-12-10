import { Link } from 'react-router-dom'
import type { AffectedComponent, Component } from '@/types'
import { RiskBadge } from '@/components/risk/RiskBadge'
import { Table, Td, Th } from '@/components/ui/Table'
import { evidenceSourceLabels, relationshipEvidenceSource, relationshipLabels, riskRank } from '@/lib/labels'

interface AffectedComponentsTableProps {
  affected: AffectedComponent[]
  components: Component[]
  selectedId: string | null
  onSelect: (id: string) => void
}

export function AffectedComponentsTable({ affected, components, selectedId, onSelect }: AffectedComponentsTableProps) {
  const names = new Map(components.map((c) => [c.id, c.name]))
  const nameOf = (id: string) => names.get(id) ?? id
  const rows = [...affected].sort((a, b) => riskRank[b.impactLevel] - riskRank[a.impactLevel])

  return (
    <Table>
      <thead>
        <tr>
          <Th>Component</Th>
          <Th>Relationship</Th>
          <Th>Impact level</Th>
          <Th>Path to changed component</Th>
          <Th>Evidence</Th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const selected = row.componentId === selectedId
          return (
            <tr key={row.componentId} className={`align-top ${selected ? 'bg-accent-soft' : ''}`}>
              <Td>
                <button
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onSelect(row.componentId)}
                  className="font-mono text-accent hover:underline"
                >
                  {nameOf(row.componentId)}
                </button>
              </Td>
              <Td className="whitespace-nowrap">{relationshipLabels[row.relationship]}</Td>
              <Td>
                <RiskBadge level={row.impactLevel} />
              </Td>
              <Td className="font-mono text-xs text-slate-600">{row.path.map(nameOf).join(' → ')}</Td>
              <Td className="text-xs text-slate-700">
                {evidenceSourceLabels[relationshipEvidenceSource[row.relationship]]}
                {row.location && <span className="block font-mono text-slate-500">{row.location}</span>}
                <Link to={`/components/${row.componentId}`} className="mt-0.5 block text-accent hover:underline">
                  Open component
                </Link>
              </Td>
            </tr>
          )
        })}
      </tbody>
    </Table>
  )
}
