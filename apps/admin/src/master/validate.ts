import { AFTERSCHOOL_BLOCKS, BLOCK_NUMBERS } from '@timecode/api'

/** 기준 데이터 입력 검증. 최종 검증은 서버가 하고, 여기서는 저장 전에 바로 알려 준다. */

/** 정규 1~7교시 + 방과후1(8·9교시) + 방과후2(10·11교시) */
export const MAX_PERIOD = 11
export const SCHOOL_DOMAIN = '@bssm.hs.kr'

export type PeriodTime = { number: number; start_time: string; end_time: string }

/** 비운 교시는 그날 없는 교시로 본다 (단축·시험). 문제가 없으면 null. */
export function checkPeriods(rows: readonly PeriodTime[]): string | null {
  const filled = rows.filter((r) => r.start_time || r.end_time)
  if (filled.length === 0) return '교시를 하나 이상 입력해 주세요.'
  let previous: PeriodTime | null = null
  for (const row of [...filled].sort((a, b) => a.number - b.number)) {
    if (!row.start_time || !row.end_time)
      return `${row.number}교시의 시작과 끝을 모두 입력해 주세요.`
    if (row.start_time >= row.end_time) return `${row.number}교시의 끝이 시작보다 늦어야 해요.`
    if (previous && row.start_time < previous.end_time)
      return `${row.number}교시가 ${previous.number}교시와 겹쳐요.`
    previous = row
  }
  for (const n of BLOCK_NUMBERS) {
    const [a, b] = AFTERSCHOOL_BLOCKS[n]
    const count = filled.filter((r) => r.number === a || r.number === b).length
    if (count === 1) return `방과후${n}은 ${a}·${b}교시를 모두 입력해 주세요.`
  }
  return null
}

export function checkTermDates(
  start: string,
  end: string,
  others: readonly { code: string; start_date: string; end_date: string }[],
): string | null {
  if (start >= end) return '종료일은 시작일보다 늦어야 해요.'
  const overlap = others.find((t) => start <= t.end_date && t.start_date <= end)
  return overlap ? `${overlap.code} 학기와 기간이 겹쳐요.` : null
}

export function checkSchoolEmail(email: string): string | null {
  const local = email.slice(0, -SCHOOL_DOMAIN.length)
  return email.endsWith(SCHOOL_DOMAIN) && /^[^\s@]+$/.test(local)
    ? null
    : `${SCHOOL_DOMAIN} 학교 계정을 입력해 주세요.`
}

/** 그 날짜가 속한 학기 */
export function termOn<T extends { start_date: string; end_date: string }>(
  terms: readonly T[],
  date: string,
): T | undefined {
  return terms.find((t) => t.start_date <= date && date <= t.end_date)
}

/** 오늘 날짜 (서울) */
export function todaySeoul(now = new Date()): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(now)
}

/** 지금 학기. 방학이면 마지막 학기. */
export function currentTerm<T extends { start_date: string; end_date: string }>(
  terms: readonly T[],
): T | undefined {
  return termOn(terms, todaySeoul()) ?? terms.at(-1)
}

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))

/** 교시 사이가 30분 이상 비면 식사 시간 줄을 넣는다. 정규 교시 사이는 점심, 방과후 사이는 석식 */
export function withBreaks(periods: readonly PeriodTime[]): (PeriodTime & { name?: string })[] {
  return [...periods]
    .sort((a, b) => a.number - b.number)
    .flatMap((period, index, sorted) => {
      const next = sorted[index + 1]
      if (next?.number !== period.number + 1) return [period]
      if (minutes(next.start_time) - minutes(period.end_time) < 30) return [period]
      const name = next.number <= 7 ? '점심' : period.number >= 8 ? '석식' : null
      if (!name) return [period]
      const gap = { number: period.number, start_time: period.end_time, end_time: next.start_time }
      return [period, { ...gap, name }]
    })
}
