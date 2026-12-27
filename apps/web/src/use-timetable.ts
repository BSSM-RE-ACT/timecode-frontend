import { useQuery } from '@tanstack/react-query'
import { sessionFetch } from './auth'
import { readLessonDays } from './lesson-days'
import type { StudentClass } from './student-preferences'
import { readGridDays, readPeriods } from './timetable-grid'
import {
  fetchClassGroups,
  retryWeeklyRequest,
  WeeklyRequestError,
  type TimetableTarget,
} from './timetable-targets'

async function fetchJson(
  path: string,
  params: Record<string, string> | string[][],
  signal: AbortSignal,
  send = fetch as typeof sessionFetch,
) {
  const response = await send(`${path}?${new URLSearchParams(params)}`, { signal })
  if (!response.ok) throw new WeeklyRequestError(response.status)
  return response.json()
}

/** 'me'는 로그인한 교사 자신 */
export type TargetId = number | 'me'

const NO_COURSES: number[] = []

/** courseIds는 우리 반과 함께 볼 방과후 강좌. 아직 확인 중이면 null */
export function useWeekTimetable(
  target: TimetableTarget,
  targetId: TargetId | null,
  week: string,
  courseIds: number[] | null = NO_COURSES,
) {
  return useQuery({
    retry: retryWeeklyRequest,
    queryKey: ['weekly-timetable', target, targetId, week, courseIds],
    queryFn: async ({ signal }) => {
      const data = await (targetId === 'me'
        ? fetchJson('/api/timetable/me', { week }, signal, sessionFetch)
        : courseIds?.length
          ? fetchJson(
              '/api/timetable/custom',
              [...[targetId, ...courseIds].map((id) => ['groups', String(id)]), ['week', week]],
              signal,
            )
          : fetchJson(`/api/timetable/${target}/${targetId}`, { week }, signal))
      // 기기에 저장하는 값(lessonDays)에는 교사 이름이 없고, 화면에만 쓰는 값(gridDays)에는 있다
      return { lessonDays: readLessonDays(data, week), gridDays: readGridDays(data) }
    },
    enabled: targetId !== null && courseIds !== null,
  })
}

/** 그날의 교시 시각. 받지 못해도 시각만 빼고 시간표는 보여 준다 */
export function usePeriods(date: string, enabled = true) {
  const { data = [] } = useQuery({
    retry: retryWeeklyRequest,
    queryKey: ['periods', date],
    queryFn: async ({ signal }) => readPeriods(await fetchJson('/api/periods', { date }, signal)),
    enabled,
  })
  return data
}

export function useClassGroups(enabled = true) {
  return useQuery({
    retry: retryWeeklyRequest,
    queryKey: ['timetable-targets', 'groups'],
    queryFn: ({ signal }) => fetchClassGroups(signal),
    enabled,
  })
}

/** 고른 학년·반에 맞는 학급 */
export function useClassGroup(selectedClass: StudentClass | null) {
  const query = useClassGroups(selectedClass !== null)
  const group =
    selectedClass &&
    query.data?.find(
      ({ code, grade }) =>
        grade === selectedClass.grade &&
        code === `${selectedClass.grade}-${selectedClass.classNumber}`,
    )
  return { ...query, group }
}
