import { expect, it } from 'vitest'
import {
  changedBlocks,
  changeSentence,
  countHours,
  findLunch,
  holidayNames,
  nowLessons,
  periodLabel,
  readGridDays,
  readPeriods,
  shortGroup,
  toBlocks,
  toSlots,
  visibleDays,
  weekSummary,
} from './timetable-grid'
import { shortSubject } from './subject-names'

const named = (name: string) => ({ name })
const original = { subject: named('영어'), teachers: [named('박○진')], room: named('1-2교실') }
const cell = (period: number, subject: string, extra = {}) => ({
  period_number: period,
  group: { id: 2, name: '1학년 2반' },
  subject: named(subject),
  teachers: [named('김○지')],
  room: named('1-2교실'),
  status: 'normal' as const,
  changed: false,
  original: null,
  ...extra,
})
const changed = { status: 'changed' as const, changed: true, original }
const read = (...cells: ReturnType<typeof cell>[]) =>
  readGridDays({ days: [{ date: '2026-11-17', cells }] })
const lessons = (...cells: ReturnType<typeof cell>[]) => read(...cells)[0]?.lessons ?? []

const periods = readPeriods([
  { number: 3, start_time: '10:40:00', end_time: '11:30:00' },
  { number: 4, start_time: '11:40:00', end_time: '12:30:00' },
  { number: 5, start_time: '13:30:00', end_time: '14:20:00' },
  { number: 6, start_time: '14:30:00', end_time: '15:20:00' },
])

it('이어지는 같은 수업만 묶고 점심시간에서는 나눈다', () => {
  const day = lessons(
    cell(3, '운영체제'),
    cell(4, '운영체제'),
    cell(5, '운영체제'),
    cell(7, '국어'),
  )
  const spans = (after: number | null) => toBlocks(day, after).map(({ start, end }) => [start, end])
  expect(spans(4)).toEqual([
    [3, 4],
    [5, 5],
    [7, 7],
  ])
  expect(spans(null)).toEqual([
    [3, 5],
    [7, 7],
  ])
})

it('과목이 같아도 교사나 원래 수업이 다르면 묶지 않는다', () => {
  const day = lessons(
    cell(1, '국어'),
    cell(2, '국어', { teachers: [named('이○희')] }),
    cell(3, '국어', { ...changed, teachers: [named('이○희')] }),
  )
  expect(toBlocks(day, null)).toHaveLength(3)
})

it('같은 교시의 합반 수업은 한 칸에 넣고 한 시간으로 센다', () => {
  const days = read(cell(1, '체육'), cell(1, '체육', { group: { id: 3, name: '1학년 3반' } }))
  const blocks = toBlocks(days[0]?.lessons ?? [], null)
  expect(blocks).toHaveLength(1)
  expect(blocks[0]?.lessons.map(({ group }) => group)).toEqual(['1-2', '1-3'])
  expect(countHours(days)).toBe(1)
})

it('휴강과 행사는 수업 시간으로 세지 않는다', () => {
  const days = read(
    cell(1, '체육'),
    cell(2, '국어', { status: 'cancelled' }),
    cell(3, '수학', { status: 'event' }),
  )
  expect(countHours(days)).toBe(1)
})

it('무엇이 바뀌었는지 과목, 교사, 교실 순으로 찾는다', () => {
  const change = (subject: string, extra = {}) =>
    lessons(cell(1, subject, { ...changed, ...extra }))[0]?.change
  expect(change('국어')).toEqual({ from: '영어', to: '국어', about: '' })
  expect(change('영어')).toEqual({ from: '박○진', to: '김○지', about: '영어' })
  expect(change('영어', { teachers: original.teachers, room: named('컴퓨터실') })).toEqual({
    from: '1-2교실',
    to: '컴퓨터실',
    about: '영어',
  })
  expect(change('국어', { original: null })).toEqual({ from: '', to: '국어', about: '' })
  expect(change('영어', { status: 'cancelled' })).toEqual({ from: '영어', to: '휴강', about: '' })
  expect(change('영어', { status: 'event' })).toEqual({ from: '영어', to: '행사', about: '' })
  expect(lessons(cell(1, '국어'))[0]?.change).toBeNull()
})

it('바뀐 내용을 원래 수업과 함께 문장으로 알려 준다', () => {
  const sentence = (subject: string, extra = {}) =>
    changeSentence(lessons(cell(1, subject, { ...changed, ...extra }))[0]!)
  const before = '원래는 영어(박○진) 시간이었어요.'
  expect(sentence('국어')).toBe(`김○지 선생님 수업으로 바뀌었어요. ${before}`)
  expect(sentence('영어')).toBe('김○지 선생님이 대신 수업해요. 원래는 박○진 선생님 수업이었어요.')
  expect(sentence('영어', { teachers: original.teachers, room: named('컴퓨터실') })).toBe(
    '교실이 바뀌었어요. 컴퓨터실에서 수업해요. 원래 교실: 1-2교실',
  )
  expect(sentence('영어', { status: 'cancelled' })).toBe(`휴강이에요. ${before}`)
  expect(sentence('국어', { original: null })).toBe('원래 없던 수업이 새로 생겼어요.')
  expect(changeSentence(lessons(cell(1, '국어'))[0]!)).toBe('')
})

