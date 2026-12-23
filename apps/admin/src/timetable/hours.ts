import type { HoursRead } from '@timecode/api'

export type HoursRow = {
  id: number
  name: string
  /** 보강을 뺀 정규 수업 */
  regular: number
  substituted: number
  /** 보강한 날짜와 횟수 */
  substitutedOn: { date: string; count: number }[]
  total: number
}

/** 하루씩 받은 시수를 요일별·교사별로 합친다. 교사는 총시수 적은 순이고, 그 주 수업이 아예 없는 교사는 뺀다. */
export function summarizeHours(days: HoursRead[]) {
  const byDay = days.map((d) => {
    const substituted = d.teachers.reduce((n, t) => n + t.substituted, 0)
    const total = d.teachers.reduce((n, t) => n + t.actual, 0)
    return { date: d.date_from, regular: total - substituted, substituted, total }
  })

  const rows = new Map<number, HoursRow>()
  for (const day of days)
    for (const t of day.teachers) {
      if (!t.base && !t.actual) continue
      const row = rows.get(t.teacher_id) ?? {
        id: t.teacher_id,
        name: t.name,
        regular: 0,
        substituted: 0,
        substitutedOn: [],
        total: 0,
      }
      row.regular += t.actual - t.substituted
      row.substituted += t.substituted
      if (t.substituted) row.substitutedOn.push({ date: day.date_from, count: t.substituted })
      row.total += t.actual
      rows.set(t.teacher_id, row)
    }
  const teachers = [...rows.values()].sort(
    (a, b) => a.total - b.total || a.name.localeCompare(b.name, 'ko'),
  )
  const average = teachers.length ? teachers.reduce((n, t) => n + t.total, 0) / teachers.length : 0
  return { byDay, teachers, average }
}

/** 엑셀에서 한글이 깨지지 않게 BOM을 붙이고, 수식으로 해석될 이름은 막는다. */
export function hoursCsv(teachers: Pick<HoursRow, 'name' | 'regular' | 'substituted' | 'total'>[]) {
  const safe = (s: string) => `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replaceAll('"', '""')}"`
  const lines = teachers.map((t) => [safe(t.name), t.regular, t.substituted, t.total].join(','))
  return '\uFEFF' + ['교사,정규,보강,합계', ...lines].join('\r\n')
}
