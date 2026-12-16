FROM python:3.13-alpine@sha256:b47659d21a60135f52f162f9a9234784dcef99bdbaf6cd57c8486bfd0eddb29d AS assets
COPY fetch.py /build/fetch.py
RUN python /build/fetch.py

FROM node:22.16.0-bookworm-slim@sha256:048ed02c5fd52e86fda6fbd2f6a76cf0d4492fd6c6fee9e2c463ed5108da0e34
COPY --from=assets /assets /opt/python
RUN /opt/python/wasmtime compile -C cache=n -C parallel-compilation=n -W fuel=2000000000 -o /opt/python/python.cwasm /opt/python/python.wasm && rm /opt/python/python.wasm && install -d -o node -g node -m 0750 /run/hq-python
WORKDIR /runner
COPY hq_reports.py /opt/python/lib/python3.15/hq_reports.py
COPY server.mjs job-files.mjs ./
USER node
ENTRYPOINT ["flock", "-n", "-F", "/run/hq-python/runner.lock", "node", "server.mjs"]
