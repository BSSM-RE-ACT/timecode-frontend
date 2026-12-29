import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { request } from '../http'

/** 교직원 한 화면 API `/admin/staff` (백엔드 app/schemas/staff.py) */
export type StaffKind = 'teacher' | 'staff'
export type StaffLevel = 'none' | 'admin' | 'super_admin'
export type Staff = {
  /** 수정·삭제할 때 쓰는 값 */
  key: string
  teacher_id: number | null
  /** 로그인 명단. 이메일이 없으면 null */
  roster_id: number | null
  teacher_version: number | null
  roster_version: number | null
  name: string
  email: string | null
  /** 명단에 없는 루트 관리자는 null */
  kind: StaffKind | null
  subjects: string[]
  level: StaffLevel
  /** 서버 설정으로 정한 루트 관리자. 권한을 바꿀 수 없다 */
  root: boolean
  logged_in: boolean
  last_login_at: string | null
}
export type StaffBody = {
  name: string
  email: string | null
  kind: StaffKind
  subjects: string[]
}

export const useStaff = () =>
  useQuery({
    queryKey: ['admin', 'staff'],
    queryFn: () => request<Staff[]>('GET', '/admin/staff'),
  })

/** 이름·과목은 시간표에도 보이고, 실패(409)하면 남이 고친 값이 필요하므로 전부 새로 받는다 */
function useStaffMutation<T>(mutationFn: (input: T) => Promise<unknown>) {
  const qc = useQueryClient()
  return useMutation({ mutationFn, onSettled: () => qc.invalidateQueries() })
}

const versions = ({ teacher_version, roster_version }: Staff) => ({
  teacher_version,
  roster_version,
})

export const useSaveStaff = () =>
  useStaffMutation(({ row, body }: { row: Staff | null; body: StaffBody }) =>
    row
      ? request('PUT', `/admin/staff/${row.key}`, { ...body, ...versions(row) })
      : request('POST', '/admin/staff', body),
  )

export const useDeleteStaff = () =>
  useStaffMutation((row: Staff) => {
    const query = new URLSearchParams()
    for (const [name, value] of Object.entries(versions(row)))
      if (value !== null) query.set(name, String(value))
    return request('DELETE', `/admin/staff/${row.key}?${query}`)
  })

export const useSetLevel = () =>
  useStaffMutation(({ rosterId, level }: { rosterId: number; level: StaffLevel }) =>
    request('PUT', `/admin/staff/${rosterId}/level`, { level }),
  )
