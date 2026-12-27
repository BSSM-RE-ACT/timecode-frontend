import { useQuery } from '@tanstack/react-query'
import type { OpsMaintenance } from '@timecode/api'

/** 점검 모드 안내 (Figma 05 점검 모드). 상태를 받지 못하면 아무것도 보여 주지 않는다 */
export function MaintenanceBanner() {
  const { data } = useQuery({
    queryKey: ['maintenance'],
    queryFn: async ({ signal }): Promise<OpsMaintenance> => {
      const response = await fetch('/api/maintenance', { signal })
      if (!response.ok) throw new Error('GET /api/maintenance ' + response.status)
      return response.json()
    },
    refetchInterval: 5 * 60_000,
  })
  if (!data?.enabled) return null
  return (
    <div role="status" className="border-l-2 border-brand-500 bg-subtle">
      <p className="mx-auto max-w-[1280px] px-5 py-2.5 text-xs leading-[1.4] wrap-anywhere md:px-6 lg:px-10">
        <strong className="font-bold">점검 중</strong> ·{' '}
        {data.message.trim() || '조회는 되고 수정은 잠시 막혀요.'}
      </p>
    </div>
  )
}
