import type { CellRef } from '@timecode/api'

/** 2교시, 2~4교시 */
export function periodRange(refs: Pick<CellRef, 'period_number'>[]) {
  const [from, to] = [refs[0]!.period_number, refs.at(-1)!.period_number]
  return from === to ? `${from}교시` : `${from}~${to}교시`
}
