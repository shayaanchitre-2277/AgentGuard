# Stage 1: Build Vite + React + Tailwind frontend
FROM node:20-slim AS frontend-builder

WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# Stage 2: Lean Python 3.11 FastAPI runtime serving API + built SPA
FROM python:3.11-slim AS runtime

ARG INSTALL_ML=false

WORKDIR /app

COPY backend/pyproject.toml /app/backend/pyproject.toml
COPY backend/app /app/backend/app
RUN pip install --no-cache-dir --upgrade pip && \
    if [ "$INSTALL_ML" = "true" ]; then \
        pip install --no-cache-dir "/app/backend[ml]" --extra-index-url https://download.pytorch.org/whl/cpu; \
    else \
        pip install --no-cache-dir /app/backend; \
    fi

COPY ml/payload_library /app/ml/payload_library
COPY benchmark/results /app/benchmark/results
COPY replay_cache /app/replay_cache
COPY --from=frontend-builder /app/frontend/dist /app/backend/static

RUN mkdir -p /data

ENV AGENTGUARD_ENGINE=real \
    LLM_PROVIDER=fake \
    GUARD_BACKEND=fake \
    DATABASE_URL=sqlite:////data/agentguard.db \
    PORT=8000

WORKDIR /app/backend
EXPOSE 8000

CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
