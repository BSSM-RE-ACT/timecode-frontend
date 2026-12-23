import { assert, test } from 'vitest'
import {
  cellText,
  columnLabel,
  startDates,
  termChoices,
  toPreview,
  violationsCsv,
} from './workbook'

const base = ['학기코드', '적용시작일', '요일', '교시', '그룹코드', '과목', '교사', '교실']
const empty = base.map(() => null)

test('빈 행을 빼도 엑셀 행 번호를 유지한다', () => {
  const sheet = toPreview([
    { sheet: '안내', data: [['설명']] },
    {
      sheet: '기본시간표',
      data: [
        base,
        empty,
        empty,
        ['2027-1', new Date('2027-03-02T00:00:00Z'), '월', 9, '1-1', '국어', null, null],
      ],
    },
  ])[0]!
  assert.strictEqual(sheet.name, '기본시간표')
  assert.deepEqual(sheet.rows, [
    { number: 4, cells: ['2027-1', '2027-03-02', '월', '9', '1-1', '국어', '', ''] },
  ])
  assert.deepEqual(startDates([sheet]), ['2027-03-02'])
})

test('헤더만 있는 시트는 미리보기에서 뺀다', () => {
  assert.deepEqual(toPreview([{ sheet: '과목', data: [['이름'], [null]] }]), [])
})

test('시간은 날짜·소수·글자 모두 HH:MM으로 보인다', () => {
  assert.strictEqual(cellText(new Date('1899-12-31T08:40:00Z'), '시작'), '08:40')
  assert.strictEqual(cellText(0.375, '시작'), '09:00')
  assert.strictEqual(cellText('09:30', '종료'), '09:30')
  assert.strictEqual(cellText(1, '교시'), '1')
})

test('셀 주소를 양식의 열 이름으로 바꾼다', () => {
  assert.strictEqual(columnLabel({ sheet: '기본시간표', cell: 'D34' }), '교시')
  assert.strictEqual(columnLabel({ sheet: '교실', cell: 'C2' }), 'C열')
  assert.strictEqual(columnLabel({ sheet: '기본시간표', cell: null }), '—')
})

test('교시 시트의 학기를 정할 수 없을 때만 고르게 한다', () => {
  const sheet = (name: string, ...first: string[]) => ({
    name,
    headers: [],
    rows: first.map((v, i) => ({ number: i + 2, cells: [v] })),
  })
  const period = sheet('교시', '기본')
  assert.deepEqual(termChoices([sheet('과목', '국어')], ['2026-2', '2027-1']), [])
  assert.deepEqual(termChoices([period], ['2026-2']), [])
  assert.deepEqual(termChoices([period], ['2026-2', '2027-1']), ['2026-2', '2027-1'])
  assert.deepEqual(termChoices([period, sheet('학기', '2027-1')], ['2026-2', '2027-1']), [])
  assert.deepEqual(termChoices([period, sheet('기본시간표', '2027-1')], ['2026-2', '2027-1']), [])
  assert.deepEqual(termChoices([sheet('학기', '2027-1', '2027-2'), period], []), [
    '2027-1',
    '2027-2',
  ])
})

test('위반 목록 CSV는 BOM으로 시작하고 따옴표를 이스케이프한다', () => {
  const csv = violationsCsv([
    { sheet: '교사', row: 3, cell: 'B3', code: 'email', message: '"a", 형식 오류' },
  ])
  assert.strictEqual(csv, '\uFEFF시트,행,열,내용\r\n"교사","3","이메일","""a"", 형식 오류"')
})