it('바뀐 수업은 묶은 칸으로 세고, 휴강은 수업 시간에서 뺀다', () => {
  const days = read(
    cell(1, '국어', changed),
    cell(2, '국어', changed),
    cell(3, '수학'),
    cell(4, '영어', { ...changed, status: 'cancelled' }),
  )
  const count = changedBlocks(days, 4).length
  expect(count).toBe(2)
  expect(weekSummary('groups', days, count, true)).toBe('이번 주 바뀐 수업 2건')
  expect(weekSummary('teachers', days, count, false)).toBe('주 3시간 · 바뀐 수업 2건')
  expect(weekSummary('teachers', days, count, false, 1)).toBe('주 3시간 · 바뀐 수업 2건 (휴강 1건)')
  expect(weekSummary('rooms', days, count, true)).toBe('빈 칸 = 사용 가능 · 주 3시간 사용')
})

it('주말은 수업이 있을 때만 보여 준다', () => {
  const days = readGridDays({
    days: [
      { date: '2026-11-22', cells: [] },
      { date: '2026-11-21', cells: [cell(1, '국어')] },
      { date: '2026-11-20', cells: [] },
    ],
  })
  expect(visibleDays(days).map(({ date }) => date)).toEqual(['2026-11-20', '2026-11-21'])
})

it('휴일 이름을 읽고, 예전 응답처럼 없으면 비워 둔다', () => {
  const days = readGridDays({
    days: [
      { date: '2026-12-31', cells: [cell(1, '국어')], holiday: null },
      { date: '2027-01-01', cells: [], holiday: '신정' },
      { date: '2027-01-02', cells: [] },
    ] as Parameters<typeof readGridDays>[0]['days'],
  })
  expect(days.map(({ holiday }) => holiday)).toEqual([undefined, '신정', undefined])
  expect(holidayNames(days)).toBe('신정')
  expect(holidayNames(days.slice(0, 1))).toBeUndefined()
})

it('교시 시각에서 점심시간을 찾고, 잘못된 응답은 거부한다', () => {
  expect(findLunch(periods)).toEqual({ after: 4, start: '12:30', end: '13:30' })
  expect(findLunch(periods.slice(0, 2))).toBeNull()
  expect(() => readPeriods({})).toThrow()
  expect(() => readPeriods([{ number: 1, start_time: '9시', end_time: '10시' }])).toThrow()
})

it('지금 수업과 다음 수업을 찾는다', () => {
  const days = read(cell(3, '국어'), cell(4, '국어'), cell(5, '수학'))
  const at = (time: string, date = '2026-11-17') => {
    const result = nowLessons(days, periods, 4, { date, time })
    return (
      result && [
        result.current?.period.end,
        result.current?.block.lessons[0]?.subject,
        result.next?.lessons[0]?.subject,
      ]
    )
  }
  expect(at('08:00')).toEqual([undefined, undefined, '국어'])
  // 묶인 수업이 이어지는 동안 다음 수업은 묶음 뒤의 수업이다
  expect(at('10:40')).toEqual(['11:30', '국어', '수학'])
  expect(at('12:30')).toEqual([undefined, undefined, '수학'])
  expect(at('13:30')).toEqual(['14:20', '수학', undefined])
  expect(at('14:20')).toBeNull()
  expect(at('10:40', '2026-11-18')).toBeNull()
})

it('학급 이름을 짧게 줄인다', () => {
  expect(shortGroup('2학년 1반')).toBe('2-1')
  expect(shortGroup('밴드부')).toBe('밴드부')
})

it('좁은 칸에는 과목 줄임말을 쓰고, 정해 둔 줄임말이 없으면 그대로 쓴다', () => {
  expect(shortSubject('인공지능')).toBe('AI')
  expect(shortSubject('진로와 독서')).toBe('진로')
  expect(shortSubject('자율·자치활동')).toBe('자율')
  expect(shortSubject('수학')).toBe('수학')
})

it('방과후 두 교시는 이어지는 강좌가 같아도 묶음마다 한 칸이다', () => {
  const day = lessons(
    cell(7, '국어'),
    cell(8, '로봇 제작'),
    cell(9, '로봇 제작'),
    cell(10, '로봇 제작'),
    cell(11, '로봇 제작'),
  )
  for (const blocks of [toBlocks(day, 4), toSlots(day)]) {
    expect(blocks.map(periodLabel)).toEqual(['7교시', '방과후1', '방과후2'])
    expect(blocks.at(-1)?.lessons).toHaveLength(1)
  }
  expect(countHours([{ date: '2026-11-17', lessons: day }])).toBe(5)
})

it('방과후 앞의 쉬는 시간은 점심시간이 아니다', () => {
  const evening = readPeriods([
    { number: 7, start_time: '15:30', end_time: '16:20' },
    { number: 8, start_time: '17:00', end_time: '17:50' },
  ])
  expect(findLunch(evening)).toBeNull()
})
