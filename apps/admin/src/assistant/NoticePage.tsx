import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { Button, cn } from '@timecode/ui'
import { Page } from '../layout/Page'
import { TABS } from '../layout/nav'
import { QueryGate } from '../master/ui'
import { Field, inputClass } from '../pages/changes/fields'
import { nextSchoolDay, today } from '../schedule/dates'
import { showSnackbar } from '../schedule/snackbarStore'
import { useNotice } from './api'

export function NoticePage() {
  const [params, setParams] = useSearchParams()
  const date = params.get('date') || nextSchoolDay(today())
  const notice = useNotice(date)

  return (
    <Page
      title="AI 도우미"
      description="등록된 변경으로 안내문을 써요. 교사 이름은 가리고 사유는 넣지 않아요."
      tabs={TABS.assistant}
    >
      <div className="flex max-w-[720px] flex-col gap-5">
        <div className="w-48">
          <Field label="날짜">
            <input
              type="date"
              className={inputClass}
              value={date}
              onChange={(e) => setParams({ date: e.target.value }, { replace: true })}
            />
          </Field>
        </div>
        <QueryGate queries={[notice]}>
          <NoticeText key={`${date}:${notice.data?.text}`} text={notice.data?.text ?? ''} />
        </QueryGate>
      </div>
    </Page>
  )
}

/** 복사하기 전에 고칠 수 있다. 고친 내용은 저장하지 않는다. */
function NoticeText({ text }: { text: string }) {
  const [value, setValue] = useState(text)

  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      showSnackbar('안내문을 복사했어요')
    } catch {
      showSnackbar('복사하지 못했어요. 직접 선택해서 복사해 주세요.')
    }
  }

  return (
    <>
      <Field label="안내문">
        <textarea
          rows={Math.min(20, value.split('\n').length + 2)}
          className={cn(inputClass, 'h-auto resize-y py-2.5 leading-[1.7]')}
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
      </Field>
      <div className="flex justify-end">
        <Button disabled={!value.trim()} onClick={() => void copy()}>
          복사
        </Button>
      </div>
    </>
  )
}
