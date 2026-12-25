import { useState } from 'react'
import { Link } from 'react-router'
import type { OpsHealth } from '@timecode/api'
import { cn } from '@timecode/ui'
import { useBackups, useErrors, useHealth, useTodayMetrics } from './api'
import { BackupStatusTag } from './BackupStatusTag'
import { formatDateTime, formatSize } from './format'
import { MaintenanceButton } from './MaintenanceButton'
import { OpsPage } from './OpsPage'
import { QueryView, RowButton, Section, Table, TIME_CELL } from './parts'
import { useToast } from './useToast'
import { RequestChart } from './RequestChart'

const SERVICES: [keyof OpsHealth, string][] = [
  ['api', 'API'],
  ['db', 'DB'],
  ['redis', 'Redis'],
  ['tunnel', '터널'],
]

export function StatusPage() {
  const [toast, showToast] = useToast()
  const [asTable, setAsTable] = useState(false)
  const health = useHealth()
  const metrics = useTodayMetrics()
  const backups = useBackups()
  const errors = useErrors(5)

  const count = (n?: number) => n?.toLocaleString() ?? (metrics.isError ? '확인 불가' : '—')

  return (
    <OpsPage actions={<MaintenanceButton onDone={showToast} />}>
      <dl className="grid grid-cols-2 border-t border-line sm:grid-cols-4 xl:grid-cols-7">
        {SERVICES.map(([id, label]) => {
          // 마지막 확인이 실패했으면 예전 값을 '정상'으로 보여 주지 않는다
          const status = health.isError ? undefined : health.data?.[id]
          return (
            <Stat
              key={id}
              label={label}
              tone={
                status === 'ok' ? 'text-success-fg' : status === 'error' ? 'text-cancel-fg' : ''
              }
            >
              {status === 'ok'
                ? '정상'
                : status === 'error'
                  ? '중단'
                  : status === 'unconfigured'
                    ? '미설정'
                    : health.isError
                      ? '확인 불가'
                      : '—'}
            </Stat>
          )
        })}
        <Stat label="오늘 요청" mono>
          {count(metrics.data?.requests)}
        </Stat>
        <Stat label="오늘 에러" mono tone={metrics.data?.errors ? 'text-cancel-fg' : ''}>
          {count(metrics.data?.errors)}
        </Stat>
        <Stat
          label="rate limit 차단"
          mono
          tone={metrics.data?.rate_limited ? 'text-changed-fg' : ''}
        >
          {count(metrics.data?.rate_limited)}
        </Stat>
      </dl>

      <Section
        title="시간대별 요청"
        aside={
          <div className="flex items-center gap-3 text-xs text-fg-muted">
            오늘
            <RowButton aria-pressed={asTable} onClick={() => setAsTable((v) => !v)}>
              {asTable ? '그래프로 보기' : '표로 보기'}
            </RowButton>
          </div>
        }
      >
        <QueryView query={metrics}>
          {({ hourly }) =>
            asTable ? (
              <Table
                rows={hourly}
                rowKey={(h) => h.hour}
                empty="오늘 요청이 아직 없어요."
                minWidth=""
                columns={[
                  {
                    head: '시간',
                    cell: (h) => `${String(h.hour).padStart(2, '0')}시`,
                    className: TIME_CELL,
                  },
                  { head: '요청 수', cell: (h) => h.requests.toLocaleString() },
                ]}
              />
            ) : (
              <RequestChart hourly={hourly} />
            )
          }
        </QueryView>
      </Section>

      <div className="grid gap-8 lg:grid-cols-2 lg:gap-12">
        <Section
          title="백업"
          aside={
            <Link to="/ops/backups" className="text-[13px] text-fg-secondary hover:underline">
              전체 보기
            </Link>
          }
        >
          <QueryView query={backups}>
            {(data) => (
              <Table
                rows={data.slice(0, 5)}
                rowKey={(b) => b.id}
                empty="백업 기록이 없어요."
                minWidth="min-w-[420px]"
                columns={[
                  {
                    head: '시각',
                    cell: (b) => formatDateTime(b.created_at),
                    className: TIME_CELL,
                  },
                  { head: '크기', cell: (b) => formatSize(b.size) },
                  { head: '결과', cell: (b) => <BackupStatusTag status={b.status} /> },
                  {
                    head: '복구 테스트',
                    cell: (b) => <BackupStatusTag status={b.restore_test?.status} />,
                  },
                ]}
              />
            )}
          </QueryView>
        </Section>
        <Section title="최근 에러">
          <QueryView query={errors}>
            {(data) => (
              <Table
                rows={data}
                rowKey={(e) => e.id}
                empty="최근 에러가 없어요."
                minWidth="min-w-[420px]"
                columns={[
                  {
                    head: '시각',
                    cell: (e) => formatDateTime(e.created_at),
                    className: TIME_CELL,
                  },
                  { head: '경로', cell: (e) => e.path, className: 'break-all' },
                  { head: '내용', cell: (e) => e.message, className: 'break-words' },
                ]}
              />
            )}
          </QueryView>
        </Section>
      </div>
      {toast}
    </OpsPage>
  )
}

function Stat({
  label,
  tone,
  mono,
  children,
}: {
  label: string
  tone?: string
  mono?: boolean
  children: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-1 border-b border-line py-4 pr-3">
      <dt className="text-[13px] leading-[1.4] text-fg-muted">{label}</dt>
      <dd
        className={cn('text-xl leading-[1.4] font-medium', mono && 'font-mono', tone || 'text-fg')}
      >
        {children}
      </dd>
    </div>
  )
}
