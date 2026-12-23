import { useState } from 'react'
import { usePushLogs, useSubscriptions } from './api'
import { formatDateTime, todayKst } from './format'
import { OpsPage } from './OpsPage'
import { FIELD, QueryView, Section, Table, TIME_CELL } from './parts'

export function NotificationsPage() {
  const [from, setFrom] = useState(() => todayKst(7))
  const logs = usePushLogs(from)
  const subscriptions = useSubscriptions()

  return (
    <OpsPage>
      <Section
        title="발송 기록"
        aside={
          <input
            type="date"
            aria-label="시작일"
            className={FIELD}
            value={from}
            max={todayKst()}
            onChange={(e) => setFrom(e.target.value)}
          />
        }
      >
        <QueryView query={logs}>
          {(data) => (
            <Table
              rows={data}
              rowKey={(l) => l.id}
              empty="이 기간에 보낸 알림이 없어요."
              columns={[
                { head: '시각', cell: (l) => formatDateTime(l.created_at), className: TIME_CELL },
                {
                  head: '대상',
                  cell: (l) => l.group_name ?? (l.target === 'user' ? '교직원' : '전체 기기'),
                },
                {
                  head: '변경',
                  cell: (l) => (l.change_id === null ? '—' : `#${l.change_id}`),
                  className: TIME_CELL,
                },
                { head: '성공', cell: (l) => l.sent.toLocaleString() },
                {
                  head: '실패',
                  cell: (l) => (
                    <span className={l.failed ? 'font-medium text-cancel-fg' : undefined}>
                      {l.failed.toLocaleString()}
                    </span>
                  ),
                },
              ]}
            />
          )}
        </QueryView>
      </Section>

      <Section
        title="구독 기기"
        aside={
          subscriptions.data && (
            <span className="text-[13px] text-fg-secondary">
              전체 {subscriptions.data.total.toLocaleString()}대
            </span>
          )
        }
      >
        <QueryView query={subscriptions}>
          {({ groups }) =>
            groups.length === 0 ? (
              <p className="border-y border-line py-6 text-sm text-fg-muted">
                알림을 켠 기기가 없어요.
              </p>
            ) : (
              <dl className="grid grid-cols-2 gap-x-8 border-t border-line sm:grid-cols-4">
                {groups.map((g) => (
                  <div
                    key={g.group_id}
                    className="flex items-center justify-between border-b border-line py-2.5 text-sm"
                  >
                    <dt className="text-fg-secondary">{g.group_name}</dt>
                    <dd className="font-mono text-fg">{g.devices.toLocaleString()}</dd>
                  </div>
                ))}
              </dl>
            )
          }
        </QueryView>
      </Section>
    </OpsPage>
  )
}
