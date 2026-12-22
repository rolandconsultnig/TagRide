FROM node:24-bookworm-slim AS build

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .

ARG VITE_SERVER_URL=http://localhost:3035
ARG VITE_ENVIRONMENT=development
ARG VITE_RIDE_TIMEOUT=90000
ARG VITE_CURRENCY=NGN
ARG VITE_LOCALE=en-NG
ARG VITE_PHONE_VERIFICATION_ENABLED=false
ENV VITE_SERVER_URL=$VITE_SERVER_URL \
    VITE_ENVIRONMENT=$VITE_ENVIRONMENT \
    VITE_RIDE_TIMEOUT=$VITE_RIDE_TIMEOUT \
    VITE_CURRENCY=$VITE_CURRENCY \
    VITE_LOCALE=$VITE_LOCALE \
    VITE_PHONE_VERIFICATION_ENABLED=$VITE_PHONE_VERIFICATION_ENABLED

RUN node -e "if (process.env.VITE_ENVIRONMENT === 'production' && !process.env.VITE_SERVER_URL.startsWith('https://')) { console.error('Production web builds require an HTTPS VITE_SERVER_URL'); process.exit(1); }" \
    && npm run build

FROM nginx:1.27-alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1
