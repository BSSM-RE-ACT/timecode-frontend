import { useState } from 'react'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { blockOf, periodName } from '@timecode/api'
import type { ImportBatchRead, IssueRead, LogRead } from '@timecode/api'
import { AlertBanner, Button, cn } from '@timecode/ui'
import { Page } from '../../layout/Page'
import { nextSchoolDay, shortDate, shortTime, today } from '../../schedule/dates'
import { ApiError, query, request } from '../../schedule/http'
import { namesOf } from '../../schedule/names'
import { useBoard, useScheduleMutation } from '../../schedule/queries'
import { showSnackbar } from '../../schedule/snackbarStore'
import { UndoButtons } from '../../schedule/UndoButtons'
import { useUndo } from '../../schedule/useUndo'
import { oncePerBlock } from '../../timetable/week'
import { ConfirmDialog } from './ConfirmDialog'
import { historyRows, type HistoryRow, type Tag } from './logRows'

const PAGE_SIZE = 50
const UPLOAD = 'import'
const NO_FILTER = { from: '', to: '', entity: '', source: '' }
type Filter = typeof NO_FILTER

export function HistoryPage() {
  const [filter, setFilter] = useState(NO_FILTER)
  const [filterOpen, setFilterOpen] = useState(false)
  const filtered = Object.values(filter).some(Boolean)
  return (
    <Page
      title="이력·경고"
      description="모든 쓰기는 기록돼요. 단건 또는 업로드 단위로 되돌릴 수 있어요."
      actions={
        <>
          <UndoButtons />
          <Button
            type="button"
            size="sm"
            variant={filtered ? 'soft' : 'secondary'}
            aria-expanded={filterOpen}
            onClick={() => setFilterOpen((v) => !v)}
          >
            필터
          </Button>
        </>
      }
    >
      {filterOpen && <FilterBar filter={filter} onChange={setFilter} />}
      <Warnings />
      <Records filter={filter} />
    </Page>
  )
}

const sectionTitle = 'text-[17px] leading-[1.4] font-bold tracking-[-0.01em] text-fg'

function FilterBar({ filter, onChange }: { filter: Filter; onChange: (f: Filter) => void }) {
  const field = (key: keyof Filter) => ({
    value: filter[key],
    onChange: (e: { target: { value: string } }) => onChange({ ...filter, [key]: e.target.value }),
    className: 'h-8 rounded-md border border-line-strong bg-surface px-2 text-[13px] text-fg',
  })
  return (
    <div className="flex flex-wrap items-center gap-2 text-[13px] text-fg-muted">
      <input type="date" aria-label="시작 날짜" max={filter.to} {...field('from')} />
      –
      <input type="date" aria-label="끝 날짜" min={filter.from} {...field('to')} />
      <select aria-label="대상" {...field('entity')}>
        <option value="">모든 대상</option>
        <option value="change">시간표 변경</option>
        <option value="base_slot">기본 시간표</option>
        <option value="slot_lock">칸 고정</option>
        <option value="holiday">휴일</option>
        <option value="day_schedule">교시표</option>
        <option value={UPLOAD}>엑셀 업로드</option>
      </select>
      <select aria-label="출처" {...field('source')}>
        <option value="">모든 출처</option>
        <option value="web">web</option>
        <option value="mcp">mcp</option>
      </select>
      <Button type="button" variant="ghost" size="sm" onClick={() => onChange(NO_FILTER)}>
        초기화
      </Button>
    </div>
  )
}

function Warnings() {
  // 사이드바 배지(AdminLayout)와 같은 키·기간이라 숫자가 항상 같다
  const warnings = useQuery({
    queryKey: ['admin', 'warnings'],
    queryFn: () => request<IssueRead[]>('GET', '/api/warnings'),
  })
  const shown = warnings.data && oncePerBlock(warnings.data)
  return (
    <section className="flex flex-col gap-2.5">
      <h2 className={sectionTitle}>
        경고 {shown?.length}
        <span className="ml-2 text-xs font-normal tracking-normal text-fg-muted">오늘부터 7일</span>
      </h2>
      {warnings.isPending && <p className="text-sm text-fg-muted">불러오는 중…</p>}
      {warnings.isError && <p className="text-sm text-fg-muted">경고를 불러오지 못했어요.</p>}
      {warnings.data?.length === 0 && (
        <p className="text-sm text-fg-muted">겹치는 수업이 없어요.</p>
      )}
      {shown?.map((w, i) => (
        <AlertBanner
          key={i}
          tone={w.severity === 'error' ? 'error' : 'changed'}
          label={w.severity === 'error' ? '충돌' : '경고'}
          action={
            <Link
              to={`/changes${query({ date: w.date, group: w.group_ids[0], kind: w.period_number && blockOf(w.period_number) ? 'afterschool' : undefined })}`}
            >
              보기
            </Link>
          }
        >
          {shortDate(w.date)} {w.period_number ? periodName(w.period_number) : '종일'} — {w.message}
        </AlertBanner>
      ))}
    </section>
  )
}

