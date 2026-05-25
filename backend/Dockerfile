# ── FinVaulty Backend — Dockerfile ────────────────────────────────────────────
# Targets Python 3.11-slim for a lean image (~450MB with pandas/openpyxl).
# SQLite database lives on a persistent volume mounted at /data at runtime.

FROM python:3.11-slim

# System deps: gcc for bcrypt native extension
RUN apt-get update && apt-get install -y --no-install-recommends \
        gcc \
        libffi-dev \
    && rm -rf /var/lib/apt/lists/*

# Create a non-root user for security
RUN useradd --create-home appuser
WORKDIR /app

# Install Python dependencies first (layer-cached unless requirements change)
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy application source
COPY app/ ./app/

# /data is where the persistent Fly.io volume is mounted.
# SQLite file lives here so it survives container restarts.
RUN mkdir -p /data && chown appuser:appuser /data

USER appuser

# Expose FastAPI port
EXPOSE 8000

# SQLITE_DB_PATH and SECRET_KEY are injected at runtime via fly secrets / env vars.
# Default to /data/finvaulty.db so it always lands on the persistent volume.
ENV SQLITE_DB_PATH=/data/finvaulty.db

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
