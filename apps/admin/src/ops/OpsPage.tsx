import type { ReactNode } from 'react'
import { AlertBanner } from '@timecode/ui'
import { Page } from '../layout/Page'
import { TABS } from '../layout/nav'
import { useMaintenance } from './api'

/** 운영 탭 공통 틀. 점검 모드가 켜져 있으면 어느 탭에서든 알려 준다. */
export function OpsPage({ actions, children }: { actions?: ReactNode; children: ReactNode }) {
  const maintenance = useMaintenance()
  return (
    <Page title="운영" description="super_admin 전용" tabs={TABS.ops} actions={actions}>
      {maintenance.data?.enabled && (
        <AlertBanner tone="changed" label="점검 중">
          점검 모드가 켜져 있어 저장이 막혀 있어요.
          {maintenance.data.message && ` 안내 문구: ${maintenance.data.message}`}
        </AlertBanner>
      )}
      <div className="flex flex-col gap-8">{children}</div>
    </Page>
  )
}