function Records({ filter }: { filter: Filter }) {
  const board = useBoard(nextSchoolDay(today()))
  const uploadsOnly = filter.entity === UPLOAD
  const logs = useInfiniteQuery({
    queryKey: ['admin', 'logs', filter],
    queryFn: ({ pageParam }) =>
      request<LogRead[]>(
        'GET',
        `/api/admin/logs${query({
          date_from: filter.from,
          date_to: filter.to,
          entity: filter.entity,
          source: filter.source,
          offset: pageParam,
          limit: PAGE_SIZE,
        })}`,
      ),
    initialPageParam: 0,
    getNextPageParam: (last, pages) =>
      last.length === PAGE_SIZE ? pages.length * PAGE_SIZE : undefined,
    enabled: !uploadsOnly,
  })
  const batches = useQuery({
    queryKey: ['admin', 'import-batches'],
    queryFn: () => request<ImportBatchRead[]>('GET', '/api/admin/import'),
  })

  const { undo } = useUndo()
  const revertLog = useScheduleMutation(
    (id: number) => request('POST', `/api/admin/logs/${id}/revert`),
    () => showSnackbar('되돌렸어요', { label: '취소', run: () => undo.mutate(undefined) }),
  )
  const revertBatch = useScheduleMutation(
    (id: number) => request('POST', `/api/admin/import/${id}/revert`),
    () => showSnackbar('업로드를 되돌렸어요'),
  )
  const [confirm, setConfirm] = useState<HistoryRow | null>(null)

  const loadedLogs = uploadsOnly ? [] : (logs.data?.pages.flat() ?? [])
  // 아직 안 불러온 기록이 더 있으면, 그보다 오래된 업로드는 순서가 어긋나니 나중에 보여 준다
  const oldest = logs.hasNextPage ? loadedLogs.at(-1)?.created_at : undefined
  const uploads = (batches.data ?? []).filter((b) => {
    const day = new Date(b.committed_at).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })
    return (
      (!filter.entity || uploadsOnly) &&
      (!filter.source || b.source === filter.source) &&
      (!filter.from || day >= filter.from) &&
      (!filter.to || day <= filter.to) &&
      (!oldest || Date.parse(b.committed_at) >= Date.parse(oldest))
    )
  })
  const rows = historyRows(loadedLogs, uploads, namesOf(board.data))
  const pending = board.isPending || batches.isPending || (!uploadsOnly && logs.isPending)
  const failed = logs.isError || batches.isError || board.isError
  // 이력 API가 백엔드에 아직 없으면(TCB-16) 장애가 아니라 준비 중이라고 알린다
  const notReady = [logs.error, batches.error].some(
    (e) => e instanceof ApiError && e.status === 404,
  )
  const busy = revertLog.isPending || revertBatch.isPending

  return (
    <section className="flex flex-col gap-2.5">
      <h2 className={sectionTitle}>변경 기록</h2>
      {failed && (
        <AlertBanner tone={notReady ? 'info' : 'error'} label={notReady ? '안내' : '오류'}>
          {notReady
            ? '변경 이력은 아직 준비 중인 기능이에요.'
            : '기록을 모두 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.'}
        </AlertBanner>
      )}
      {pending && !failed ? (
        <p className="text-sm text-fg-muted">불러오는 중…</p>
      ) : rows.length === 0 ? (
        !failed && <p className="text-sm text-fg-muted">조건에 맞는 기록이 없어요.</p>
      ) : (
        <div className="relative overflow-x-auto">
          <table className="w-full min-w-[800px] border-collapse text-left text-sm text-fg">
            <thead>
              <tr className="border-b border-line-strong text-[13px] text-fg-muted [&>th]:py-2 [&>th]:pr-2 [&>th]:font-medium">
                <th className="w-[130px]">시각</th>
                <th className="w-[90px]">작업자</th>
                <th className="w-[70px]">출처</th>
                <th className="w-[90px]">대상</th>
                <th>내용</th>
                <th className="w-[80px]">종류</th>
                <th className="w-[100px]">
                  <span className="sr-only">되돌리기</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.key} className="border-b border-line [&>td]:py-3 [&>td]:pr-2">
                  <td className="font-mono text-[13px] font-medium text-fg-secondary">
                    {shortTime(row.at)}
                  </td>
                  <td>{row.user}</td>
                  <td>{row.source}</td>
                  <td>{row.target}</td>
                  <td>{row.text}</td>
                  <td>
                    <TagLabel {...row.tag} />
                  </td>
                  <td className="text-[13px] font-medium text-fg-secondary">
                    {row.revert ? (
                      <button
                        type="button"
                        className="hover:text-fg disabled:opacity-50"
                        disabled={busy}
                        onClick={() =>
                          row.revert!.type === 'batch'
                            ? setConfirm(row)
                            : revertLog.mutate(row.revert!.id)
                        }
                      >
                        {row.revert.type === 'batch' ? '일괄 되돌리기' : '되돌리기'}
                      </button>
                    ) : (
                      <span className="text-fg-muted">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!uploadsOnly && logs.hasNextPage && (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="self-center"
          disabled={logs.isFetchingNextPage}
          onClick={() => logs.fetchNextPage()}
        >
          더 보기
        </Button>
      )}
      {confirm && (
        <ConfirmDialog
          title="업로드를 되돌릴까요?"
          confirmLabel="일괄 되돌리기"
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            revertBatch.mutate(confirm.revert!.id)
            setConfirm(null)
          }}
        >
          {confirm.text}을 올리기 전으로 돌려요. 실행 취소로 다시 되살릴 수 없어요.
        </ConfirmDialog>
      )}
    </section>
  )
}

function TagLabel({ label, tone }: Tag) {
  return (
    <span
      className={cn(
        'inline-block rounded border px-1.5 py-px text-xs leading-[1.4] whitespace-nowrap',
        tone === 'changed' && 'border-changed bg-changed-bg text-changed-fg',
        tone === 'cancel' && 'border-line-strong text-cancel-fg',
        tone === 'plain' && 'border-line-strong text-fg',
      )}
    >
      {label}
    </span>
  )
}
