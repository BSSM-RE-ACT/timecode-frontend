/** AI 도우미 (백엔드 app/schemas/assistant.py, TCB-43). 응답은 초안이라 저장된 것이 아니다. */
import type { CellSwap, ChangeCreate, FreeTeachersRead } from './admin-schedule'

export type AssistantIntent = 'substitute' | 'cancel' | 'room' | 'swap' | 'event' | 'other'
export type AssistantAsk = { text: string }
export type FreeTeacher = FreeTeachersRead['periods'][number]['teachers'][number]

export type DraftChange = {
  label: string
  /** 보강이면 new_teacher_id 를 골라 채운 뒤 등록한다 */
  change: ChangeCreate
  /** 보강 후보. 같은 과목 먼저, 그날 시수가 적은 순 */
  candidates: FreeTeacher[]
}

export type AssistantDraft = {
  intent: AssistantIntent
  confidence: number
  /** 문장에서 찾은 말과 읽은 값. 못 읽었으면 value 가 null */
  understood: { label: string; text: string; value: string | null }[]
  /** 더 알려 줘야 하는 것 */
  questions: string[]
  notes: string[]
  changes: DraftChange[]
  swap: { source_label: string; target_label: string; swap: CellSwap } | null
}

export type NoticeRead = { date: string; count: number; text: string }

export type SheetRow = {
  source: string
  day: string
  period: number
  group: string
  subject: string
  /** 여러 명이면 쉼표로 나눔 */
  teacher: string
  room: string
}
export type SheetField = 'group' | 'subject' | 'teacher' | 'room'
export type UnknownValue = { field: SheetField; text: string; count: number; suggestions: string[] }
export type SheetFit = { rows: SheetRow[]; unknown: UnknownValue[]; notes: string[] }
export type SheetExport = { term_code: string; effective_from: string; rows: SheetRow[] }
