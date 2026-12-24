FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /srv/app

# System dependencies: Tesseract for optional OCR, build tools for native wheels.
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential curl tesseract-ocr \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt ./
RUN pip install -r requirements.txt

COPY . .

ENV ENVIRONMENT=production \
    API_HOST=0.0.0.0 \
    API_PORT=8000 \
    DATA_DIR=/srv/app/data \
    DATABASE_URL=sqlite:////srv/app/data/pdfchat.db

RUN mkdir -p /srv/app/data && useradd --create-home --uid 1000 pdfchat && chown -R pdfchat:pdfchat /srv/app
USER pdfchat

EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD curl -fsS http://127.0.0.1:8000/health || exit 1

CMD ["python", "run.py"]
