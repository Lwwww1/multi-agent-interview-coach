# 本地后端环境

在仓库根目录复制 `.env.example` 为 `.env`，再运行 `docker compose up -d --build --wait`。示例口令只用于本机，端口绑定环回地址。首轮构建需拉取基础镜像、Maven 依赖和 MinIO Community 源码。

- `http://localhost:8080/actuator/health` 汇总 PostgreSQL、RabbitMQ、MinIO 与 FFmpeg 的健康状态。
- `docker compose exec app ffmpeg -version` 检查运行镜像中的实际版本。
- `docker compose stop` 停止服务，使用 `docker compose up -d --wait` 再启动。PostgreSQL、RabbitMQ 与 MinIO 使用各自的数据卷。

若本机端口已占用，可以在 `.env` 中设置 `ECHO_BACKEND_PORT`、`ECHO_MINIO_PORT` 或 `ECHO_MINIO_CONSOLE_PORT`，修改对应的本机映射端口。

应用处于 ENV-01 阶段。业务表和版本化迁移随 DB-04 提交。

## 本地验证

Compose 配置检查通过。使用单独的测试项目启动 PostgreSQL 17.12 与 RabbitMQ 4.4.2，两个容器重启后恢复健康，PostgreSQL 的测试记录仍可读取。RabbitMQ 健康检查以服务账号执行，避免在服务启动前用 root 创建 Erlang cookie。

应用镜像已构建成功。独立启动应用后，PostgreSQL、RabbitMQ 与 FFmpeg 的健康检查均为 UP，镜像内 FFmpeg 为 7.1.6。MinIO 从固定的上游源码标签构建。Go 在主模块代理下载失败时尝试备用代理，模块内容仍按上游 `go.sum` 校验。

完整 Compose 环境已通过启动和持久化检查。验证使用独立项目 `echo-env01`，三个环回端口设为 `0` 由 Docker 分配。应用、PostgreSQL、RabbitMQ 和 MinIO 均达到健康状态。强制重建容器后，PostgreSQL 的测试记录、RabbitMQ 的持久队列和 MinIO 的测试对象均可读回。测试结束后停止四个容器，保留验证数据卷。
