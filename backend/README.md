# 本地后端环境

在仓库根目录复制 `.env.example` 为 `.env`，再运行 `docker compose up -d --build --wait`。示例口令只用于本机，端口绑定环回地址。首轮构建需拉取基础镜像、Maven 依赖和 MinIO Community 源码。

- `http://localhost:8080/actuator/health` 汇总 PostgreSQL、RabbitMQ、MinIO 与 FFmpeg 的健康状态。
- `docker compose exec app ffmpeg -version` 检查运行镜像中的实际版本。
- `docker compose stop` 停止服务，使用 `docker compose up -d --wait` 再启动。PostgreSQL、RabbitMQ 与 MinIO 使用各自的数据卷。

应用处于 ENV-01 阶段。业务表和版本化迁移随 DB-04 提交。
