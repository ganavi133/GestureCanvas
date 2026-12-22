FROM node:22-bookworm-slim AS web
WORKDIR /web
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.12-slim
WORKDIR /srv/backend
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/app ./app
COPY backend/migrations ./migrations
COPY backend/alembic.ini ./
COPY --from=web /web/dist /srv/web
ENV GESTURECANVAS_WEB_ROOT=/srv/web PYTHONDONTWRITEBYTECODE=1
USER 10001
CMD ["sh", "-ec", "export APP_ORIGIN=${APP_ORIGIN:-${RENDER_EXTERNAL_URL:?Set APP_ORIGIN}}; alembic upgrade head; exec uvicorn app.main:create_app --factory --host 0.0.0.0 --port ${PORT:-8000} --no-access-log"]
