# 학생·교사 웹(8080)과 관리자 웹(8081)을 한 nginx 이미지로 만든다. 빌드 컨텍스트는 레포 루트
#   docker build -f deploy/Dockerfile -t timecode-frontend .
FROM node:24-slim AS build
RUN npm install -g pnpm@12
WORKDIR /app
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/web/package.json apps/web/
COPY apps/admin/package.json apps/admin/
COPY packages/api/package.json packages/api/
COPY packages/ui/package.json packages/ui/
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

FROM nginx:1.31-alpine
ENV TZ=Asia/Seoul
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY deploy/app-common.conf /etc/nginx/app-common.conf
COPY --from=build /app/apps/web/dist /srv/web
COPY --from=build /app/apps/admin/dist /srv/admin
# 개발용 목 서비스워커는 배포하지 않는다
RUN rm -f /srv/web/mockServiceWorker.js /srv/admin/mockServiceWorker.js
EXPOSE 8080 8081
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=5 \
    CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz && wget -q -O /dev/null http://127.0.0.1:8081/healthz
