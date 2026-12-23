import { http, HttpResponse } from 'msw'
import sample from './data/sample-timetable.json'

/**
 * 기준 데이터·엑셀 업로드 목 (TCF-7). 새로고침하면 처음 값으로 돌아간다.
 *   - `/api/admin/{자원}` CRUD: 명세 6장 기준. 백엔드에 아직 없다.
 *     수정은 version이 다르면 409, 다른 데이터가 쓰고 있으면 삭제 409
 *   - `/api/admin/import/*`: 백엔드 TCB-10과 같은 모양.
 *     파일 이름에 "오류"가 있으면 위반 목록, "만료"가 있으면 저장할 때 409
 */

type Row = Record<string, unknown> & { version: number }

// 관리자 화면은 실명을 보여 준다. 백엔드 app/sample_data.py 의 지어낸 이름과 같다 (id 순서).
const TEACHERS =
  '김민준 이서연 박지훈 최유진 정하늘 강도윤 조수아 윤재원 장예린 임태호 한소희 오건우 서지민 신동현 권나래 허윤진 배성호'.split(
    ' ',
  )

const v1 = <T extends object>(rows: T[]) => rows.map((r) => ({ ...r, version: 1 }))

const db: Record<string, Row[]> = {
  terms: v1([sample.term]),
  subjects: v1(sample.subjects),
  rooms: v1(sample.rooms),
  groups: v1(sample.groups.map((g) => ({ ...g, home_room_id: g.id }))),
  roster: v1([
    ...TEACHERS.map((name, i) => ({
      id: i + 1,
      email: `teacher${i + 1}@bssm.hs.kr`,
      name,
      kind: 'teacher',
      user_id: i < 5 ? i + 10 : null,
    })),
    { id: 18, email: 'office@bssm.hs.kr', name: '문가람', kind: 'staff', user_id: null },
  ]),
  teachers: v1(
    sample.teachers.map((t, i) => ({
      id: t.id,
      name: TEACHERS[i],
      roster_id: t.id,
      subjects: t.subjects,
    })),
  ),
  'period-sets': v1([
    { id: 1, term_id: 1, name: '기본', periods: sample.periods },
    {
      id: 2,
      term_id: 1,
      name: '시험',
      periods: [
        { number: 1, start_time: '09:00', end_time: '09:50' },
        { number: 2, start_time: '10:10', end_time: '11:00' },
        { number: 3, start_time: '11:20', end_time: '12:10' },
      ],
    },
  ]),
  holidays: v1([
    { date: '2026-12-25', name: '성탄절' },
    { date: '2027-01-01', name: '신정' },
  ]),
  'day-schedules': v1([
    { date: '2026-12-17', period_set_id: 2 },
    { date: '2026-12-18', period_set_id: 2 },
  ]),
}

const UNIQUE: Record<string, string> = {
  terms: 'code',
  subjects: 'name',
  rooms: 'name',
  groups: 'code',
  roster: 'email',
  holidays: 'date',
  'day-schedules': 'date',
}

/** 지우려는 항목을 쓰는 곳이 있는지. 샘플 시간표에 나오는 id는 쓰는 중으로 본다. */
const IN_USE: Record<string, (id: number) => boolean> = {
  terms: (id) => id === 1,
  subjects: (id) => id <= sample.subjects.length,
  rooms: (id) => id <= sample.rooms.length,
  groups: (id) => id <= sample.groups.length,
  teachers: (id) => id <= 15, // 16·17은 기본 수업이 없는 교사
  roster: (id) => db.teachers!.some((t) => t.roster_id === id),
}

const fail = (status: number, detail: string) => HttpResponse.json({ detail }, { status })
const keyOf = (name: string) => (UNIQUE[name] === 'date' ? 'date' : 'id')

const crud = Object.keys(db).flatMap((name) => {
  const url = `/api/admin/${name}`
  const key = keyOf(name)
  const rows = () => db[name]!
  const find = (value: unknown) => rows().find((r) => String(r[key]) === String(value))
  const taken = (body: Row, self?: Row) => {
    const field = UNIQUE[name]
    return !!field && field in body && rows().some((r) => r !== self && r[field] === body[field])
  }
  return [
    http.get(url, () => HttpResponse.json(rows())),
    http.post(url, async ({ request }) => {
      const body = (await request.json()) as Row
      if (taken(body)) return fail(409, '이미 존재하는 값입니다')
      const id = Math.max(0, ...rows().map((r) => Number(r.id ?? 0))) + 1
      const row: Row = {
        ...(key === 'id' && { id }),
        ...(name === 'roster' && { user_id: null }),
        ...body,
        version: 1,
      }
      rows().push(row)
      return HttpResponse.json(row, { status: 201 })
    }),
    http.patch(`${url}/:key`, async ({ params, request }) => {
      const row = find(params.key)
      if (!row) return fail(404, '항목을 찾을 수 없습니다')
      const { version, ...body } = (await request.json()) as Row
      if (version !== row.version)
        return fail(409, '다른 사람이 먼저 수정했습니다. 새로고침 후 다시 시도하세요')
      if (taken(body as Row, row)) return fail(409, '이미 존재하는 값입니다')
      Object.assign(row, body, { version: row.version + 1 })
      return HttpResponse.json(row)
    }),
    http.delete(`${url}/:key`, ({ params }) => {
      const row = find(params.key)
      if (!row) return fail(404, '항목을 찾을 수 없습니다')
      if (IN_USE[name]?.(Number(row.id))) return fail(409, '다른 데이터가 참조 중입니다')
      db[name] = rows().filter((r) => r !== row)
      return new HttpResponse(null, { status: 204 })
    }),
  ]
})

async function fileName(request: Request) {
  const file = (await request.formData()).get('file')
  return file instanceof File ? file.name.normalize('NFC') : ''
}

const violation = (sheet: string, cell: string, code: string, message: string) => ({
  row: Number(cell.slice(1)),
  cell,
  code,
  message,
  sheet,
})

const imports = [
  http.post('/api/admin/import/dry-run', async ({ request }) => {
    if ((await fileName(request)).includes('오류'))
      return HttpResponse.json({
        violations: [
          violation('교사', 'B2', 'email', '올바른 이메일이 필요합니다.'),
          violation('기본시간표', 'D2', 'period', '정규 1~7교시만 허용합니다.'),
          violation('기본시간표', 'G2', 'teacher', '등록된 교사 이름을 입력하세요.'),
        ],
      })
    return HttpResponse.json({ violations: [] }, { headers: { ETag: '"mock-revision"' } })
  }),
  http.post('/api/admin/import/commit', async ({ request }) => {
    if ((await fileName(request)).includes('만료'))
      return HttpResponse.json(
        {
          violations: [
            {
              row: null,
              cell: null,
              code: 'stale_preview',
              message: '파일 또는 데이터가 바뀌었습니다. 다시 검증하세요.',
              sheet: '기본시간표',
            },
          ],
        },
        { status: 409 },
      )
    return HttpResponse.json({ batch_id: 1, row_counts: { 기본시간표: 1 } })
  }),
]

export const masterHandlers = [...crud, ...imports]
