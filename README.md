# 타임코드 프론트엔드 (timecode-frontend)

BSSM 시간표 서비스 **타임코드**의 웹 프론트. pnpm 워크스페이스 모노레포.
백엔드(API)는 별도 레포 `timecode-backend`.

| 경로           | 내용                                          | 개발 주소             | 운영 주소                 |
| -------------- | --------------------------------------------- | --------------------- | ------------------------- |
| `apps/web`     | 학생·교사용 웹                                | http://localhost:5173 | `timecode.bssm.dev`       |
| `apps/admin`   | 관리자 웹 (교무부)                            | http://localhost:5174 | `timecode-admin.bssm.dev` |
| `packages/ui`  | 공통 컴포넌트·디자인 토큰 (시간표 칸, 버튼 …) |                       |                           |
| `packages/api` | 타입 붙은 API 클라이언트 + 목(MSW) 핸들러     |                       |                           |
| `apps/app`     | Expo 앱 — **겨울방학에 추가**                 |                       |                           |

스택: React 19 · TypeScript · Vite · Tailwind CSS v4 · TanStack Query · React Router · MSW · openapi-fetch

## 빠른 시작

```bash
nvm use            # Node 24
pnpm install
pnpm dev:web       # 또는 pnpm dev:admin, 둘 다는 pnpm dev
```

기본은 **목(MSW) 모드**라 백엔드 없이 바로 화면 개발이 된다.
실제 백엔드에 붙이려면 `apps/web/.env.example`을 `.env`로 복사하고 `VITE_USE_MOCK=false`로 바꾼다.
(`/api` 요청은 Vite가 `VITE_API_PROXY`(기본 `http://localhost:8000`)로 프록시)
관리자 웹은 `apps/admin/.env`에 따로 만들고, 백엔드 `.env`의 `ADMIN_GOOGLE_REDIRECT_URI`가
`http://localhost:5174/api/admin/auth/google/callback`이어야 로그인된다.

## API 타입 생성 (OpenAPI 먼저)

백엔드 레포의 `openapi.json`에서 타입을 만든다. 두 레포를 같은 폴더에 클론해 두면:

```bash
pnpm gen:api                                   # ../timecode-backend/openapi.json 사용
OPENAPI_URL=http://localhost:8000/api/openapi.json pnpm gen:api   # 실행 중인 서버에서
```

```ts
const { data } = await api.GET('/api/health') // 경로·응답 타입 자동완성
```

백엔드에 아직 없는 API는 `packages/api/mocks/handlers.ts`에 목을 먼저 추가해서 화면을 만든다.

## 자주 쓰는 명령

| 하는 일     | 명령                                       |
| ----------- | ------------------------------------------ |
| 린트        | `pnpm lint`                                |
| 타입 검사   | `pnpm typecheck`                           |
| 테스트      | `pnpm test`                                |
| 포맷        | `pnpm format`                              |
| 빌드        | `pnpm build`                               |
| 패키지 추가 | `pnpm --filter @timecode/web add 패키지명` |

## 배포

main 머지 → GitHub Actions가 두 앱을 nginx 이미지 하나(`deploy/Dockerfile`, 웹 8080 · 관리자 8081)로 만든다.
서버에는 `deploy.sh web latest`로 직접 올리거나, 레포 변수 `AUTO_DEPLOY=true`로 자동 배포를 켠다.
`/api`는 nginx가 API 컨테이너로 넘긴다. 서버·터널 설정은 백엔드 레포의 `deploy/README.md`.

## 규칙

- 모바일 우선 UI. 공통으로 쓰는 컴포넌트는 `packages/ui`에
- 색·글꼴·둥글기는 `packages/ui/src/styles.css`의 토큰만 사용 (Figma 명세 나오면 교체)
- `main` 직접 푸시 금지, PR + 리뷰 1명. 브랜치·PR 제목에 Jira 키 (`feat/TCF-8-weekly-grid`)
