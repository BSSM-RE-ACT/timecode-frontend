import type {
  AssistantDraft,
  AssistantIntent,
  ChangeCreate,
  SheetRow,
  UnknownValue,
} from '@timecode/api'

export const INTENTS: Record<AssistantIntent, string> = {
  substitute: '보강',
  cancel: '휴강',
  room: '교실변경',
  swap: '교체',
  event: '행사',
  other: '알 수 없음',
}

/** 초안 위에 사람이 고친 것. 번호는 changes 의 순서 */
export type Edits = {
  removed: ReadonlySet<number>
  teachers: Readonly<Record<number, number>>
  memo: string
}

export const editsOf = (draft: AssistantDraft): Edits => ({
  removed: new Set(),
  teachers: Object.fromEntries(
    draft.changes.flatMap(({ change }, i) =>
      change.new_teacher_id ? [[i, change.new_teacher_id]] : [],
    ),
  ),
  memo: (draft.swap?.swap.memo ?? draft.changes[0]?.change.memo) || '',
})

/** 등록할 변경. 보강인데 대신할 교사를 안 고른 것이 있으면 null */
export function toChanges(draft: AssistantDraft, edits: Edits): ChangeCreate[] | null {
  const kept = draft.changes.flatMap(({ change }, i) => {
    if (edits.removed.has(i)) return []
    const memo = edits.memo.trim() || null
    return change.type === 'substitute'
      ? [{ ...change, memo, new_teacher_id: edits.teachers[i] ?? null }]
      : [{ ...change, memo }]
  })
  return kept.some((c) => c.type === 'substitute' && !c.new_teacher_id) ? null : kept
}

/** 사람이 고른 이름으로 바꾼 줄. fixes 의 키는 fixKey */
export const fixKey = (u: Pick<UnknownValue, 'field' | 'text'>) => `${u.field}:${u.text}`

export function applyFixes(rows: SheetRow[], fixes: Readonly<Record<string, string>>): SheetRow[] {
  const fix = (field: UnknownValue['field'], text: string) => fixes[fixKey({ field, text })] || text
  return rows.map((row) => ({
    ...row,
    group: fix('group', row.group),
    subject: fix('subject', row.subject),
    room: fix('room', row.room),
    teacher: [...new Set(row.teacher.split(', ').map((t) => fix('teacher', t)))].join(', '),
  }))
}
