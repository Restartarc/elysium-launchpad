# fairidx: the fairness indexer. Standard library only, so the image is just Python and this folder.
# Build from this folder:  docker build -t par-indexer indexer/
FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    FAIRIDX_HOST=0.0.0.0 \
    FAIRIDX_DB=/data/fairidx.sqlite \
    PORT=8799

WORKDIR /srv
COPY fairidx ./fairidx

# the database lives on a mounted volume so a redeploy keeps the index
RUN useradd --system --uid 10001 fairidx && mkdir -p /data && chown fairidx /data
USER fairidx
VOLUME ["/data"]
EXPOSE 8799

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD python -c "import urllib.request,os; urllib.request.urlopen(f'http://127.0.0.1:{os.environ[\"PORT\"]}/health', timeout=4)"

# FAIRIDX_RPC, FAIRIDX_FACTORY, FAIRIDX_FROM_BLOCK and FAIRIDX_EXPLORER come from the host's settings
CMD ["python", "-m", "fairidx"]
