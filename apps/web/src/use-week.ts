import { useEffect } from 'react'
import { useSearchParams } from 'react-router'
import { currentWeekStart, parseWeek } from './weekly-date'

export function useWeeklySearch() {
  const [params] = useSearchParams()
  const week = params.get('week')
  return week === null ? '' : `?${new URLSearchParams({ week })}`
}

export function useWeek() {
  const [params, setParams] = useSearchParams()
  const currentWeek = currentWeekStart()
  const requestedWeek = params.get('week')
  const week = parseWeek(requestedWeek) ?? currentWeek

  useEffect(() => {
    if (requestedWeek === null || requestedWeek === week) return

    const next = new URLSearchParams(params)
    next.set('week', week)
    setParams(next, { replace: true, preventScrollReset: true })
  }, [params, requestedWeek, setParams, week])

  function setWeek(nextWeek: string) {
    const next = new URLSearchParams(params)
    next.set('week', nextWeek)
    setParams(next, { preventScrollReset: true })
  }

  return { currentWeek, week, setWeek }
}
