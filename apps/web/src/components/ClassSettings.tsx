import { useEffect, useRef, useState } from 'react'
import { Button, cn } from '@timecode/ui'
import {
  CLASSES,
  GRADES,
  type ClassNumber,
  type Grade,
  type StudentPreferences,
} from '../student-preferences'
import changeSwitchIcon from '../assets/change-switch.svg'

type Props = {
  preferences: StudentPreferences
  onSave: (preferences: StudentPreferences) => void
  onDismiss: () => void
}

export function ClassSettings({ preferences, onSave, onDismiss }: Props) {
  const [grade, setGrade] = useState<Grade | null>(preferences.selectedClass?.grade ?? null)
  const [classNumber, setClassNumber] = useState<ClassNumber | null>(
    preferences.selectedClass?.classNumber ?? null,
  )
  const [showChanged, setShowChanged] = useState(preferences.showChanged)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const canSave = grade !== null && classNumber !== null

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  function handleDismiss() {
    dialogRef.current?.close()
    onDismiss()
  }

  function handleSave() {
    if (grade === null || classNumber === null) return
    dialogRef.current?.close()
    onSave({ selectedClass: { grade, classNumber }, showChanged })
  }

  function choiceClass(selected: boolean) {
    return cn(
      'min-h-11 cursor-pointer rounded-md border text-sm',
      selected
        ? 'border-brand-500 bg-brand-50 text-brand-600'
        : 'border-border-strong bg-bg-surface text-text-primary',
    )
  }

  const selectClass =
    'h-11 w-full cursor-pointer appearance-none rounded-lg border border-border-default bg-bg-surface pr-8 pl-3.5 text-sm text-text-primary'

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="class-settings-title"
      onCancel={(event) => {
        event.preventDefault()
        handleDismiss()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          const bounds = event.currentTarget.getBoundingClientRect()
          if (
            event.clientX < bounds.left ||
            event.clientX > bounds.right ||
            event.clientY < bounds.top ||
            event.clientY > bounds.bottom
          ) {
            handleDismiss()
          }
        }
      }}
      className="class-settings m-0 max-h-none w-full max-w-none overflow-y-auto bg-bg-canvas p-0 text-text-primary md:w-[420px] md:rounded-xl md:border md:border-border-default"
    >
      <form
        className="flex min-h-dvh flex-col md:min-h-0 md:gap-6 md:px-8 md:py-7"
        onSubmit={(event) => {
          event.preventDefault()
          handleSave()
        }}
      >
        <div className="flex h-[52px] shrink-0 items-center justify-between px-5 md:h-auto md:gap-2 md:px-0">
          <div className="min-w-0">
            <h1
              id="class-settings-title"
              className="text-[17px] font-bold tracking-[-0.01em] md:text-xl"
            >
              우리 반 설정
            </h1>
            <p className="mt-1 hidden text-sm leading-[1.5] text-text-secondary md:block">
              학년과 반만 고르면 돼요. 이 브라우저에만 저장돼요.
            </p>
          </div>

          <button
            type="submit"
            disabled={!canSave}
            className="min-h-11 cursor-pointer text-sm font-medium text-brand-500 disabled:opacity-50 md:hidden"
          >
            완료
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="닫기"
            className="hidden min-h-11 shrink-0 cursor-pointer items-center text-base text-text-muted md:flex"
          >
            ✕
          </button>
        </div>

        <div className="flex flex-1 flex-col gap-7 px-5 pt-2 pb-4 md:hidden">
          <fieldset className="flex flex-col gap-2.5">
            <legend className="mb-2.5 text-[13px] font-medium text-text-muted">학년</legend>
            <div className="grid grid-cols-3 gap-2">
              {GRADES.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={grade === value}
                  onClick={() => setGrade(value)}
                  className={choiceClass(grade === value)}
                >
                  {value}학년
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset className="flex flex-col gap-2.5">
            <legend className="mb-2.5 text-[13px] font-medium text-text-muted">반</legend>
            <div className="grid grid-cols-4 gap-2">
              {CLASSES.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={classNumber === value}
                  onClick={() => setClassNumber(value)}
                  className={choiceClass(classNumber === value)}
                >
                  {value}반
                </button>
              ))}
            </div>
          </fieldset>

          <div className="flex items-center justify-between gap-3 border-t border-border-default pt-4">
            <div>
              <p className="text-sm font-medium">바뀐 수업 표시</p>
              <p className="mt-0.5 text-xs text-text-muted">마지막으로 본 뒤 바뀐 칸에 점 표시</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={showChanged}
              aria-label="바뀐 수업 표시"
              onClick={() => setShowChanged((previous) => !previous)}
              className="flex min-h-11 cursor-pointer items-center"
            >
              {showChanged ? (
                <img src={changeSwitchIcon} width={40} height={24} alt="" />
              ) : (
                <span className="flex h-6 w-10 items-center rounded-full bg-border-strong p-0.5">
                  <span className="size-5 rounded-full bg-bg-surface" />
                </span>
              )}
            </button>
          </div>

          <div className="flex-1" />
          <Button variant="soft" type="submit" disabled={!canSave} className="min-h-12 w-full">
            {canSave ? `${grade}학년 ${classNumber}반 저장` : '저장'}
          </Button>
        </div>

        <div className="hidden grid-cols-2 gap-3 md:grid">
          <label className="flex flex-col gap-1.5 text-xs text-text-muted">
            학년
            <span className="relative">
              <select
                value={grade ?? ''}
                onChange={(event) => setGrade(Number(event.target.value) as Grade)}
                className={selectClass}
              >
                <option value="" disabled>
                  선택
                </option>
                {GRADES.map((value) => (
                  <option key={value} value={value}>
                    {value}학년
                  </option>
                ))}
              </select>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-3.5 right-3 text-text-muted"
              >
                ⌄
              </span>
            </span>
          </label>
          <label className="flex flex-col gap-1.5 text-xs text-text-muted">
            반
            <span className="relative">
              <select
                value={classNumber ?? ''}
                onChange={(event) => setClassNumber(Number(event.target.value) as ClassNumber)}
                className={selectClass}
              >
                <option value="" disabled>
                  선택
                </option>
                {CLASSES.map((value) => (
                  <option key={value} value={value}>
                    {value}반
                  </option>
                ))}
              </select>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-3.5 right-3 text-text-muted"
              >
                ⌄
              </span>
            </span>
          </label>
        </div>

        <div className="hidden justify-end gap-2 md:flex">
          <Button variant="secondary" type="button" onClick={handleDismiss} className="h-10">
            취소
          </Button>
          <Button type="submit" disabled={!canSave} className="h-10">
            저장
          </Button>
        </div>
      </form>
    </dialog>
  )
}
