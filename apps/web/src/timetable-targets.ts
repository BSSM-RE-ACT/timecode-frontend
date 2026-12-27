type NamedTarget = { id: number; name: string }
type Teacher = NamedTarget & { subjects: string[] }
type Room = NamedTarget & { is_special: boolean }
type Group = NamedTarget & { code: string; type: string; grade: number | null }

export type TargetOption = NamedTarget & { groups: string[]; subtitle?: string; short?: string }

export const targetLabels = {
  groups: {
    name: '학급',
    search: '학급 검색',
    empty: '등록된 학급이 없어요.',
    countUnit: '반',
  },
  teachers: {
    name: '선생님',
    search: '이름·과목 검색',
    empty: '등록된 선생님이 없어요.',
    instruction: '선생님을 선택하면 해당 주의 시간표를 조회해요.',
    countUnit: '명',
  },
  rooms: {
    name: '교실',
    search: '교실 이름 검색',
    empty: '등록된 교실이 없어요.',
    instruction: '교실을 선택하면 해당 주의 시간표를 조회해요.',
    countUnit: '개',
  },
}

export type TimetableTarget = keyof typeof targetLabels
export type PickerTarget = Exclude<TimetableTarget, 'groups'>

function isNamedTarget(value: unknown): value is NamedTarget {
  return (
    typeof value === 'object' &&
    value !== null &&
    'id' in value &&
    typeof value.id === 'number' &&
    Number.isSafeInteger(value.id) &&
    value.id > 0 &&
    'name' in value &&
    typeof value.name === 'string'
  )
}

function isTeacher(value: unknown): value is Teacher {
  return (
    isNamedTarget(value) &&
    'subjects' in value &&
    Array.isArray(value.subjects) &&
    value.subjects.every((subject: unknown) => typeof subject === 'string')
  )
}

function isRoom(value: unknown): value is Room {
  return isNamedTarget(value) && 'is_special' in value && typeof value.is_special === 'boolean'
}

function isGroup(value: unknown): value is Group {
  return (
    isNamedTarget(value) &&
    'code' in value &&
    typeof value.code === 'string' &&
    'type' in value &&
    typeof value.type === 'string' &&
    'grade' in value &&
    (typeof value.grade === 'number' || value.grade === null)
  )
}

export class WeeklyRequestError extends Error {
  constructor(readonly status: number) {
    super('HTTP ' + status)
  }
}

export function retryWeeklyRequest(failures: number, error: Error) {
  if (error instanceof WeeklyRequestError && error.status < 500) return false
  return failures < 1
}

async function fetchTargetList(target: TimetableTarget, signal: AbortSignal): Promise<unknown[]> {
  const label = targetLabels[target].name
  const response = await fetch(`/api/${target}`, { signal })
  if (!response.ok) {
    throw new WeeklyRequestError(response.status)
  }

  const items: unknown = await response.json()
  if (!Array.isArray(items)) {
    throw new Error(`${label} 목록의 응답 형식이 올바르지 않아요.`)
  }

  return items
}

export async function fetchClassGroups(signal: AbortSignal): Promise<Group[]> {
  const groups = await fetchTargetList('groups', signal)
  if (!groups.every(isGroup)) {
    throw new Error('학급 목록의 응답 형식이 올바르지 않아요.')
  }
  return groups.filter(({ type }) => type === 'class')
}

export const classOption = ({ id, name, grade }: Group): TargetOption => ({
  id,
  name,
  groups: [grade ? `${grade}학년` : '기타'],
  short: name.replace(/^\d+학년 /, ''),
})

export async function fetchTargets(
  target: PickerTarget,
  signal: AbortSignal,
): Promise<TargetOption[]> {
  const items = await fetchTargetList(target, signal)
  if (target === 'teachers' && items.every(isTeacher)) {
    return items.map(({ id, name, subjects }) => {
      const uniqueSubjects = [...new Set(subjects)]
      return {
        id,
        name,
        groups: uniqueSubjects.length ? uniqueSubjects : ['과목 미등록'],
        subtitle: uniqueSubjects.join(', '),
      }
    })
  }
  if (target === 'rooms' && items.every(isRoom)) {
    return items.map(({ id, name, is_special }) => ({
      id,
      name,
      groups: [is_special ? '특별실' : '일반 교실'],
    }))
  }

  throw new Error(`${targetLabels[target].name} 목록의 응답 형식이 올바르지 않아요.`)
}
