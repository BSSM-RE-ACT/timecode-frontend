import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { fetchCourses, loadCourses, pruneCourses, saveCourses } from './afterschool'
import { retryWeeklyRequest } from './timetable-targets'
import { useNow } from './use-now'

/** 이 기기에서 고른 방과후 강좌와 그 주에 열리는 강좌 */
export function useAfterschool(week: string) {
  const [saved, setSaved] = useState(loadCourses)
  const today = useNow().date
  const { data: courses, isPending } = useQuery({
    retry: retryWeeklyRequest,
    queryKey: ['afterschool-courses', 'week', week],
    queryFn: ({ signal }) => fetchCourses({ week }, signal),
  })
  const { data: termCourses } = useQuery({
    retry: retryWeeklyRequest,
    queryKey: ['afterschool-courses', 'term', saved?.termId],
    queryFn: ({ signal }) => fetchCourses({ term_id: String(saved?.termId) }, signal),
    enabled: saved !== null,
  })

  const kept = saved && termCourses ? pruneCourses(saved, termCourses, today) : saved
  if (kept !== saved) setSaved(kept)
  useEffect(() => saveCourses(saved), [saved])

  // 같은 이름의 강좌가 다음 학기에 다시 열려도 그 학기에 고른 것만 보여 준다
  const courseIds = useMemo(() => {
    if (!saved) return []
    if (!courses) return isPending ? null : []
    return courses
      .filter(({ id, term_id }) => term_id === saved.termId && saved.ids.includes(id))
      .map(({ id }) => id)
  }, [courses, isPending, saved])

  return { courses, saved, courseIds, onSave: setSaved }
}
