# ---- Stage 1: Build frontend ----
FROM node:20-alpine AS frontend-build
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci || npm install
# Copy all frontend build config + source
COPY tsconfig.json tsconfig.node.json vite.config.ts vite.config.js* ./
COPY index.html ./
COPY postcss.config.js tailwind.config.ts ./
COPY src/ ./src/
COPY public/ ./public/
# Build with same-origin API (no VITE_API_URL = relative paths)
RUN VITE_USE_HTTP=true npx vite build

# ---- Stage 2: Backend + serve frontend ----
FROM node:20-alpine AS server
WORKDIR /app
COPY server/package.json server/package-lock.json* ./server/
RUN cd server && (npm ci || npm install)
COPY server/tsconfig.json ./server/
COPY server/src/ ./server/src/
# Frontend dist → served by Express as static files
COPY --from=frontend-build /app/dist ./dist

EXPOSE 3001
WORKDIR /app/server
CMD ["npx", "tsx", "src/main.ts"]
