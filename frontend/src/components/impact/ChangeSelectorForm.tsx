import { useId, useState, type FormEvent } from 'react'
import type { ChangeType, Component } from '@/types'
import { Button } from '@/components/ui/Button'
import { controlClass, Field } from '@/components/ui/Field'
import { CHANGE_TYPES, changeTypeActions } from '@/lib/labels'
import { pickOption } from '@/lib/params'

interface ChangeSelectorFormProps {
  components: Component[]
  initialComponentId: string | null
  initialChangeType: ChangeType | null
  submitLabel: string
  onSubmit: (componentId: string, changeType: ChangeType) => void
}

/** Component + change type picker shared by Impact Analysis and Risk Assessment. */
export function ChangeSelectorForm({ components, initialComponentId, initialChangeType, submitLabel, onSubmit }: ChangeSelectorFormProps) {
  const [componentId, setComponentId] = useState(initialComponentId ?? '')
  const [changeType, setChangeType] = useState<ChangeType>(initialChangeType ?? 'REMOVE')
  const componentFieldId = useId()
  const changeFieldId = useId()

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (componentId) onSubmit(componentId, changeType)
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-wrap items-end gap-4">
      <div className="min-w-56 flex-1">
        <Field label="Component" htmlFor={componentFieldId}>
          <select id={componentFieldId} value={componentId} onChange={(e) => setComponentId(e.target.value)} className={`${controlClass} font-mono text-xs`}>
            <option value="" disabled>
              Select a component
            </option>
            {components.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div className="min-w-44">
        <Field label="Change type" htmlFor={changeFieldId}>
          <select
            id={changeFieldId}
            value={changeType}
            onChange={(e) => setChangeType(pickOption(CHANGE_TYPES, e.target.value, 'REMOVE'))}
            className={controlClass}
          >
            {CHANGE_TYPES.map((type) => (
              <option key={type} value={type}>
                {changeTypeActions[type]}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Button type="submit" variant="primary" disabled={!componentId}>
        {submitLabel}
      </Button>
    </form>
  )
}
