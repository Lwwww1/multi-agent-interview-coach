FROM golang:1.24.8-bookworm AS build
RUN git clone --depth 1 --branch RELEASE.2025-10-15T17-29-55Z https://github.com/minio/minio.git /src
WORKDIR /src
RUN --mount=type=cache,target=/go/pkg/mod \
    CGO_ENABLED=0 GOPROXY='https://proxy.golang.org|direct' go build -trimpath -o /out/minio .

FROM buildpack-deps:trixie-curl
COPY --from=build /out/minio /usr/local/bin/minio
ENTRYPOINT ["minio"]
