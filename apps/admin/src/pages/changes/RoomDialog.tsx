import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { BaseSlotRead, BoardRead, CellRef } from '@timecode/api'
import { NoRooms } from '../../master/NoRooms'
import {
  revertBatch,
  roomsError,
  saveRooms,
  slotOn,
  toRoom,
  weeklyFrom,
  withLater,
} from '../../schedule/baseRooms'
import { shortDate, today, weekday } from '../../schedule/dates'
import { request } from '../../schedule/http'
import { namesOf } from '../../schedule/names'
import { useScheduleMutation } from '../../schedule/queries'
import { showSnackbar } from '../../schedule/snackbarStore'
import { findCell } from '../../timetable/board'
import { busyAt, lessonRun, roomChanges, weeklyRooms, withMates } from './cellChange'
import { ChangeDialog, MemoInput, More, TogetherCheck } from './ChangeDialog'
import { CheckLine } from './CheckLine'
import { Field, FieldGroup, IdSelect, Segmented } from './fields'
import { periodRange } from './text'
import { useSaveChanges } from './useSaveChanges'

type Props = { board: BoardRead; cell: CellRef; onClose: () => void }

/** 과목·교사는 그대로 두고 교실만 바꾼다. 이 날만 바꾸거나 매주 바꾼다 */
export function RoomDialog({ board, cell: ref, onClose }: Props) {
  const cell = findCell(board, ref)!
  const names = namesOf(board)
  const run = lessonRun(board, ref)
  const [together, setTogether] = useState(true)
  const [weekly, setWeekly] = useState(false)
  const [roomId, setRoom] = useState<number | null>(null)
  const [memo, setMemo] = useState('')
  const sources = together ? run : [ref]
  const cells = withMates(board, sources)
  const mates = [...new Set(cells.map((c) => c.group_id))].filter((g) => g !== ref.group_id)

  // 이미 바뀐 칸은 매주 있는 수업과 달라서, 무엇을 바꾸는지 헷갈리지 않게 이 날만 고를 수 있다
  const usual = sources.every((s) => findCell(board, s)?.status === 'normal')
  const from = weeklyFrom(ref.date, today())
  const slotQuery = useQuery({
    queryKey: ['admin', 'base-slots', 'group', ref.group_id, weekday(ref.date)],
    queryFn: () =>
      request<BaseSlotRead[]>(
        'GET',
        `/api/base-slots?group_id=${ref.group_id}&weekday=${weekday(ref.date)}`,
      ),
    enabled: weekly,
  })
  const slots = sources.flatMap((s) => slotOn(slotQuery.data ?? [], { ...s, date: from }) ?? [])
  // 다음 시간표에서 다른 수업으로 바뀌었으면 엉뚱한 수업의 교실을 바꾸지 않는다
  const same =
    slots.length === sources.length && slots.every((s) => s.subject_id === cell.subject_id)
  // 0 은 홈교실, null 은 아직 안 고른 것
  const moved =
    roomId === null
      ? []
      : toRoom(
          slots.flatMap((s) => withLater(slotQuery.data ?? [], s, from)),
          roomId || null,
        )
  const [weeklyError, setWeeklyError] = useState<string | null>(null)

  const once = useSaveChanges(
    weekly || !roomId ? [] : roomChanges(board, cells, roomId),
    memo,
    '교실을 바꿨어요',
    onClose,
  )
  const revert = useScheduleMutation(revertBatch, () => showSnackbar('교실을 되돌렸어요'))
  const every = useScheduleMutation(
    async () => {
      setWeeklyError(null)
      try {
        return await saveRooms({ effective_from: from, slots: moved })
      } catch (e) {
        setWeeklyError(roomsError(e))
        throw e
      }
    },
    (saved) => {
      showSnackbar('매주 교실을 바꿨어요', {
        label: '되돌리기',
        run: () => revert.mutate(saved.batch_id),
      })
      onClose()
    },
  )

  const users = weekly
    ? weeklyRooms(board, cells)
    : new Map(busyAt(board, cells).map((c) => [c.room_id, c.group_id]))
  const options = board.rooms.map((r) => {
    const user = users.get(r.id)
    return {
      value: r.id,
      label: user ? `${r.name} · ${names.group(user)} 수업 중` : r.name,
      disabled: !!user,
    }
  })
  const weeklyStatus = slotQuery.isError
    ? '매주 있는 수업을 불러오지 못했어요.'
    : slotQuery.isPending
      ? '매주 있는 수업을 찾는 중…'
      : !same
        ? `${shortDate(from)}부터는 이 시간 수업이 달라요. 이 날만 바꿔 주세요.`
        : roomId === null
          ? '바꿀 교실을 고르세요.'
          : moved.length === 0
            ? '지금과 같은 교실이에요.'
            : `${shortDate(from)}부터 매주 바뀌어요. 지난 시간표와 이미 교체해 둔 날은 그대로예요.`

  return (
    <ChangeDialog
      title="어느 교실로 바꿀까요?"
      lesson={`${names.group(ref.group_id)} ${shortDate(ref.date)} ${periodRange(sources)} ${names.subject(cell.subject_id)} · 지금 ${names.room(cell.room_id) || '교실 없음'}`}
      onClose={onClose}
      onSubmit={() => (weekly ? every.mutate(undefined) : once.run())}
      disabled={weekly ? !same || slotQuery.isFetching || !moved.length : once.disabled}
      pending={once.pending || every.isPending}
      error={weekly ? weeklyError : once.error}
      status={
        weekly ? (
          <p aria-live="polite" className="text-sm text-fg-secondary">
            {weeklyStatus}
          </p>
        ) : (
          once.ready && <CheckLine {...once.validation} />
        )
      }
    >
      {board.rooms.length === 0 ? (
        <NoRooms />
      ) : (
        <>
          <FieldGroup label="언제">
            <Segmented
              options={[
                { value: 'once', label: '이 날만' },
                { value: 'weekly', label: '매주' },
              ]}
              value={weekly ? 'weekly' : 'once'}
              onChange={(v) => {
                setWeekly(v === 'weekly' && usual)
                if (!roomId) setRoom(null)
                setWeeklyError(null)
              }}
            />
            {!usual && (
              <p className="text-xs text-fg-muted">
                이 날만 바뀐 수업이에요. 매주 바꾸려면 안 바뀐 주에서 골라 주세요.
              </p>
            )}
          </FieldGroup>
          <Field label="교실">
            <IdSelect
              placeholder="교실 선택"
              value={roomId}
              onChange={(id) => {
                setRoom(id)
                setWeeklyError(null)
              }}
              options={weekly ? [{ value: 0, label: '학급 홈교실' }, ...options] : options}
            />
          </Field>
          {mates.length > 0 && (
            <p className="text-[13px] text-fg-secondary">
              함께 듣는 {mates.map(names.group).join(', ')}도 같이 바뀌어요.
            </p>
          )}
          <TogetherCheck count={run.length} checked={together} onChange={setTogether} />
          {!weekly && (
            <More>
              <MemoInput value={memo} onChange={setMemo} />
            </More>
          )}
        </>
      )}
    </ChangeDialog>
  )
}
