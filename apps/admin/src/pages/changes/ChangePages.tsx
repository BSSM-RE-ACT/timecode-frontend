import { useSearchParams } from 'react-router'
import { TABS } from '../../layout/nav'
import { Page } from '../../layout/Page'
import { UndoButtons } from '../../schedule/UndoButtons'
import { AfterschoolChange } from './AfterschoolChange'
import { dateParam } from './dateParam'
import { DaySettings } from './DaySettings'

export function AfterschoolChangePage() {
  const [params] = useSearchParams()
  return (
    <Page
      title="시간표 변경"
      description="방과후 강좌는 두 교시를 한 번에 바꿔요."
      tabs={TABS.changes}
      actions={<UndoButtons />}
    >
      <AfterschoolChange
        initialDate={dateParam(params)}
        initialCourse={Number(params.get('group')) || null}
      />
    </Page>
  )
}

export function DaySettingsPage() {
  const [params] = useSearchParams()
  return (
    <Page
      title="시간표 변경"
      description="하루 전체에 걸리는 휴일과 단축·시험 교시표를 등록해요."
      tabs={TABS.changes}
      actions={<UndoButtons />}
    >
      <DaySettings initialDate={dateParam(params)} />
    </Page>
  )
}
