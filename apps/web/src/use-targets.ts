import { useQuery } from '@tanstack/react-query'
import {
  classOption,
  fetchTargets,
  retryWeeklyRequest,
  type PickerTarget,
  type TimetableTarget,
} from './timetable-targets'
import { useClassGroups } from './use-timetable'

/** 고를 수 있는 학급·선생님·교실 */
export function useTargets(target: TimetableTarget) {
  const isGroup = target === 'groups'
  const classes = useClassGroups(isGroup)
  const others = useQuery({
    retry: retryWeeklyRequest,
    queryKey: ['timetable-targets', target],
    queryFn: ({ signal }) => fetchTargets(target as PickerTarget, signal),
    enabled: !isGroup,
  })
  return isGroup ? { ...classes, data: classes.data?.map(classOption) } : others
}
