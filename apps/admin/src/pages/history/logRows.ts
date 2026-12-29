import {
  blockOf,
  periodName,
  type ChangeRead,
  type ImportBatchRead,
  type LockRead,
  type LogRead,
} from '@timecode/api'
import { periodLabel, shortDate } from '../../schedule/dates'
import type { Names } from '../../schedule/names'

export type Tag = { label: string; tone: 'changed' | 'cancel' | 'plain' }
export type HistoryRow = {
  key: string
  at: string
  user: string
  source: string
  target: string
  text: string
  tag: Tag
  /** 되돌리기 요청을 보낼 곳. 되돌릴 수 없으면 null */
  revert: { type: 'log' | 'batch'; id: number } | null
  /** 기본 시간표를 화면에서 저장한 묶음 (새 학기 시간표, 교실 변경) */
  plan?: boolean
}

/** 새 학기 시간표에서 저장한 묶음 (백엔드 term_plan.py의 SHEET). 업로드와 같은 방식으로 되돌린다 */
const PLAN = '시간표 짜기'
/** 기본 시간표의 교실만 바꾼 묶음 (백엔드 base_rooms.py의 SHEET) */
const ROOMS = '교실 변경'

const WEEKDAYS = ['', '월', '화', '수', '목', '금']
const CHANGE_TAGS: Record<ChangeRead['type'], Tag> = {
  swap: { label: '변경', tone: 'changed' },
  room: { label: '변경', tone: 'changed' },
  substitute: { label: '보강', tone: 'plain' },
  cancel: { label: '휴강', tone: 'cancel' },
  event: { label: '행사', tone: 'plain' },
}
const ENTITY_LABELS: Record<string, string> = {
  base_slot: '기본 시간표',
  BaseSlot: '기본 시간표',
}

const pairOf = (log: LogRead) =>
  log.entity === 'change'
    ? ((log.after ?? log.before) as ChangeRead | null)?.swap_pair_id
    : undefined

function changeText(c: ChangeRead, names: Names) {
  const when = `${shortDate(c.date)} ${c.period_number ? periodName(c.period_number) : periodLabel([])}`
  const what = {
    swap: `${names.subject(c.subject_id)} 교체`,
    room: `교실 변경 → ${names.room(c.room_id)}`,
    substitute: `보강 배정 (${names.teacher(c.new_teacher_id)})`,
    cancel: '휴강',
    event: '행사',
  }[c.type]
  return `${when} ${what}`
}

function changeTarget(c: ChangeRead, names: Names) {
  if (c.scope === 'all') return '전체'
  return c.scope === 'group' ? names.group(c.group_id) : names.teacher(c.teacher_id)
}

/** 로그 하나(교체면 2건)를 대상·내용·종류로 푼다 */
function describe(logs: LogRead[], names: Names): Pick<HistoryRow, 'target' | 'text' | 'tag'> {
  const log = logs[0]!
  const value = (log.after ?? log.before) as Record<string, unknown>
  const suffix = { create: '', update: ' 수정', delete: ' 삭제' }[log.action]

  if (log.entity === 'change') {
    const all = logs.map((l) => (l.after ?? l.before) as ChangeRead)
    const [c, other] = [...all].sort((a, b) => a.id - b.id) as [ChangeRead, ChangeRead?]
    const memo = c.memo ? ` (${c.memo})` : ''
    // 방과후는 두 교시에 같은 변경이 묶여 있어 한 건으로 적는다
    if (other && !(c.period_number && blockOf(c.period_number)))
      return {
        target: [...new Set([changeTarget(c, names), changeTarget(other, names)])].join(', '),
        text: `${shortDate(c.date)} ${c.period_number}교시 ↔ ${
          other.date === c.date ? '' : `${shortDate(other.date)} `
        }${other.period_number}교시 교체${suffix}${memo}`,
        tag: CHANGE_TAGS.swap,
      }
    return {
      target: changeTarget(c, names),
      text: `${changeText(c, names)}${suffix}${memo}`,
      tag: CHANGE_TAGS[c.type],
    }
  }
  if (log.entity === 'slot_lock') {
    const l = value as LockRead
    const when = l.date ? shortDate(l.date) : l.weekday ? `매주 ${WEEKDAYS[l.weekday]}` : '매일'
    return {
      target: names.group(l.group_id) || names.teacher(l.teacher_id) || names.room(l.room_id),
      text: `${when} ${l.period_number}교시 ${log.action === 'delete' ? '고정 해제' : `고정${suffix}`}`,
      tag: { label: '고정', tone: 'plain' },
    }
  }
  if (log.entity === 'holiday')
    return {
      target: '전체',
      text: `${shortDate(String(value.date))} 휴일 ${value.name}${suffix}`,
      tag: { label: '휴일', tone: 'cancel' },
    }
  if (log.entity === 'day_schedule')
    return {
      target: '전체',
      text: `${shortDate(String(value.date))} 교시표 변경${suffix}`,
      tag: { label: '교시표', tone: 'plain' },
    }
  const label = ENTITY_LABELS[log.entity] ?? log.entity
  return {
    target: label,
    text: `${label} #${log.entity_id}${suffix || ' 등록'}`,
    tag: { label: '데이터', tone: 'plain' },
  }
}

/** 이어진 로그 중 교체 2건은 한 줄로 묶는다 */
function groupLogs(logs: LogRead[]) {
  const groups: LogRead[][] = []
  for (const log of logs) {
    const last = groups.at(-1)
    const pair = pairOf(log)
    const joins =
      !!pair &&
      last?.length === 1 &&
      pairOf(last[0]!) === pair &&
      last[0]!.action === log.action &&
      last[0]!.entity_id !== log.entity_id
    if (joins) last.push(log)
    else groups.push([log])
  }
  return groups
}

/** 변경 기록과 엑셀 업로드를 시간순(최신 먼저)으로 합친다. logs 도 최신 먼저 와야 한다. */
export function historyRows(logs: LogRead[], batches: ImportBatchRead[], names: Names) {
  const rows = groupLogs(logs).map((group): HistoryRow => ({
    key: `log-${group[0]!.id}`,
    at: group[0]!.created_at,
    user: group[0]!.user_name,
    source: group[0]!.source,
    ...describe(group, names),
    revert: group.every((l) => l.can_revert) ? { type: 'log', id: group[0]!.id } : null,
  }))
  const uploads = batches.map((b): HistoryRow => {
    const undone = b.reverted_at ? ' · 되돌림' : ''
    const saved =
      PLAN in b.row_counts
        ? `새 학기 시간표 ${b.row_counts[PLAN]!.toLocaleString()}칸 저장`
        : ROOMS in b.row_counts
          ? `매주 교실 변경 ${b.row_counts[ROOMS]!.toLocaleString()}칸`
          : null
    const sheets = Object.entries(b.row_counts)
      .map(([sheet, n]) => `${sheet} ${n.toLocaleString()}행`)
      .join(', ')
    return {
      ...(saved && { plan: true }),
      key: `batch-${b.id}`,
      at: b.committed_at,
      user: b.user_name,
      source: b.source,
      target: saved ? '기본 시간표' : '업로드',
      text: (saved ?? `${sheets} (업로드 #${b.id})`) + undone,
      tag: { label: saved ? '저장' : '업로드', tone: 'plain' },
      revert: b.reverted_at ? null : { type: 'batch', id: b.id },
    }
  })
  return [...rows, ...uploads].sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
}
