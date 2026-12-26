import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { BLOCK_NUMBERS, type CourseRead } from '@timecode/api'
import { Button, cn } from '@timecode/ui'
import { request } from '../http'
import { josa } from '../josa'
import { Page } from '../layout/Page'
import { TABS } from '../layout/nav'
import { useList, type Room, type Teacher, type Term } from './api'
import {
  addSession,
  checkCourse,
  courseSummary,
  toCourseBody,
  toCourseForm,
  WEEKDAYS,
  type CourseForm,
  type SessionForm,
} from './courseForm'
import { FormDialog, QueryGate, RowButton, Table, inputClass } from './ui'
import { useToast } from './useToast'
import { currentTerm } from './validate'

const PATH = '/afterschool/courses'

/** 저장·삭제가 409여도 다른 사람이 고친 값을 다시 받아 온다 */
function useCourseMutation<V>(run: (input: V) => Promise<unknown>) {
  const qc = useQueryClient()
  return useMutation({ mutationFn: run, onSettled: () => void qc.invalidateQueries() })
}

/** 방과후 강좌 목록·등록·수정·삭제 (TCF-34) */
export function AfterschoolPage() {
  const terms = useList('terms')
  const teachers = useList('teachers')
  const rooms = useList('rooms')
  const toast = useToast()
  const [termId, setTermId] = useState<number | null>(null)
  const term = terms.data?.find((t) => t.id === termId) ?? currentTerm(terms.data ?? [])
  const courses = useQuery({
    queryKey: ['admin', 'afterschool-courses', term?.id],
    queryFn: () => request<CourseRead[]>('GET', `${PATH}?term_id=${term!.id}`),
    enabled: !!term,
  })
  const remove = useCourseMutation((c: CourseRead) => {
    const query = new URLSearchParams({ term_id: String(c.term_id), revision: c.revision })
    return request('DELETE', `${PATH}/${c.id}?${query}`)
  })
  const [editing, setEditing] = useState<CourseRead | 'new' | null>(null)
  const [deleting, setDeleting] = useState<CourseRead | null>(null)
  const ready = !!term && !!teachers.data && !!rooms.data && !!courses.data

  return (
    <Page
      title="방과후 강좌"
      description="방과후1은 8·9교시, 방과후2는 10·11교시예요. 학생은 자기 화면에서 강좌를 골라 봐요."
      tabs={TABS.master}
      actions={
        <Button size="sm" disabled={!ready} onClick={() => setEditing('new')}>
          강좌 추가
        </Button>
      }
    >
      <QueryGate queries={term ? [terms, teachers, rooms, courses] : [terms, teachers, rooms]}>
        {!term ? (
          <p className="text-sm text-fg-muted">학기를 먼저 등록해 주세요.</p>
        ) : (
          <>
            <select
              aria-label="학기"
              className={cn(inputClass, 'self-start')}
              value={term.id}
              onChange={(e) => setTermId(Number(e.target.value))}
            >
              {terms.data?.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.code} 학기
                </option>
              ))}
            </select>
            <Table
              label="방과후 강좌"
              rows={(courses.data ?? []).map((c) => ({ ...c, ...courseSummary(c) }))}
              rowKey={(c) => c.id}
              empty={`${term.code} 학기에 등록된 강좌가 없어요. 엑셀 업로드의 방과후 시트로 한 번에 올릴 수도 있어요.`}
              columns={[
                {
                  label: '강좌',
                  className: 'font-medium',
                  render: (c) => c.name,
                },
                { label: '대상', render: (c) => (c.grade ? `${c.grade}학년` : '전체') },
                { label: '시간', render: (c) => c.times },
                { label: '교사', render: (c) => c.teachers || '—' },
                { label: '교실', render: (c) => c.rooms || '—' },
                {
                  label: '기간',
                  className: 'font-mono text-[13px] text-fg-secondary',
                  render: (c) => c.dates,
                },
                {
                  label: '관리',
                  className: 'w-px',
                  render: (c) => (
                    <span className="flex gap-1">
                      <RowButton aria-label={`${c.name} 편집`} onClick={() => setEditing(c)}>
                        편집
                      </RowButton>
                      <RowButton
                        aria-label={`${c.name} 삭제`}
                        onClick={() => {
                          remove.reset()
                          setDeleting(c)
                        }}
                      >
                        삭제
                      </RowButton>
                    </span>
                  ),
                },
              ]}
            />
          </>
        )}
      </QueryGate>
      {editing && term && (
        <CourseDialog
          course={editing === 'new' ? null : editing}
          term={term}
          teachers={teachers.data ?? []}
          rooms={rooms.data ?? []}
          onClose={() => setEditing(null)}
          onDone={toast.show}
        />
      )}
      {deleting && (
        <FormDialog
          title={`${josa(deleting.name, '을', '를')} 삭제할까요?`}
          submitLabel="삭제"
          pending={remove.isPending}
          error={remove.error}
          onClose={() => setDeleting(null)}
          onSubmit={() =>
            remove.mutate(deleting, {
              onSuccess: () => {
                setDeleting(null)
                toast.show('강좌를 삭제했어요.')
              },
            })
          }
        >
          <p className="text-sm leading-[1.6] text-fg-secondary">
            {term?.code} 학기의 지난 수업과 변경 기록까지 시간표에서 사라져요. 도중에 끝나는
            강좌라면 삭제하지 말고 종료일을 바꿔 주세요.
          </p>
        </FormDialog>
      )}
      {toast.node}
    </Page>
  )
}

type DialogProps = {
  course: CourseRead | null
  term: Term
  teachers: Teacher[]
  rooms: Room[]
  onClose: () => void
  onDone: (text: string) => void
}

