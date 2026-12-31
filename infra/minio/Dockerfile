FROM golang:1.24.8-bookworm AS build
RUN git clone --depth 1 --branch RELEASE.2025-10-15T17-29-55Z https://github.com/minio/minio.git /src
WORKDIR /src
ARG MINIO_GOPROXY=https://proxy.golang.org|https://goproxy.cn|direct
RUN --mount=type=cache,target=/go/pkg/mod \
    mkdir -p /out && CGO_ENABLED=0 GOPROXY="$MINIO_GOPROXY" go build -trimpath -o /out/minio .

FROM buildpack-deps:trixie-curl
COPY --from=build /out/minio /usr/local/bin/minio
ENTRYPOINT ["minio"]
