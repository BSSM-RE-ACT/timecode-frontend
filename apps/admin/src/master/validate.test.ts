import { assert, test } from 'vitest'
import {
  checkPeriods,
  checkSchoolEmail,
  checkTermDates,
  termOn,
  todaySeoul,
  withBreaks,
} from './validate'

const p = (number: number, start_time: string, end_time: string) => ({
  number,
  start_time,
  end_time,
})

test('교시표: 비운 교시는 건너뛰고 겹침·순서를 막는다', () => {
  assert.strictEqual(
    checkPeriods([p(1, '08:40', '09:30'), p(2, '', ''), p(3, '09:30', '10:20')]),
    null,
  )
  assert.match(checkPeriods([p(1, '', '')])!, /하나 이상/)
  assert.match(checkPeriods([p(1, '08:40', '')])!, /모두 입력/)
  assert.match(checkPeriods([p(8, '16:40', '17:30')])!, /방과후1은 8·9교시/)
  assert.match(checkPeriods([p(1, '09:30', '08:40')])!, /늦어야/)
  assert.match(checkPeriods([p(1, '08:40', '09:30'), p(2, '09:20', '10:10')])!, /겹쳐요/)
})

test('학기: 기간이 뒤집히거나 다른 학기와 겹치면 막는다', () => {
  const others = [{ code: '2026-2', start_date: '2026-08-17', end_date: '2027-02-12' }]
  assert.strictEqual(checkTermDates('2027-03-02', '2027-07-20', others), null)
  assert.match(checkTermDates('2027-02-12', '2027-07-20', others)!, /2026-2/)
  assert.match(checkTermDates('2027-07-20', '2027-03-02', [])!, /늦어야/)
})

test('명단: 학교 계정만 받는다', () => {
  assert.strictEqual(checkSchoolEmail('hong@bssm.hs.kr'), null)
  for (const bad of ['hong@gmail.com', '@bssm.hs.kr', 'a b@bssm.hs.kr', 'a@b@bssm.hs.kr'])
    assert.ok(checkSchoolEmail(bad), bad)
})

test('날짜가 속한 학기와 서울 기준 오늘', () => {
  const term = { start_date: '2026-08-17', end_date: '2027-02-12' }
  assert.strictEqual(termOn([term], '2027-02-12'), term)
  assert.strictEqual(termOn([term], '2027-02-13'), undefined)
  assert.strictEqual(todaySeoul(new Date('2026-12-22T15:30:00Z')), '2026-12-23')
})

test('실제 교시표에 점심과 석식 줄을 넣는다', () => {
  const p = (number: number, start_time: string, end_time: string) => ({
    number,
    start_time,
    end_time,
  })
  const rows = withBreaks([
    p(5, '13:20:00', '14:10:00'),
    p(4, '11:40:00', '12:30:00'),
    p(7, '15:20:00', '16:10:00'),
    p(8, '16:30:00', '17:20:00'),
    p(9, '17:20:00', '18:10:00'),
    p(10, '19:00:00', '19:50:00'),
  ])
  // 5교시와 7교시 사이처럼 빠진 교시가 있어도 점심은 한 번뿐이다
  assert.deepStrictEqual(
    rows.filter((r) => r.name).map((r) => [r.name, r.start_time, r.end_time]),
    [
      ['점심', '12:30:00', '13:20:00'],
      ['석식', '18:10:00', '19:00:00'],
    ],
  )
})
