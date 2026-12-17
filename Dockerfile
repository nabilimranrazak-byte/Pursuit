FROM node:22-bookworm-slim AS web
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY tsconfig.json *.mjs ./
COPY app app
COPY lib lib
ENV NEXT_PUBLIC_PRIVATE=1 NEXT_TELEMETRY_DISABLED=1
RUN npm run build && node_modules/.bin/esbuild lib/worker.ts --bundle --platform=node --outfile=rules.cjs

FROM python:3.11-slim-bookworm
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PURSUIT_FRONTEND=out PURSUIT_HOME=/home/pursuit/private
COPY --from=web /usr/local/bin/node /usr/local/bin/node
COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt && useradd -m pursuit
COPY backend backend
COPY --from=web /app/out out
COPY --from=web /app/rules.cjs backend/rules.cjs
USER pursuit
CMD ["uvicorn","backend.main:app","--host","0.0.0.0","--port","8000"]
