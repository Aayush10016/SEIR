import { useId, useState, type FormEvent } from 'react'
import type { AnalysisRequest, Repository } from '@/types'
import { Button } from '@/components/ui/Button'
import { controlClass, Field } from '@/components/ui/Field'

interface RepositoryAnalysisFormProps {
  repository: Repository
  disabled: boolean
  onSubmit: (request: AnalysisRequest) => void
}

type OptionKey = 'gitHistory' | 'configuration' | 'runtime'

const optionDefs: Array<{ key: OptionKey; label: string; description: string }> = [
  { key: 'gitHistory', label: 'Git history', description: 'Change frequency, recent commits and contributors.' },
  { key: 'configuration', label: 'Configuration', description: 'References to components in configuration files.' },
  {
    key: 'runtime',
    label: 'Runtime evidence',
    description: 'Needs runtime telemetry. If none is supplied, this stage is reported as unavailable.',
  },
]

function isValidRepositoryUrl(value: string): boolean {
  try {
    const url = new URL(value.trim())
    return url.protocol === 'https:' || url.protocol === 'http:'
  } catch {
    return false
  }
}

export function RepositoryAnalysisForm({ repository, disabled, onSubmit }: RepositoryAnalysisFormProps) {
  const [url, setUrl] = useState(repository.url)
  const [branch, setBranch] = useState(repository.branch)
  const [options, setOptions] = useState<Record<OptionKey, boolean>>({ gitHistory: true, configuration: true, runtime: false })
  const [urlError, setUrlError] = useState<string | null>(null)
  const urlId = useId()
  const urlHelpId = useId()
  const branchId = useId()

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!isValidRepositoryUrl(url)) {
      setUrlError('Enter a valid http(s) repository URL.')
      return
    }
    setUrlError(null)
    onSubmit({ repositoryUrl: url.trim(), branch, options: { staticAnalysis: true, ...options } })
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <Field
        label="Repository URL"
        htmlFor={urlId}
        helpId={urlHelpId}
        error={urlError}
        help="This mock backend can only analyze the ShopApp repository; other URLs fail at ingestion."
      >
        <input
          id={urlId}
          type="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          aria-invalid={urlError !== null}
          aria-describedby={urlHelpId}
          className={`${controlClass} font-mono text-xs`}
          disabled={disabled}
          autoComplete="off"
          spellCheck={false}
        />
      </Field>

      <Field label="Branch" htmlFor={branchId}>
        <select id={branchId} value={branch} onChange={(e) => setBranch(e.target.value)} className={`${controlClass} font-mono text-xs`} disabled={disabled}>
          {repository.branches.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </Field>

      <fieldset disabled={disabled}>
        <legend className="mb-1 font-medium text-slate-900">Evidence sources</legend>
        <div className="space-y-2">
          <label className="flex items-start gap-2">
            <input type="checkbox" checked disabled readOnly className="mt-0.5" />
            <span>
              <span className="text-slate-900">Static analysis</span>
              <span className="block text-xs text-slate-500">Required: dependencies and the graph are built from it.</span>
            </span>
          </label>
          {optionDefs.map((def) => (
            <label key={def.key} className="flex items-start gap-2">
              <input
                type="checkbox"
                checked={options[def.key]}
                onChange={(e) => setOptions((prev) => ({ ...prev, [def.key]: e.target.checked }))}
                className="mt-0.5"
              />
              <span>
                <span className="text-slate-900">{def.label}</span>
                <span className="block text-xs text-slate-500">{def.description}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <Button type="submit" variant="primary" disabled={disabled}>
        Analyze repository
      </Button>
    </form>
  )
}
