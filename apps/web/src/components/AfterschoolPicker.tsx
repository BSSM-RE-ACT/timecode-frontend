import { useId, useRef, useState } from 'react'
import type { CourseRead } from '@timecode/api'
import { Button, cn } from '@timecode/ui'
import { sessionLabel, toggleCourse, type SavedCourses } from '../afterschool'

type Props = {
  courses: CourseRead[] | undefined
  saved: SavedCourses | null
  grade: number
  onSave: (saved: SavedCourses | null) => void
}

/** 표 아래 버튼과 강좌 고르기 창 */
export function AfterschoolPicker({ courses = [], saved, grade, onSave }: Props) {
  const titleId = useId()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [ids, setIds] = useState<number[]>([])
  const [notice, setNotice] = useState('')

  const termId = courses[0]?.term_id
  const savedIds = saved && saved.termId === termId ? saved.ids : []
  const options = courses.filter(
    (course) =>
      course.term_id === termId &&
      (course.grade === null || course.grade === grade || savedIds.includes(course.id)),
  )
  if (termId === undefined || options.length === 0) return null

  function open() {
    setIds(savedIds)
    setNotice('')
    dialogRef.current?.showModal()
  }

  function choose(course: CourseRead) {
    const next = toggleCourse(ids, course, courses)
    setIds(next.ids)
    setNotice(
      next.dropped.length
        ? `같은 시간에 열리는 ${next.dropped.join(', ')} 대신 ${course.name}을(를) 골랐어요.`
        : '',
    )
  }

  return (
    <>
      <div className="mt-3 flex justify-end">
        <Button variant="secondary" className="min-h-11 md:min-h-10" onClick={open}>
          {savedIds.length ? '방과후 강좌 바꾸기' : '방과후 강좌 고르기'}
        </Button>
      </div>

      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close()
        }}
        className="fixed inset-x-0 top-auto bottom-0 m-0 max-h-[85dvh] w-full max-w-none overflow-hidden rounded-t-xl bg-surface p-0 text-fg backdrop:bg-fg/35 md:inset-0 md:m-auto md:max-w-[420px] md:rounded-xl md:border md:border-line"
      >
        <div className="flex max-h-[85dvh] flex-col px-5 pt-5 pb-6 md:px-6">
          <h2 id={titleId} className="text-[17px] font-bold tracking-[-0.01em]">
            방과후 강좌
          </h2>
          <p className="mt-1 text-xs text-fg-muted">
            듣는 강좌를 골라 주세요. 이 기기에만 저장돼요.
          </p>
          <ul className="mt-3 min-h-0 overflow-y-auto overscroll-contain border-t border-line">
            {options.map((course) => {
              const selected = ids.includes(course.id)
              const detail = [
                ...new Set(
                  course.sessions.flatMap(({ teachers, room }) => [
                    teachers.map(({ name }) => name).join(', '),
                    room?.name ?? '',
                  ]),
                ),
              ].filter(Boolean)
              return (
                <li key={course.id} className="border-b border-line">
                  <label className="flex min-h-14 cursor-pointer items-center gap-3 py-2.5">
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={() => choose(course)}
                      className="size-[18px] shrink-0 accent-brand-500"
                    />
                    <span className="min-w-0 flex-1">
                      <span
                        className={cn(
                          'block text-sm font-medium wrap-anywhere',
                          selected && 'text-brand-600',
                        )}
                      >
                        {course.name}
                      </span>
                      <span className="mt-0.5 block text-xs text-fg-muted">
                        {[sessionLabel(course), ...detail].join(' · ')}
                      </span>
                    </span>
                  </label>
                </li>
              )
            })}
          </ul>
          <p role="status" className="min-h-9 pt-2 text-xs text-fg-secondary">
            {notice}
          </p>
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              className="min-h-11 flex-1 md:min-h-10 md:flex-none"
              onClick={() => dialogRef.current?.close()}
            >
              취소
            </Button>
            <Button
              className="min-h-11 flex-1 md:min-h-10 md:flex-none"
              onClick={() => {
                onSave(ids.length ? { termId, ids } : null)
                dialogRef.current?.close()
              }}
            >
              저장
            </Button>
          </div>
        </div>
      </dialog>
    </>
  )
}
