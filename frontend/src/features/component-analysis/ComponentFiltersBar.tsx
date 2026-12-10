import { useId } from 'react'
import type { ComponentFilters, ComponentType, EvidenceFilter, RiskLevel, RuntimeUsage } from '@/types'
import { Button } from '@/components/ui/Button'
import { controlClass } from '@/components/ui/Field'
import { RISK_LEVELS, componentTypeLabels, riskLevelLabels, runtimeUsageLabels } from '@/lib/labels'
import { pickOption } from '@/lib/params'

interface ComponentFiltersBarProps {
  filters: ComponentFilters
  onChange: (filters: ComponentFilters) => void
  onClear: () => void
  canClear: boolean
  packages: string[]
}

const riskOptions: Array<RiskLevel | 'ALL'> = ['ALL', ...RISK_LEVELS]
const typeOptions: Array<ComponentType | 'ALL'> = ['ALL', 'CONTROLLER', 'SERVICE', 'JOB']
const runtimeOptions: Array<RuntimeUsage | 'ALL'> = ['ALL', 'OBSERVED', 'NOT_OBSERVED', 'UNAVAILABLE']
const evidenceOptions: EvidenceFilter[] = ['ALL', 'COMPLETE', 'INCOMPLETE']
const evidenceLabels: Record<EvidenceFilter, string> = { ALL: 'Any', COMPLETE: 'All sources available', INCOMPLETE: 'Some evidence missing' }

interface SelectProps {
  label: string
  value: string
  options: Array<{ value: string; label: string }>
  onChange: (value: string) => void
}

function FilterSelect({ label, value, options, onChange }: SelectProps) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-slate-600">
        {label}
      </label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={controlClass}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  )
}

export function ComponentFiltersBar({ filters, onChange, onClear, canClear, packages }: ComponentFiltersBarProps) {
  const searchId = useId()
  const recentId = useId()
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="sm:col-span-2">
          <label htmlFor={searchId} className="mb-1 block text-xs font-medium text-slate-600">
            Search
          </label>
          <input
            id={searchId}
            type="search"
            value={filters.search}
            onChange={(e) => onChange({ ...filters, search: e.target.value })}
            placeholder="Name, path or package"
            className={`${controlClass} font-mono text-xs`}
            autoComplete="off"
            spellCheck={false}
          />
        </div>
        <FilterSelect
          label="Risk"
          value={filters.risk}
          options={riskOptions.map((v) => ({ value: v, label: v === 'ALL' ? 'All levels' : riskLevelLabels[v] }))}
          onChange={(v) => onChange({ ...filters, risk: pickOption(riskOptions, v, 'ALL') })}
        />
        <FilterSelect
          label="Type"
          value={filters.type}
          options={typeOptions.map((v) => ({ value: v, label: v === 'ALL' ? 'All types' : componentTypeLabels[v] }))}
          onChange={(v) => onChange({ ...filters, type: pickOption(typeOptions, v, 'ALL') })}
        />
        <FilterSelect
          label="Package"
          value={filters.packageName}
          options={[{ value: 'ALL', label: 'All packages' }, ...packages.map((p) => ({ value: p, label: p }))]}
          onChange={(v) => onChange({ ...filters, packageName: pickOption(['ALL', ...packages], v, 'ALL') })}
        />
        <FilterSelect
          label="Runtime usage"
          value={filters.runtimeUsage}
          options={runtimeOptions.map((v) => ({ value: v, label: v === 'ALL' ? 'Any' : runtimeUsageLabels[v] }))}
          onChange={(v) => onChange({ ...filters, runtimeUsage: pickOption(runtimeOptions, v, 'ALL') })}
        />
        <FilterSelect
          label="Evidence availability"
          value={filters.evidence}
          options={evidenceOptions.map((v) => ({ value: v, label: evidenceLabels[v] }))}
          onChange={(v) => onChange({ ...filters, evidence: pickOption(evidenceOptions, v, 'ALL') })}
        />
        <div className="flex items-end">
          <label htmlFor={recentId} className="flex items-center gap-2 py-1.5">
            <input
              id={recentId}
              type="checkbox"
              checked={filters.changedRecently}
              onChange={(e) => onChange({ ...filters, changedRecently: e.target.checked })}
            />
            Changed in the last 30 days
          </label>
        </div>
      </div>
      <Button onClick={onClear} disabled={!canClear}>
        Clear filters
      </Button>
    </div>
  )
}
