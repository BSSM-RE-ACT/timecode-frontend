import { assert, test } from 'vitest'
import { checkPeriods, checkSchoolEmail, checkTermDates, termOn, todaySeoul } from './validate'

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
