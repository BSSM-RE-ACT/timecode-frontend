import { SLOTS, spanOf, type Blocked, type Grid, type Move } from './model'

export type View = 'group' | 'teacher' | 'room'
export const VIEW_KEY = { group: 'g', teacher: 't', room: 'r' } as const

export type Option =
  | { ok: true; start: number; swaps: boolean }
  | {
      ok: false
      start: number
      why: Blocked | { kind: 'stuck'; cards: number[] } | { kind: 'same' }
    }

/**
 * 고른 카드를 놓을 수 있는지 시간마다 구한다. 누른 칸이 카드의 가운데여도 되게,
 * 그 칸을 덮는 시작 시간 중 되는 것을 쓴다. 안 되면 그 칸에서 시작할 때의 이유.
 */
export function optionsFor(grid: Grid, card: number): Option[] {
  const { size, lesson } = grid.cards[card]!
  const at = grid.at[card]!
  const tried = new Map<number, Option>()
  const attempt = (start: number): Option => {
    let found = tried.get(start)
    if (found) return found
    const why = grid.blocked(card, start)
    if (!why) found = { ok: true, start, swaps: false }
    else if (why.kind !== 'busy' || at === -1) found = { ok: false, start, why }
    else if (
      why.cards.every((c) => grid.cards[c]!.lesson === lesson && grid.cards[c]!.size === size)
    )
      found = { ok: false, start, why: { kind: 'same' } }
    else {
      const undo = grid.swap(card, start)
      if (undo) grid.undo(undo)
      found = undo
        ? { ok: true, start, swaps: true }
        : { ok: false, start, why: { kind: 'stuck', cards: why.cards } }
    }
    tried.set(start, found)
    return found
  }
  const covering = (slot: number) =>
    Array.from({ length: size }, (_, i) => slot - i).filter((s) => spanOf(s, size)?.includes(slot))
  return Array.from({ length: SLOTS }, (_, slot) => {
    const all = covering(slot)
      .filter((s) => s !== at)
      .map(attempt)
    return (
      all.find((o) => o.ok && !o.swaps) ??
      all.find((o) => o.ok) ??
      all[0] ?? { ok: false, start: slot, why: { kind: 'edge' } }
    )
  })
}

/** 옮기거나 맞바꾼다. 바뀐 게 없으면 false */
export function apply(grid: Grid, card: number, option: Option): boolean {
  if (!option.ok) return false
  if (option.swaps) return grid.swap(card, option.start) !== null
  const undo: Move[] = [{ card, to: grid.at[card]! }]
  if (undo[0]!.to !== -1) grid.take(card)
  grid.put(card, option.start)
  return true
}
