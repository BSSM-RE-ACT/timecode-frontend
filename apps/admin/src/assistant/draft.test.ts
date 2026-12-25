import { describe, expect, it } from 'vitest'
import type { AssistantDraft, ChangeType } from '@timecode/api'
import { applyFixes, editsOf, toChanges } from './draft'

const change = (type: ChangeType, new_teacher_id: number | null = null) => ({
  label: '',
  change: { date: '2026-12-28', scope: 'group' as const, type, new_teacher_id, memo: '출장' },
  candidates: [],
})
const draft = (...changes: AssistantDraft['changes']): AssistantDraft => ({
  intent: 'substitute',
  confidence: 1,
  understood: [],
  questions: [],
  notes: [],
  changes,
  swap: null,
})

describe('toChanges', () => {
  it('보강은 대신할 교사를 모두 골라야 등록할 수 있다', () => {
    const d = draft(change('substitute', 7), change('substitute'))
    const edits = editsOf(d)
    expect(edits.memo).toBe('출장')
    expect(toChanges(d, edits)).toBeNull()
    expect(
      toChanges(d, { ...edits, teachers: { ...edits.teachers, 1: 9 } })?.map(
        (c) => c.new_teacher_id,
      ),
    ).toEqual([7, 9])
  })

  it('뺀 줄은 보내지 않고 사유를 고칠 수 있다', () => {
    const d = draft(change('substitute'), change('cancel'))
    const edits = { ...editsOf(d), removed: new Set([0]), memo: ' ' }
    expect(toChanges(d, edits)).toEqual([expect.objectContaining({ type: 'cancel', memo: null })])
  })
})

it('applyFixes: 고른 이름만 바꾸고 나머지는 그대로 둔다', () => {
  const row = {
    source: '',
    day: '월',
    period: 1,
    group: '1-1',
    subject: '플밍',
    teacher: '김가람, 이나래',
    room: '',
  }
  expect(applyFixes([row], { 'subject:플밍': '프로그래밍', 'teacher:이나래': '이나라' })).toEqual([
    { ...row, subject: '프로그래밍', teacher: '김가람, 이나라' },
  ])
  // 과목 이름이 같아도 다른 칸은 건드리지 않는다
  expect(applyFixes([row], { 'room:플밍': 'X' })[0]!.subject).toBe('플밍')
})
