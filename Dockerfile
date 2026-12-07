# Single-Container Unified Deployment for Novara Transport
# Serves Customer PWA (/), Admin/Fleet/Terminal (/admin, /fleet, /terminal),
# Independently Installable Driver PWA (/driver-app/), API (/api/*), and Socket.IO (/socket.io/*)

FROM node:24-slim

WORKDIR /app

COPY package.json package-lock.json ./
COPY backend/package.json ./backend/
COPY apps/customer-pwa/package.json ./apps/customer-pwa/
COPY apps/driver-pwa/package.json ./apps/driver-pwa/

RUN npm ci

COPY backend ./backend
COPY apps/customer-pwa ./apps/customer-pwa
COPY apps/driver-pwa ./apps/driver-pwa

RUN npm run build

ENV NODE_ENV=production
ENV PORT=4000
EXPOSE 4000

CMD ["npm", "start"]
