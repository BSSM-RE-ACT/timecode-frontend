import { Link } from 'react-router'

/** 고를 교실이 하나도 없을 때 */
export function NoRooms() {
  return (
    <p className="text-sm text-fg-secondary">
      등록된 교실이 없어요.{' '}
      <Link to="/master/rooms" className="font-medium text-brand-600 underline">
        교실을 먼저 추가해 주세요.
      </Link>
    </p>
  )
}
