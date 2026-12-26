/** 모바일의 좁은 칸에 쓰는 줄임말 (Figma 03 주간 화면). 없는 과목은 전체 이름을 그대로 쓴다 */
const SHORT: Record<string, string> = {
  인공지능: 'AI',
  사물인터넷: 'IoT',
  운영체제: '운체',
  알고리즘: '알고',
  진로와독서: '진로',
  자율자치활동: '자율',
  동아리활동: '동아리',
}

export function shortSubject(name: string) {
  const short = SHORT[name.replace(/[\s·ㆍ]/g, '')]
  return short ?? name
}
