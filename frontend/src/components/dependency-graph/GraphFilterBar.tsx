import type { GraphFilterMode } from '@/types'

const modes: Array<{ value: GraphFilterMode; label: string; needsFocus: boolean }> = [
  { value: 'ALL', label: 'All components', needsFocus: false },
  { value: 'DIRECT_DEPENDENCIES', label: 'Direct dependencies', needsFocus: true },
  { value: 'DEPENDENTS', label: 'Dependents', needsFocus: true },
  { value: 'INDIRECT_IMPACT', label: 'Indirect impact', needsFocus: true },
]

interface GraphFilterBarProps {
  mode: GraphFilterMode
  onChange: (mode: GraphFilterMode) => void
  hasSelection: boolean
}

export function GraphFilterBar({ mode, onChange, hasSelection }: GraphFilterBarProps) {
  return (
    <fieldset>
      <legend className="mb-1 text-xs font-medium text-slate-600">Show</legend>
      <div className="flex flex-wrap gap-x-5 gap-y-1">
        {modes.map((m) => {
          const disabled = m.needsFocus && !hasSelection
          return (
            <label key={m.value} className={`inline-flex items-center gap-1.5 ${disabled ? 'text-slate-400' : ''}`}>
              <input type="radio" name="graph-filter" value={m.value} checked={mode === m.value} disabled={disabled} onChange={() => onChange(m.value)} />
              {m.label}
            </label>
          )
        })}
      </div>
      {!hasSelection && <p className="mt-1 text-xs text-slate-500">Select a component to filter by its relationships.</p>}
    </fieldset>
  )
}
