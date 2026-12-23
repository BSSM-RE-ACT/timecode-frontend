import { useSearchParams } from 'react-router'
import { parseWeek } from './week'

/** 보고 있는 주(월요일). 주소의 ?week= 에 남겨 탭을 옮기거나 새로고침해도 유지된다. */
export function useWeek() {
  const [params, setParams] = useSearchParams()
  const week = parseWeek(params.get('week'))
  const setWeek = (next: string) =>
    setParams((prev) => {
      prev.set('week', next)
      return prev
    })
  return [week, setWeek] as const
}
