import { expect, it } from 'vitest'
import { hoursCsv, summarizeHours } from './hours'
import { mondayOf, today } from '../schedule/dates'
import { parseWeek } from './week'

const t = (teacher_id: number, name: string, actual: number, substituted = 0) => ({
  teacher_id,
  name,
  actual,
  substituted,
  base: 0,
  covered: 0,
  cancelled: 0,
  afterschool: 0,
})

it('하루치를 요일별·교사별로 합치고 적은 순으로 정렬한다', () => {
  const { byDay, teachers, average } = summarizeHours([
    {
      date_from: '2026-11-16',
      date_to: '2026-11-16',
      teachers: [t(1, '가', 4, 1), t(2, '나', 1), t(3, '다', 0)],
    },
    { date_from: '2026-11-17', date_to: '2026-11-17', teachers: [t(1, '가', 3), t(2, '나', 2, 2)] },
  ])
  expect(byDay.map((d) => [d.regular, d.substituted, d.total])).toEqual([
    [4, 1, 5],
    [3, 2, 5],
  ])
  expect(teachers.map((x) => [x.name, x.regular, x.substituted, x.total])).toEqual([
    ['나', 1, 2, 3],
    ['가', 6, 1, 7],
  ])
  expect(teachers[0]?.substitutedOn).toEqual([{ date: '2026-11-17', count: 2 }])
  expect(average).toBe(5)
})

it('CSV는 BOM으로 시작하고 수식처럼 보이는 이름을 막는다', () => {
  const csv = hoursCsv([{ name: '=A1', regular: 1, substituted: 0, total: 1, afterschool: 2 }])
  expect(csv.startsWith('\uFEFF교사,')).toBe(true)
  expect(csv).toContain(`"'=A1",1,0,1,2`)
})

it('주는 월요일 기준이다', () => {
  expect(mondayOf('2026-11-22')).toBe('2026-11-16')
  expect(parseWeek('2026-11-18')).toBe('2026-11-16')
  expect(parseWeek('엉터리')).toBe(mondayOf(today()))
})

it('방과후만 맡은 교사는 평균에서 뺀다', () => {
  const only = { ...t(2, '나', 0), afterschool: 4 }
  const { teachers, average } = summarizeHours([
    { date_from: '2026-11-16', date_to: '2026-11-16', teachers: [t(1, '가', 4), only] },
  ])
  expect(average).toBe(4)
  expect(teachers[0]).toMatchObject({ name: '나', total: 0, afterschool: 4, onlyAfterschool: true })
})
