import { expect, test } from 'vitest'
import { answerProblem, pageFromPath, toBody } from './feedback'

test('답이 짧거나 성의 없으면 이유를 알려 준다', () => {
  expect(answerProblem('  ')).toBe('내용을 적어 주세요.')
  expect(answerProblem(' 안 돼요 ')).toBe('6자만 더 적어 주세요.')
  expect(answerProblem('ㅋ'.repeat(20))).toBe('조금 더 자세히 적어 주세요.')
  expect(answerProblem('수요일 4교시가 비어 있어요')).toBeNull()
})

test('보던 화면을 고르고, 모르는 주소는 그 밖으로 둔다', () => {
  expect(pageFromPath('/weekly/rooms')).toBe('rooms')
  expect(pageFromPath('/nowhere')).toBe('other')
  expect(pageFromPath(undefined)).toBe('other')
})

test('고른 종류에서 묻지 않은 답은 보내지 않는다', () => {
  const draft = {
    kind: null,
    page: 'today' as const,
    situation: '전에 쓴 상황',
    detail: ' 불편한 점 ',
    expected: '바라는 점',
  }
  expect(toBody(draft, 'idea')).toEqual({
    kind: 'idea',
    page: 'today',
    situation: '',
    detail: '불편한 점',
    expected: '바라는 점',
  })
  expect(toBody(draft, 'etc').expected).toBe('')
})
