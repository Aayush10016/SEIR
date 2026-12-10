import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Component } from '@/types'
import { RiskBadge } from '@/components/risk/RiskBadge'
import { Table, Td, Th } from '@/components/ui/Table'
import type { SortDirection, SortKey } from '@/lib/componentSort'
import { activityLabels, componentTypeLabels, runtimeUsageLabels } from '@/lib/labels'
import { formatRelativeTime } from '@/lib/format'

interface ComponentTableProps {
  components: Component[]
  selectedId: string | null
  onSelect: (id: string) => void
  sortKey: SortKey
  sortDirection: SortDirection
  onSort: (key: SortKey) => void
}

interface SortableHeaderProps {
  label: string
  column: SortKey
  sortKey: SortKey
  sortDirection: SortDirection
  onSort: (key: SortKey) => void
  numeric?: boolean
}

function SortableHeader({ label, column, sortKey, sortDirection, onSort, numeric = false }: SortableHeaderProps) {
  const active = sortKey === column
  const Icon = !active ? ChevronsUpDown : sortDirection === 'asc' ? ArrowUp : ArrowDown
  return (
    <th
      scope="col"
      aria-sort={active ? (sortDirection === 'asc' ? 'ascending' : 'descending') : 'none'}
      className={`border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs font-medium text-slate-500 ${numeric ? 'text-right' : ''}`}
    >
      <button type="button" onClick={() => onSort(column)} className="inline-flex items-center gap-1 hover:text-slate-900">
        {label}
        <Icon aria-hidden="true" size={12} />
      </button>
    </th>
  )
}

export function ComponentTable({ components, selectedId, onSelect, sortKey, sortDirection, onSort }: ComponentTableProps) {
  const header = { sortKey, sortDirection, onSort }
  return (
    <Table>
      <thead>
        <tr>
          <th scope="col" className="w-10 border-b border-slate-200 bg-slate-50 px-4 py-2">
            <span className="sr-only">Select</span>
          </th>
          <SortableHeader label="Component" column="name" {...header} />
          <SortableHeader label="Type" column="type" {...header} />
          <SortableHeader label="Package" column="packageName" {...header} />
          <SortableHeader label="Dependencies" column="dependencyCount" numeric {...header} />
          <SortableHeader label="Dependents" column="dependentCount" numeric {...header} />
          <SortableHeader label="Git activity" column="gitActivity" {...header} />
          <Th>Runtime usage</Th>
          <SortableHeader label="Risk" column="riskLevel" {...header} />
        </tr>
      </thead>
      <tbody>
        {components.map((c) => {
          const selected = c.id === selectedId
          return (
            <tr key={c.id} className={selected ? 'bg-accent-soft' : 'hover:bg-slate-50'}>
              <Td>
                <input
                  type="radio"
                  name="selected-component"
                  checked={selected}
                  onChange={() => onSelect(c.id)}
                  aria-label={`Select ${c.name}`}
                />
              </Td>
              <Td>
                <Link to={`/components/${c.id}`} className="font-mono font-medium text-accent hover:underline">
                  {c.name}
                </Link>
                <p className="max-w-xs truncate font-mono text-xs text-slate-500" title={c.path}>
                  {c.path}
                </p>
              </Td>
              <Td>{componentTypeLabels[c.type]}</Td>
              <Td className="font-mono text-xs text-slate-600">{c.packageName}</Td>
              <Td className="text-right tabular-nums">{c.dependencyCount}</Td>
              <Td className="text-right tabular-nums">{c.dependentCount}</Td>
              <Td className="whitespace-nowrap">
                {activityLabels[c.gitActivity]}
                <span className="block text-xs text-slate-500">{formatRelativeTime(c.lastModifiedAt)}</span>
              </Td>
              <Td className={c.runtimeUsage === 'UNAVAILABLE' ? 'text-slate-500' : ''}>{runtimeUsageLabels[c.runtimeUsage]}</Td>
              <Td>
                <RiskBadge level={c.riskLevel} />
              </Td>
            </tr>
          )
        })}
      </tbody>
    </Table>
  )
}
