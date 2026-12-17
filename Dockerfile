FROM node:24-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=80
ENV DATABASE_PATH=/app/data/budgetmate.db

COPY package*.json ./
RUN npm ci
COPY --from=builder /app/dist ./dist
COPY server ./server
COPY src ./src

RUN mkdir -p /app/data
EXPOSE 80
CMD ["npx", "tsx", "server/index.ts"]
