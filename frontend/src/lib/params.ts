import type { ChangeType } from '@/types'
import { CHANGE_TYPES } from './labels'

export function parseChangeType(value: string | null): ChangeType | null {
  return CHANGE_TYPES.find((type) => type === value) ?? null
}

/** Narrows a string from a form control to one of the allowed options. */
export function pickOption<T extends string>(options: readonly T[], value: string, fallback: T): T {
  return options.find((option) => option === value) ?? fallback
}
