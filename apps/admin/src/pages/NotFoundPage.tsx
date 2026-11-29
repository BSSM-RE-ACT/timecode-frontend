import { Link } from 'react-router'
import { Page } from '../layout/Page'

export function NotFoundPage() {
  return (
    <Page title="페이지를 찾을 수 없어요">
      <Link to="/" className="text-sm text-brand-500 hover:underline">
        3단 보기로 가기
      </Link>
    </Page>
  )
}
