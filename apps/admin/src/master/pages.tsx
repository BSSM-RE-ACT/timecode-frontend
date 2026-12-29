import { josa } from '../josa'
import { useList, type Group } from './api'
import { ResourcePage } from './ResourcePage'
import { Badge } from './ui'
import { checkTermDates } from './validate'

const mono = 'font-mono text-[13px] text-fg-secondary'
const dash = '—'

const toId = (value: unknown) => (value ? Number(value) : null)

export function RoomsPage() {
  return (
    <ResourcePage
      resource="rooms"
      title="교실"
      noun="교실"
      description="학급 교실과 특별실"
      searchPlaceholder="교실 검색"
      searchText={(r) => r.name}
      nameOf={(r) => r.name}
      columns={[
        { label: '이름', render: (r) => r.name },
        { label: '구분', render: (r) => (r.is_special ? <Badge>특별실</Badge> : dash) },
      ]}
      fields={() => [
        { name: 'name', label: '이름', required: true, placeholder: '실습실1' },
        { name: 'is_special', label: '특별실 (실습실·음악실 등)', kind: 'checkbox' },
      ]}
      toForm={(r) => ({ name: r?.name ?? '', is_special: r?.is_special ?? false })}
      toBody={(v) => ({ name: v.name, is_special: v.is_special })}
      validate={(v, others) => duplicate(v.name, others, '교실')}
    />
  )
}

export function SubjectsPage() {
  return (
    <ResourcePage
      resource="subjects"
      title="과목"
      noun="과목"
      description="시간표에 쓰는 과목 이름"
      searchPlaceholder="과목 검색"
      searchText={(s) => s.name}
      nameOf={(s) => s.name}
      columns={[{ label: '이름', render: (s) => s.name }]}
      fields={() => [{ name: 'name', label: '이름', required: true }]}
      toForm={(s) => ({ name: s?.name ?? '' })}
      toBody={(v) => ({ name: v.name })}
      validate={(v, others) => duplicate(v.name, others, '과목')}
    />
  )
}

const duplicate = (name: unknown, others: { name: string }[], noun: string) =>
  others.some((o) => o.name === name) ? `같은 이름의 ${josa(noun, '이', '가')} 있어요.` : null

const GROUP_TYPE: Record<Group['type'], string> = {
  class: '학급',
  major: '전공 분반',
  elective: '이동수업',
}

export function GroupsPage() {
  const rooms = useList('rooms')
  const teachers = useList('teachers')
  const roomName = new Map(rooms.data?.map((r) => [r.id, r.name]))
  const teacherName = new Map(teachers.data?.map((t) => [t.id, t.name]))
  return (
    <ResourcePage
      resource="groups"
      title="학급"
      noun="학급"
      description="학년·반과 담임, 홈교실"
      related={[rooms, teachers]}
      searchPlaceholder="학급·담임 검색"
      searchText={(g) => `${g.code} ${g.name} ${teacherName.get(g.homeroom_teacher_id ?? 0) ?? ''}`}
      nameOf={(g) => g.name}
      columns={[
        { label: '코드', className: mono, render: (g) => g.code },
        {
          label: '이름',
          render: (g) => (
            <span className="flex items-center gap-2">
              {g.name}
              {/* 엑셀로 들어온 분반·이동수업만 표시 (화면에서는 학급만 추가) */}
              {g.type !== 'class' && <Badge>{GROUP_TYPE[g.type]}</Badge>}
            </span>
          ),
        },
        { label: '학년', className: mono, render: (g) => g.grade },
        { label: '담임', render: (g) => teacherName.get(g.homeroom_teacher_id ?? 0) ?? dash },
        { label: '홈교실', render: (g) => roomName.get(g.home_room_id ?? 0) ?? dash },
      ]}
      fields={(editing) => [
        {
          name: 'code',
          label: '학급 코드',
          required: true,
          placeholder: '1-1',
          hint: '엑셀 양식의 그룹코드와 같아야 해요.',
        },
        { name: 'name', label: '이름', required: true, placeholder: '1학년 1반' },
        {
          name: 'grade',
          label: '학년',
          kind: 'select',
          options: ['1', '2', '3'].map((value) => ({ value, label: `${value}학년` })),
        },
        // 분반·이동수업에는 담임이 없다
        ...(editing && editing.type !== 'class'
          ? []
          : [
              {
                name: 'homeroom_teacher_id',
                label: '담임',
                kind: 'select' as const,
                hint: '담임은 내 수업에서 이 반 시간표도 함께 봐요.',
                options: [
                  { value: '', label: '없음' },
                  ...(teachers.data ?? []).map((t) => ({ value: String(t.id), label: t.name })),
                ],
              },
            ]),
        {
          name: 'home_room_id',
          label: '홈교실',
          kind: 'select',
          hint: '시간표에 교실이 비어 있으면 홈교실로 보여요.',
          options: [
            { value: '', label: '없음' },
            ...(rooms.data ?? []).map((r) => ({ value: String(r.id), label: r.name })),
          ],
        },
      ]}
      toForm={(g) => ({
        code: g?.code ?? '',
        name: g?.name ?? '',
        grade: String(g?.grade ?? 1),
        home_room_id: String(g?.home_room_id ?? ''),
        homeroom_teacher_id: String(g?.homeroom_teacher_id ?? ''),
        type: g?.type ?? 'class',
      })}
      toBody={(v) => ({
        code: v.code,
        name: v.name,
        grade: Number(v.grade),
        home_room_id: toId(v.home_room_id),
        homeroom_teacher_id: toId(v.homeroom_teacher_id),
        type: v.type,
      })}
      validate={(v, others) =>
        others.some((g) => g.code === v.code)
          ? '같은 학급 코드가 있어요.'
          : v.homeroom_teacher_id &&
              others.some((g) => g.homeroom_teacher_id === Number(v.homeroom_teacher_id))
            ? '이미 다른 학급의 담임이에요.'
            : null
      }
    />
  )
}

export function TermsPage() {
  return (
    <ResourcePage
      resource="terms"
      title="학기"
      noun="학기"
      description="기본 시간표와 교시표가 속하는 기간"
      searchPlaceholder="학기 검색"
      searchText={(t) => t.code}
      nameOf={(t) => `${t.code} 학기`}
      columns={[
        { label: '학기코드', className: mono, render: (t) => t.code },
        { label: '시작일', className: mono, render: (t) => t.start_date },
        { label: '종료일', className: mono, render: (t) => t.end_date },
      ]}
      fields={() => [
        {
          name: 'code',
          label: '학기코드',
          required: true,
          placeholder: '2027-1',
          hint: '연도-학기 형식이에요. 엑셀 양식의 학기코드와 같아야 해요.',
        },
        { name: 'start_date', label: '시작일', kind: 'date', required: true },
        { name: 'end_date', label: '종료일', kind: 'date', required: true },
      ]}
      toForm={(t) => ({
        code: t?.code ?? '',
        start_date: t?.start_date ?? '',
        end_date: t?.end_date ?? '',
      })}
      toBody={(v) => ({ code: v.code, start_date: v.start_date, end_date: v.end_date })}
      validate={(v, others) => {
        if (!/^\d{4}-[12]$/.test(String(v.code))) return '학기코드는 2027-1처럼 입력해 주세요.'
        if (others.some((t) => t.code === v.code)) return '같은 학기코드가 있어요.'
        return checkTermDates(String(v.start_date), String(v.end_date), others)
      }}
    />
  )
}
