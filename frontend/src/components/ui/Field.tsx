import type { ReactNode } from 'react'

export const controlClass =
  'w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-slate-900 placeholder:text-slate-400 disabled:bg-slate-100 disabled:text-slate-500 aria-[invalid=true]:border-risk-high-dot'

interface FieldProps {
  label: string
  htmlFor: string
  help?: string
  helpId?: string
  error?: string | null
  children: ReactNode
}

export function Field({ label, htmlFor, help, helpId, error, children }: FieldProps) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1 block font-medium text-slate-900">
        {label}
      </label>
      {children}
      {help && !error && (
        <p id={helpId} className="mt-1 text-xs text-slate-500">
          {help}
        </p>
      )}
      {error && (
        <p id={helpId} role="alert" className="mt-1 text-xs text-risk-high-fg">
          {error}
        </p>
      )}
    </div>
  )
}
