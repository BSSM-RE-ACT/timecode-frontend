/** 업로드 양식(명세 11장) 해석. 검증은 서버가 하고, 여기서는 미리보기에 필요한 것만 다룬다. */

export const SHEETS: Record<string, readonly string[]> = {
  학기: ['학기코드', '시작일', '종료일'],
  교시: ['교시표', '교시', '시작', '종료'],
  교사: ['이름', '이메일', '구분', '담당과목'],
  교실: ['이름'],
  과목: ['이름'],
  그룹: ['그룹코드', '유형', '학년', '이름', '홈교실', '소속반'],
  기본시간표: ['학기코드', '적용시작일', '요일', '교시', '그룹코드', '과목', '교사', '교실'],
  방과후: ['학기코드', '시작일', '종료일', '강좌명', '대상학년', '요일', '시간', '교사', '교실'],
}

export const MAX_FILE_BYTES = 5 * 1024 * 1024

export type Violation = {
  row: number | null
  cell: string | null
  code: string
  message: string
  sheet: string
}

/** number = 엑셀에서 보이는 행 번호 */
export type PreviewRow = { number: number; cells: string[] }
export type PreviewSheet = { name: string; headers: readonly string[]; rows: PreviewRow[] }

type RawSheet = { sheet: string; data: readonly (readonly unknown[])[] }

const TIME_COLUMNS = new Set(['시작', '종료'])

export function cellText(value: unknown, header: string): string {
  if (value === null || value === undefined) return ''
  if (value instanceof Date) {
    const iso = value.toISOString()
    return TIME_COLUMNS.has(header) ? iso.slice(11, 16) : iso.slice(0, 10)
  }
  // 엑셀 시간 값은 하루를 1로 보는 소수다
  if (typeof value === 'number' && TIME_COLUMNS.has(header) && value >= 0 && value < 1) {
    const minutes = Math.round(value * 24 * 60)
    return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`
  }
  return String(value).trim()
}

const pad = (n: number) => String(n).padStart(2, '0')

/** 양식에 있는 시트만, 값이 있는 행만 남긴다. 순서는 양식 순서. */
export function toPreview(raw: readonly RawSheet[]): PreviewSheet[] {
  return Object.entries(SHEETS).flatMap(([name, headers]) => {
    const data = raw.find((s) => s.sheet === name)?.data ?? []
    const rows = data
      .map((row, i) => ({ number: i + 1, cells: headers.map((h, col) => cellText(row[col], h)) }))
      .slice(1)
      .filter((row) => row.cells.some(Boolean))
    return rows.length ? [{ name, headers, rows }] : []
  })
}

/** 'D34' → '교시' */
export function columnLabel(v: Pick<Violation, 'sheet' | 'cell'>): string {
  const letters = v.cell?.match(/^[A-Z]+/)?.[0]
  if (!letters) return '—'
  const index = columnIndex(letters)
  return SHEETS[v.sheet]?.[index] ?? `${letters}열`
}

export function columnIndex(letters: string): number {
  return [...letters].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1
}

/**
 * 교시 시트에는 학기 열이 없다. 서버는 기본시간표 → 학기 시트 → DB 순서로 학기가 하나뿐이면
 * 알아서 정하고, 아니면 term_code를 받아야 한다. 그때 고를 수 있는 학기코드를 돌려준다.
 */
export function termChoices(sheets: readonly PreviewSheet[], registered: readonly string[]) {
  const codes = (name: string) =>
    unique(sheets.find((s) => s.name === name)?.rows.map((r) => r.cells[0] ?? '') ?? [])
  if (!sheets.some((s) => s.name === '교시')) return []
  if (codes('기본시간표').length === 1 || codes('학기').length === 1) return []
  const all = unique([...codes('학기'), ...registered])
  return all.length > 1 ? all : []
}

const unique = (values: readonly string[]) => [...new Set(values.filter(Boolean))]

export function startDates(sheets: readonly PreviewSheet[]): string[] {
  return unique(
    sheets.find((s) => s.name === '기본시간표')?.rows.map((r) => r.cells[1] ?? '') ?? [],
  ).sort()
}

export function violationsCsv(violations: readonly Violation[]): string {
  const quote = (v: unknown) => `"${String(v ?? '').replaceAll('"', '""')}"`
  const lines = violations.map((v) =>
    [v.sheet, v.row, columnLabel(v), v.message].map(quote).join(','),
  )
  // 엑셀이 한글을 제대로 읽도록 BOM을 붙인다
  return '\uFEFF' + ['시트,행,열,내용', ...lines].join('\r\n')
}
