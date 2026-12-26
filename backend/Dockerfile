FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONPATH=/app/src \
    MPLCONFIGDIR=/tmp/matplotlib \
    HOME=/tmp

WORKDIR /app

COPY pyproject.toml .
COPY src ./src
COPY scripts ./scripts
COPY data ./data

RUN pip install --no-cache-dir . && python scripts/fetch_data.py

EXPOSE 7860

CMD ["sh", "-c", "uvicorn biaslens.api.main:app --host 0.0.0.0 --port ${PORT:-7860}"]
