import { useState } from 'react'
import { tidy, type HomeRooms, type Plan } from './model'

const KEY = 'timecode:plan:'
const MAX_UNDO = 50

function load(termId: number): Plan | null {
  try {
    const plan = JSON.parse(localStorage.getItem(KEY + termId) ?? 'null') as Plan | null
    if (plan?.termId !== termId || !Array.isArray(plan.lessons)) return null
    const words = JSON.parse(sessionStorage.getItem(KEY + termId) ?? '{}') as Plan['typed']
    const typed = { ...plan.typed, ...words }
    return Object.keys(typed).length ? { ...plan, typed } : plan
  } catch {
    return null
  }
}

function store(termId: number, plan: Plan | null) {
  try {
    if (!plan) {
      localStorage.removeItem(KEY + termId)
      return sessionStorage.removeItem(KEY + termId)
    }
    // 표에 적은 글자에는 사람 이름이 있을 수 있어 이 탭을 닫으면 사라지는 곳에 따로 둔다
    const cells = Object.entries(plan.typed ?? {})
    const pick = (word: boolean) =>
      Object.fromEntries(cells.filter(([, v]) => (typeof v === 'string') === word))
    localStorage.setItem(KEY + termId, JSON.stringify({ ...plan, typed: pick(false) }))
    sessionStorage.setItem(KEY + termId, JSON.stringify(pick(true)))
  } catch {
    // 저장 공간이 막혀 있어도 화면은 계속 쓸 수 있다
  }
}

/** 짜는 중인 시간표. 이 브라우저에 학기마다 하나씩 자동으로 남는다 (이름 없이 번호만). */
export function usePlan(termId: number, homeRooms: HomeRooms) {
  // 그사이 홈교실이 바뀌었을 수 있어 불러올 때도 한 번 맞춘다
  const [past, setPast] = useState<(Plan | null)[]>(() => {
    const saved = load(termId)
    return [saved && tidy(saved, homeRooms)]
  })
  const plan = past.at(-1) ?? null
  const save = (next: (Plan | null)[]) => {
    setPast(next)
    store(termId, next.at(-1) ?? null)
  }
  return {
    plan,
    /** 바꾼 뒤에는 겹치게 된 배치를 뺀다 */
    set: (next: Plan) => save([...past.slice(-MAX_UNDO), tidy(next, homeRooms)]),
    reset: () => save([null]),
    canUndo: past.length > 1 && past.at(-2) !== null,
    undo: () => save(past.slice(0, -1)),
  }
}
export type PlanStore = ReturnType<typeof usePlan>
