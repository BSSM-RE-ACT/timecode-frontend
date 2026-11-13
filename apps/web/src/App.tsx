import { useQuery } from '@tanstack/react-query'
import { Route, Routes } from 'react-router'
import { TimetableCell } from '@timecode/ui'
import { api } from './api'

function Home() {
  const health = useQuery({
    queryKey: ['health'],
    queryFn: async () => (await api.GET('/api/health')).data,
  })

  return (
    <main className="mx-auto max-w-3xl p-4">
      <h1 className="text-2xl font-bold">타임코드</h1>
      <p className="mt-1 text-sm text-gray-500">API 상태: {health.data?.status ?? '확인 중…'}</p>
      <div className="mt-6 grid grid-cols-2 gap-2">
        <TimetableCell subject="프로그래밍" teacher="홍*동" room="1-1교실" />
        <TimetableCell
          subject="국어"
          teacher="김*수"
          room="1-1교실"
          changed
          original={{ subject: '영어' }}
        />
      </div>
    </main>
  )
}

export function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
    </Routes>
  )
}