function CourseDialog({ course, term, teachers, rooms, onClose, onDone }: DialogProps) {
  const [form, setForm] = useState<CourseForm>(() => toCourseForm(course, term))
  const [problem, setProblem] = useState<string | null>(null)
  const save = useCourseMutation((body: ReturnType<typeof toCourseBody>) =>
    course
      ? request('PUT', `${PATH}/${course.id}`, { ...body, revision: course.revision })
      : request('POST', PATH, body),
  )
  const { sessions } = form

  function submit() {
    const found = checkCourse(form, term)
    setProblem(found)
    if (found) return
    save.mutate(toCourseBody(form, term.id), {
      onSuccess: () => {
        onClose()
        onDone(course ? '강좌를 저장했어요.' : '강좌를 추가했어요.')
      },
    })
  }

  return (
    <FormDialog
      title={course ? '방과후 강좌 편집' : '방과후 강좌 추가'}
      submitLabel="저장"
      pending={save.isPending}
      error={problem ?? save.error}
      onSubmit={submit}
      onClose={onClose}
    >
      <div className="grid grid-cols-[1fr_6.5rem] gap-3">
        <Labeled label="강좌명">
          <input
            className={inputClass}
            value={form.name}
            placeholder="로봇 제작"
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
        </Labeled>
        <Labeled label="대상">
          <select
            className={inputClass}
            value={form.grade ?? ''}
            onChange={(e) => setForm({ ...form, grade: Number(e.target.value) || null })}
          >
            <option value="">전체</option>
            {[1, 2, 3].map((g) => (
              <option key={g} value={g}>
                {g}학년
              </option>
            ))}
          </select>
        </Labeled>
      </div>
      {sessions.map((s, i) => (
        <SessionFields
          key={s.key}
          number={i + 1}
          session={s}
          teachers={teachers}
          rooms={rooms}
          onChange={(next) =>
            setForm({ ...form, sessions: sessions.map((x) => (x.key === s.key ? next : x)) })
          }
          onRemove={
            sessions.length > 1
              ? () => setForm({ ...form, sessions: sessions.filter((x) => x.key !== s.key) })
              : undefined
          }
        />
      ))}
      <Button
        type="button"
        variant="secondary"
        size="sm"
        className="self-start"
        onClick={() => setForm({ ...form, sessions: addSession(sessions) })}
      >
        시간 추가
      </Button>
    </FormDialog>
  )
}

type SessionProps = {
  number: number
  session: SessionForm
  teachers: Teacher[]
  rooms: Room[]
  onChange: (session: SessionForm) => void
  onRemove?: () => void
}

function SessionFields({ number, session, teachers, rooms, onChange, onRemove }: SessionProps) {
  const patch = (p: Partial<SessionForm>) => onChange({ ...session, ...p })
  const chosen = session.teacherIds
  return (
    <fieldset className="flex flex-col gap-3 border-t border-line pt-4">
      <legend className="sr-only">시간 {number}</legend>
      <div className="grid grid-cols-2 gap-3">
        <Labeled label="요일">
          <select
            className={inputClass}
            value={session.weekday}
            onChange={(e) => patch({ weekday: Number(e.target.value) })}
          >
            {WEEKDAYS.map((name, i) => (
              <option key={name} value={i + 1}>
                {name}요일
              </option>
            ))}
          </select>
        </Labeled>
        <Labeled label="시간">
          <select
            className={inputClass}
            value={session.block}
            onChange={(e) =>
              patch({ block: BLOCK_NUMBERS.find((n) => n === Number(e.target.value))! })
            }
          >
            {BLOCK_NUMBERS.map((n) => (
              <option key={n} value={n}>
                방과후{n}
              </option>
            ))}
          </select>
        </Labeled>
        <Labeled label="교사">
          <select
            className={inputClass}
            value=""
            onChange={(e) => patch({ teacherIds: [...chosen, Number(e.target.value)] })}
          >
            <option value="">{chosen.length ? '교사 더하기' : '교사 선택'}</option>
            {teachers
              .filter((t) => !chosen.includes(t.id))
              .map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
          </select>
        </Labeled>
        <Labeled label="교실">
          <select
            className={inputClass}
            value={session.roomId ?? ''}
            onChange={(e) => patch({ roomId: Number(e.target.value) || null })}
          >
            <option value="">없음</option>
            {rooms.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </Labeled>
        {chosen.length > 0 && (
          <div className="col-span-2 flex flex-wrap gap-1.5">
            {chosen.map((id) => {
              const name = teachers.find((t) => t.id === id)?.name ?? '?'
              return (
                <button
                  key={id}
                  type="button"
                  aria-label={`${name} 빼기`}
                  onClick={() => patch({ teacherIds: chosen.filter((x) => x !== id) })}
                  className="h-8 rounded-md bg-subtle px-2.5 text-[13px] text-fg hover:bg-line"
                >
                  {name} <span className="text-fg-muted">×</span>
                </button>
              )
            })}
          </div>
        )}
        <Labeled label="시작일">
          <input
            type="date"
            className={inputClass}
            value={session.from}
            onChange={(e) => patch({ from: e.target.value })}
          />
        </Labeled>
        <Labeled label="종료일">
          <input
            type="date"
            className={inputClass}
            value={session.to}
            onChange={(e) => patch({ to: e.target.value })}
          />
        </Labeled>
      </div>
      {onRemove && (
        <span className="self-end">
          <RowButton aria-label={`시간 ${number} 빼기`} onClick={onRemove}>
            이 시간 빼기
          </RowButton>
        </span>
      )}
    </fieldset>
  )
}

function Labeled({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5 text-[13px] text-fg-secondary">
      {label}
      {children}
    </label>
  )
}
