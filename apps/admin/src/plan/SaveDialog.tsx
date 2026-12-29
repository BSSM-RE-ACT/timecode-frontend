import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import type { Term } from '../master/api'
import { FormDialog, inputClass } from '../master/ui'
import { addDays, mondayOf, today } from '../schedule/dates'
import { showSnackbar } from '../schedule/snackbarStore'
import { errorText } from '../timetable/api'
import { PERIODS, toPlanSlots, type Plan } from './model'
import { problemCount } from './sheet'
import { fetchBaseSlots, useSavePlan, type PlanData } from './usePlanData'

type Props = { plan: Plan; term: Term; data: PlanData; unplaced: number; onClose: () => void }

/** 시작일을 정하고 기본 시간표로 저장한다. 무엇이 바뀌는지 먼저 보여 준다. */
export function SaveDialog({ plan, term, data, unplaced, onClose }: Props) {
  // 이미 시작한 학기면 다음 주부터. 지난 날은 바꾸지 못한다
  const earliest = term.start_date > today() ? term.start_date : today()
  const [from, setFrom] = useState(() =>
    term.start_date > today() ? term.start_date : addDays(mondayOf(today()), 7),
  )
  const navigate = useNavigate()
  // 확인한 내용 그대로 저장하도록 열 때마다 새로 읽고, 열려 있는 동안에는 바꾸지 않는다
  const slots = useQuery({
    queryKey: ['admin', 'base-slots', term.id],
    queryFn: () => fetchBaseSlots(term.id),
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
  })
  const save = useSavePlan(() => {
    showSnackbar('기본 시간표로 저장했어요. 이력에서 한 번에 되돌릴 수 있어요.', {
      label: '이력 보기',
      run: () => navigate('/history'),
    })
    onClose()
  })

  const groupIds = [...new Set(plan.lessons.flatMap((l) => l.groupIds))].sort((a, b) => a - b)
  const lessons = toPlanSlots(plan)
  const replaces = slots.data?.filter(
    (s) =>
      s.period_number <= PERIODS &&
      (s.effective_to === null || s.effective_to >= from) &&
      s.group_ids.some((g) => groupIds.includes(g)),
  )
  const others = data.groups.filter((g) => !groupIds.includes(g.id))
  const error = save.error ?? slots.error
  const problems = problemCount(plan, data)

  return (
    <FormDialog
      title="기본 시간표로 저장"
      submitLabel="저장"
      pending={save.isPending || slots.isFetching}
      error={error ? errorText(error) : undefined}
      onClose={onClose}
      onSubmit={() =>
        replaces &&
        save.mutate({
          term_id: term.id,
          effective_from: from,
          group_ids: groupIds,
          lessons,
          replaces: replaces.map(({ id, version }) => ({ id, version })),
        })
      }
    >
      <label className="flex flex-col gap-1.5 text-[13px] text-fg-secondary">
        시작일 ({term.code} 학기)
        <input
          type="date"
          required
          className={inputClass}
          min={earliest}
          max={term.end_date}
          value={from}
          onChange={(e) => setFrom(e.target.value)}
        />
      </label>
      <ul className="flex list-disc flex-col gap-1.5 pl-4 text-sm leading-[1.5] text-fg-secondary">
        <li>
          {groupIds.length}개 학급의 정규 수업 {lessons.length}칸을 저장해요.
        </li>
        {!!replaces?.length && (
          <li>지금 있는 기본 시간표 {replaces.length}칸은 시작일부터 쓰지 않아요.</li>
        )}
        {others.length > 0 && (
          <li>수업을 넣지 않은 {others.map((g) => g.code).join(', ')}은 그대로 둬요.</li>
        )}
        <li>방과후 강좌는 바뀌지 않아요.</li>
      </ul>
      {unplaced > 0 && (
        <p className="text-sm leading-[1.5] text-changed-fg">
          아직 넣지 못한 수업 {unplaced}개는 빠진 채로 저장돼요.
        </p>
      )}
      {problems > 0 && (
        <p className="text-sm leading-[1.5] text-changed-fg">
          표에서 확인이 필요한 칸 {problems}개는 빠진 채로 저장돼요.
        </p>
      )}
    </FormDialog>
  )
}
