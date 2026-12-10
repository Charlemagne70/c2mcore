FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=8000 \
    BIND=0.0.0.0 \
    C2MCORE_DB=/app/data/data.sqlite3

WORKDIR /app
COPY server.py index.html openapi.json README.md ./
RUN mkdir -p /app/data \
    && addgroup --system app \
    && adduser --system --ingroup app app \
    && chown -R app:app /app

USER app
EXPOSE 8000
CMD ["python3", "server.py"]
