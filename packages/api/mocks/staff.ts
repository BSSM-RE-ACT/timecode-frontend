import { http, HttpResponse } from 'msw'
import { db, fail, teacherInUse, type Row } from './master'

/** 교직원 한 화면 목. 교사·명단은 기준 데이터 목과 같은 값을 쓴다 (백엔드 app/services/staff.py). */
type Body = {
  name: string
  email: string | null
  kind: string
  subjects: string[]
  teacher_version?: number | null
  roster_version?: number | null
}

const URL_ = '/api/admin/staff'
const STALE = '다른 사람이 먼저 수정했습니다. 새로고침 후 다시 시도하세요'
const levels = new Map<unknown, string>([
  ['teacher1@bssm.hs.kr', 'super_admin'],
  ['teacher2@bssm.hs.kr', 'admin'],
])
// 시간표 파일에서 온 교사는 이메일이 없을 수 있다
const [last] = db.teachers!.slice(-1)
db.roster = db.roster!.filter((r) => r.id !== last!.roster_id)
last!.roster_id = null

const view = (teacher?: Row, roster?: Row) => ({
  key: teacher ? `t${teacher.id}` : `r${roster!.id}`,
  teacher_id: teacher?.id ?? null,
  roster_id: roster?.id ?? null,
  teacher_version: teacher?.version ?? null,
  roster_version: roster?.version ?? null,
  name: (teacher ?? roster!).name as string,
  email: roster?.email ?? null,
  kind: teacher ? 'teacher' : roster!.kind,
  subjects: teacher?.subjects ?? [],
  level: levels.get(roster?.email) ?? 'none',
  root: false,
  logged_in: typeof roster?.user_id === 'number',
  last_login_at: null,
})

const rosterOf = (teacher: Row) => db.roster!.find((r) => r.id === teacher.roster_id)
const people = () =>
  [
    ...db.teachers!.map((t) => view(t, rosterOf(t))),
    ...db
      .roster!.filter((r) => !db.teachers!.some((t) => t.roster_id === r.id))
      .map((r) => view(undefined, r)),
  ].sort((a, b) => a.name.localeCompare(b.name, 'ko'))

function find(key: unknown): [Row | undefined, Row | undefined] {
  const id = Number(String(key).slice(1))
  if (String(key).startsWith('t')) {
    const teacher = db.teachers!.find((t) => t.id === id)
    return [teacher, teacher && rosterOf(teacher)]
  }
  return [db.teachers!.find((t) => t.roster_id === id), db.roster!.find((r) => r.id === id)]
}

const add = (name: 'teachers' | 'roster', row: object): Row => {
  const id = Math.max(0, ...db[name]!.map((r) => Number(r.id))) + 1
  const made = { id, version: 1, ...row }
  db[name]!.push(made)
  return made
}
const drop = (name: 'teachers' | 'roster', row: Row) => {
  db[name] = db[name]!.filter((r) => r !== row)
}

function save(body: Body, teacher?: Row, roster?: Row) {
  const { name, email, kind, subjects } = body
  if (email && db.roster!.some((r) => r !== roster && r.email === email))
    return fail(409, '이미 명단에 있는 이메일입니다')
  if (kind === 'teacher' && db.teachers!.some((t) => t !== teacher && t.name === name))
    return fail(409, `${name} 교사가 이미 있습니다. 동명이인이면 '${name}A'처럼 구분해 주세요`)
  if (kind === 'staff' && teacher) {
    if (teacherInUse(Number(teacher.id)))
      return fail(409, '수업이 있는 교사는 직원으로 바꿀 수 없습니다')
    drop('teachers', teacher)
    teacher = undefined
  }
  if (email && roster) {
    if (roster.email !== email) {
      levels.set(email, levels.get(roster.email) ?? 'none')
      levels.delete(roster.email)
    }
    Object.assign(roster, { name, email, kind, version: roster.version + 1 })
  } else if (email) roster = add('roster', { name, email, kind, user_id: null })
  else if (roster) {
    levels.delete(roster.email)
    drop('roster', roster)
    roster = undefined
  }
  if (kind === 'teacher') {
    const values = { name, subjects, roster_id: roster?.id ?? null }
    if (teacher) Object.assign(teacher, values, { version: teacher.version + 1 })
    else teacher = add('teachers', values)
  }
  return HttpResponse.json(view(teacher, roster))
}

const stale = (seen: unknown, row?: Row) => (seen ?? null) !== (row?.version ?? null)

export const staffHandlers = [
  http.get(URL_, () => HttpResponse.json(people())),
  http.post(URL_, async ({ request }) => save((await request.json()) as Body)),
  http.put(`${URL_}/:id/level`, async ({ params, request }) => {
    const roster = db.roster!.find((r) => String(r.id) === params.id)
    if (!roster) return fail(404, '이미 지워졌거나 없는 항목입니다')
    levels.set(roster.email, ((await request.json()) as { level: string }).level)
    return HttpResponse.json(people().find((p) => p.roster_id === roster.id))
  }),
  http.put(`${URL_}/:key`, async ({ params, request }) => {
    const [teacher, roster] = find(params.key)
    if (!teacher && !roster) return fail(404, '이미 지워졌거나 없는 항목입니다')
    const body = (await request.json()) as Body
    if (stale(body.teacher_version, teacher) || stale(body.roster_version, roster))
      return fail(409, STALE)
    return save(body, teacher, roster)
  }),
  http.delete(`${URL_}/:key`, ({ params }) => {
    const [teacher, roster] = find(params.key)
    if (!teacher && !roster) return fail(404, '이미 지워졌거나 없는 항목입니다')
    if (teacher && teacherInUse(Number(teacher.id)))
      return fail(409, '시간표에 수업이 있어 지울 수 없습니다. 로그인만 막으려면 이메일을 비우세요')
    if (teacher) drop('teachers', teacher)
    if (roster) {
      levels.delete(roster.email)
      drop('roster', roster)
    }
    return new HttpResponse(null, { status: 204 })
  }),
]
