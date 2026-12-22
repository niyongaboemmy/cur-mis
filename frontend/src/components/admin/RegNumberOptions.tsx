import { useId } from 'react'

/**
 * How a bulk import assigns registration numbers.
 *   auto   – applications are created; numbers are issued at enrollment (default).
 *   range  – the CSV rows take the numbers prefix+start..end, in row order.
 *   manual – each row's `regnumber` column is used as typed.
 */
export type RegNumberMode = 'auto' | 'range' | 'manual'

export interface RegNumberOptionsValue {
  mode:   RegNumberMode
  prefix: string
  start:  string
  end:    string
}

export const DEFAULT_REG_OPTIONS: RegNumberOptionsValue = {
  mode: 'auto', prefix: '', start: '', end: '',
}

/** Form fields the import endpoints read. Automatic mode sends nothing extra,
 *  so the request is identical to the one the import sent before this option existed. */
export function regOptionsToForm(v: RegNumberOptionsValue): Record<string, string> {
  if (v.mode === 'range') {
    return {
      reg_mode:   'range',
      reg_prefix: v.prefix.trim().toUpperCase(),
      reg_start:  v.start.trim(),
      reg_end:    v.end.trim(),
    }
  }
  if (v.mode === 'manual') {
    return { reg_mode: 'manual' }
  }
  return {}
}

/** Range size and first/last numbers, or null while the inputs are incomplete. */
function describeRange(v: RegNumberOptionsValue): { count: number; first: string; last: string } | null {
  const start = v.start.trim()
  const end   = v.end.trim()
  if (!/^\d{4,6}$/.test(start) || start.length !== end.length || !/^\d+$/.test(end)) return null
  const from = Number(start)
  const to   = Number(end)
  if (to < from || to - from + 1 > 5000) return null
  const prefix = v.prefix.trim().toUpperCase()
  const pad = (n: number) => String(n).padStart(start.length, '0')
  return { count: to - from + 1, first: prefix + pad(from), last: prefix + pad(to) }
}

interface Props {
  value:    RegNumberOptionsValue
  onChange: (v: RegNumberOptionsValue) => void
}

const MODES: Array<{ id: RegNumberMode; label: string; hint: string }> = [
  { id: 'auto',   label: 'Automatic',                 hint: 'Create applications; the system issues numbers at enrollment.' },
  { id: 'range',  label: 'Registration number range', hint: 'Give a range; each CSV row takes the next number in it.' },
  { id: 'manual', label: 'Enter numbers manually',    hint: 'Fill the regnumber column in the CSV for each student.' },
]

export default function RegNumberOptions({ value, onChange }: Props) {
  const groupId = useId()
  const range   = describeRange(value)
  const set = (patch: Partial<RegNumberOptionsValue>) => onChange({ ...value, ...patch })

  return (
    <div className="rounded-xl border border-ink-200 dark:border-ink-700 p-4 space-y-4">
      <div>
        <p className="text-[12px] uppercase tracking-wide text-ink-500 font-bold">Registration numbers</p>
        <p className="text-[12px] text-ink-500 mt-0.5">
          Registration-number imports write the student record directly and reject any number
          that already exists.
        </p>
      </div>

      <div role="radiogroup" aria-label="Registration number source" className="grid gap-2 sm:grid-cols-3">
        {MODES.map((m) => (
          <label
            key={m.id}
            className={`cursor-pointer rounded-lg border px-3 py-2.5 text-[12.5px] transition-colors ${
              value.mode === m.id
                ? 'border-brand bg-brand/5 text-ink-900 dark:text-white'
                : 'border-ink-200 dark:border-ink-700 text-ink-600 dark:text-ink-300 hover:border-ink-300'
            }`}
          >
            <input
              type="radio"
              name={`${groupId}-mode`}
              value={m.id}
              checked={value.mode === m.id}
              onChange={() => set({ mode: m.id })}
              className="sr-only"
            />
            <span className="font-semibold block">{m.label}</span>
            <span className="text-[11.5px] text-ink-500 block mt-0.5">{m.hint}</span>
          </label>
        ))}
      </div>

      {value.mode === 'range' && (
        <div className="space-y-2">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block">
              <span className="block text-[11px] uppercase tracking-wide text-ink-500 font-bold mb-1">Prefix</span>
              <input
                className="input w-full font-mono uppercase"
                placeholder="1CUR26AK"
                value={value.prefix}
                onChange={(e) => set({ prefix: e.target.value.toUpperCase() })}
              />
            </label>
            <label className="block">
              <span className="block text-[11px] uppercase tracking-wide text-ink-500 font-bold mb-1">From</span>
              <input
                className="input w-full font-mono"
                placeholder="014316"
                inputMode="numeric"
                value={value.start}
                onChange={(e) => set({ start: e.target.value.replace(/\D/g, '') })}
              />
            </label>
            <label className="block">
              <span className="block text-[11px] uppercase tracking-wide text-ink-500 font-bold mb-1">To</span>
              <input
                className="input w-full font-mono"
                placeholder="014400"
                inputMode="numeric"
                value={value.end}
                onChange={(e) => set({ end: e.target.value.replace(/\D/g, '') })}
              />
            </label>
          </div>
          <p className={`text-[12px] ${range ? 'text-ink-600 dark:text-ink-300' : 'text-amber-700 dark:text-amber-300'}`}>
            {range
              ? `${range.count} number${range.count === 1 ? '' : 's'}: ${range.first} to ${range.last}. Rows beyond ${range.count} are rejected.`
              : 'Enter a prefix such as 1CUR26AK and matching start and end numbers (4 to 6 digits, up to 5,000).'}
          </p>
        </div>
      )}

      {value.mode === 'manual' && (
        <p className="text-[12px] text-ink-600 dark:text-ink-300">
          Add a <span className="font-mono">regnumber</span> column to your CSV, for example
          <span className="font-mono"> 1CUR26AK014316</span>. Each number must be new.
        </p>
      )}
    </div>
  )
}
