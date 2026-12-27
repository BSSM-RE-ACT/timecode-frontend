import { nextSchoolDay, today } from '../../schedule/dates'

/** 주소의 ?date=. 없거나 잘못됐으면 오늘, 주말이면 다음 월요일 */
export function dateParam(params: URLSearchParams) {
  const value = params.get('date') ?? ''
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`))
  return nextSchoolDay(valid ? value : today())
}
