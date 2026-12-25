import { useState } from 'react'
import { useNavigate } from 'react-router'
import type { SheetField, SheetFit } from '@timecode/api'
import { AlertBanner, Button, cn } from '@timecode/ui'
import { errorText } from '../http'
import { Page } from '../layout/Page'
import { TABS } from '../layout/nav'
import { Table, inputClass } from '../master/ui'
import { today } from '../schedule/dates'
import { FilePicker } from '../upload/FilePicker'
import { MAX_FILE_BYTES } from '../upload/workbook'
import { useExportSheet, useFitSheet } from './api'
import { applyFixes, fixKey } from './draft'

const FIELDS: Record<SheetField, string> = {
  group: '학급',
  subject: '과목',
  teacher: '교사',
  room: '교실',
}
const PREVIEW = 100

export function SheetPage() {
  const fit = useFitSheet()
  const [fileError, setFileError] = useState<string | null>(null)

  function choose(file: File) {
    setFileError(null)
    fit.reset()
    if (!file.name.toLowerCase().endsWith('.xlsx'))
      return setFileError('엑셀 파일(.xlsx)만 올릴 수 있어요.')
    if (file.size > MAX_FILE_BYTES) return setFileError('5MB 이하 파일만 올릴 수 있어요.')
    fit.mutate(file)
  }

  const error = fileError ?? (fit.error ? errorText(fit.error) : null)
  return (
    <Page
      title="AI 도우미"
      description="다른 모양의 시간표 엑셀을 업로드 양식으로 바꿔요. 저장은 업로드 화면에서 검증한 뒤에 해요."
      tabs={TABS.assistant}
    >
      {fit.data ? (
        <FitReview fit={fit.data} name={fit.variables?.name ?? ''} onReset={fit.reset} />
      ) : (
        <FilePicker
          busy={fit.isPending}
          busyText="시간표를 읽는 중…"
          hint=".xlsx · 5MB 이하 · 학급별·교사별·목록 모양 모두 돼요"
          onChoose={choose}
        />
      )}
      {error && (
        <AlertBanner tone="error" label="오류">
          {error}
        </AlertBanner>
      )}
    </Page>
  )
}

type ReviewProps = { fit: SheetFit; name: string; onReset: () => void }

function FitReview({ fit, name, onReset }: ReviewProps) {
  const navigate = useNavigate()
  const [fixes, setFixes] = useState<Record<string, string>>({})
  const [term, setTerm] = useState('')
  const [from, setFrom] = useState(today())
  const build = useExportSheet()
  const rows = applyFixes(fit.rows, fixes)
  const left = fit.unknown.filter((u) => !fixes[fixKey(u)]?.trim()).length

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="truncate text-sm font-medium">{name}</p>
          <p className="text-xs text-fg-muted">수업 {rows.length.toLocaleString()}개를 찾았어요</p>
        </div>
        <Button variant="ghost" size="sm" onClick={onReset}>
          다른 파일
        </Button>
      </div>

      {rows.length === 0 && (
        <AlertBanner tone="changed" label="확인">
          시간표를 찾지 못했어요. 요일·교시·학급이 적힌 시트인지 확인해 주세요.
        </AlertBanner>
      )}
      {fit.notes.length > 0 && (
        <AlertBanner tone="changed" label="확인">
          <details>
            <summary className="cursor-pointer">읽지 못한 칸 {fit.notes.length}개</summary>
            <ul className="mt-2 max-h-52 overflow-y-auto text-[13px] text-fg-secondary">
              {fit.notes.map((n, i) => (
                <li key={i}>{n}</li>
              ))}
            </ul>
          </details>
        </AlertBanner>
      )}

      {fit.unknown.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-lg leading-[1.4] font-bold">등록되지 않은 이름</h2>
          <p className="text-sm text-fg-secondary">
            맞는 이름을 고르거나 적어 주세요. 비워 두면 원본 그대로 넘어가요.
          </p>
          <Table
            label="등록되지 않은 이름"
            rows={fit.unknown}
            rowKey={fixKey}
            empty=""
            columns={[
              { label: '항목', render: (u) => FIELDS[u.field] },
              { label: '엑셀에 적힌 이름', render: (u) => `${u.text} (${u.count}칸)` },
              {
                label: '바꿀 이름',
                className: 'w-full',
                render: (u) => (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <input
                      aria-label={`${u.text} 바꿀 이름`}
                      className={cn(inputClass, 'h-9 w-44')}
                      value={fixes[fixKey(u)] ?? ''}
                      onChange={(e) => setFixes((f) => ({ ...f, [fixKey(u)]: e.target.value }))}
                    />
                    {u.suggestions.map((s) => (
                      <Button
                        key={s}
                        size="sm"
                        variant="secondary"
                        onClick={() => setFixes((f) => ({ ...f, [fixKey(u)]: s }))}
                      >
                        {s}
                      </Button>
                    ))}
                  </div>
                ),
              },
            ]}
          />
        </section>
      )}

      <section className="flex flex-col gap-2">
        <h2 className="text-lg leading-[1.4] font-bold">미리보기</h2>
        <div className="max-h-[420px] overflow-y-auto">
          <Table
            label="양식 미리보기"
            rows={rows.slice(0, PREVIEW).map((row, index) => ({ ...row, index }))}
            rowKey={(r) => r.index}
            empty="찾은 수업이 없어요."
            columns={[
              { label: '학급', render: (r) => r.group },
              { label: '요일', render: (r) => r.day },
              { label: '교시', render: (r) => r.period },
              { label: '과목', render: (r) => r.subject },
              { label: '교사', render: (r) => r.teacher || '—' },
              { label: '교실', render: (r) => r.room || '홈교실' },
              {
                label: '원본 칸',
                className: 'font-mono text-[13px] text-fg-muted',
                render: (r) => r.source,
              },
            ]}
          />
        </div>
        {rows.length > PREVIEW && (
          <p className="text-xs text-fg-muted">
            앞 {PREVIEW}개만 보여요. 업로드 화면에서 전체를 볼 수 있어요.
          </p>
        )}
      </section>

      {rows.length > 0 && (
        <form
          className="flex flex-wrap items-end justify-end gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            build.mutate(
              { term_code: term.trim(), effective_from: from, rows },
              { onSuccess: (file) => void navigate('/upload', { state: { file } }) },
            )
          }}
        >
          {left > 0 && (
            <p className="mr-auto text-sm text-fg-secondary">아직 안 정한 이름 {left}개</p>
          )}
          <label className="flex flex-col gap-1.5 text-[13px] text-fg-muted">
            학기코드
            <input
              required
              className={cn(inputClass, 'w-32')}
              placeholder="2027-1"
              value={term}
              onChange={(e) => setTerm(e.target.value)}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-[13px] text-fg-muted">
            적용 시작일
            <input
              required
              type="date"
              className={inputClass}
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </label>
          <Button type="submit" disabled={build.isPending}>
            {build.isPending ? '만드는 중…' : '양식으로 만들어 검증하기'}
          </Button>
        </form>
      )}
      {build.error && (
        <AlertBanner tone="error" label="오류">
          {errorText(build.error)}
        </AlertBanner>
      )}
    </>
  )
}
