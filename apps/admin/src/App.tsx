import { useQuery } from '@tanstack/react-query'
import { Route, Routes } from 'react-router'
import { Button } from '@timecode/ui'
import { api } from './api'

function Dashboard() {
  const health = useQuery({
    queryKey: ['health'],
    queryFn: async () => (await api.GET('/api/health')).data,
  })

  return (
    <main className="mx-auto max-w-6xl p-6">
      <h1 className="text-2xl font-bold">타임코드 관리자</h1>
      <p className="mt-1 text-sm text-gray-500">API 상태: {health.data?.status ?? '확인 중…'}</p>
      <Button className="mt-6">엑셀 업로드</Button>
    </main>
  )
}

export function App() {
  return (
    <Routes>
      <Route path="/" element={<Dashboard />} />
    </Routes>
  )
}
