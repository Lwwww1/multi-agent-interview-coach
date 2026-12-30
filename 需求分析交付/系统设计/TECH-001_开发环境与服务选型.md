# 开发环境与服务选型

TECH-001　V1.0　2026-12-30

## 开发基线

| 组件 | 选定版本与用途 | 核对结果 |
|---|---|---|
| JDK、Maven | Java 21 LTS、Maven 3.9.11。编译目标设为 21 | 本机 `JAVA_HOME` 下的 `java`、`javac` 为 21.0.8，Maven 3.9.11 已安装。采用同一 LTS 线的安全更新。[Temurin 支持周期](https://adoptium.net/support/) |
| Spring Boot | 3.5.16。按既有设计使用一个应用承载六个业务模块 | 官方要求 Java 17 以上，支持 Java 21 和 Maven 3.9.11。[系统要求](https://docs.spring.io/spring-boot/3.5/system-requirements.html) |
| PostgreSQL | `postgres:17.12-bookworm`。存业务记录和任务状态 | 17 系列仍在支持期，官方镜像已发布。建表等待 DB-03 审核通过。[支持周期](https://www.postgresql.org/support/versioning/) · [镜像标签](https://hub.docker.com/_/postgres/tags?name=17.) |
| RabbitMQ | `rabbitmq:4.4.2-management`。用于转写、评审及画像刷新 | 官方镜像已发布。应用将业务状态保存在数据库，队列负责通知。[发布与支持](https://www.rabbitmq.com/release-information) · [镜像标签](https://hub.docker.com/_/rabbitmq/tags?name=4.4.2-management) |
| 对象存储 | 开发环境使用 MinIO Community `RELEASE.2025-10-15T17-29-55Z`，按官方标签从源码构建。应用通过 S3 接口读写文件 | Community 仓库已归档，旧版公共镜像的匿名拉取已出现失败。源码版本仅用于隔离的开发环境。需受维护的 MinIO 部署可以使用单节点 AIStor Free，运行须另行取得许可证。[Community 发布页](https://github.com/minio/minio/releases/tag/RELEASE.2025-10-15T17-29-55Z) · [镜像拉取记录](https://issues.apache.org/jira/browse/FLINK-40802) · [AIStor 安装说明](https://docs.min.io/aistor/installation/container/install/) |
| FFmpeg、FFprobe | 7.1 系列。放在应用运行环境内，用于抽音、探测、规范化和分段 | 官方 7.1 线已发布 7.1.6。当前终端未发现 FFmpeg。ENV-01 应记录实际安装的小版本，实测抽音和探测。[发行页](https://ffmpeg.org/download.html) |
| Vue 前端 | 沿用 `package-lock.json`，使用 Node.js 22.14.0、npm 11.13.0 | `npm run build` 已通过。 |
| Compose | Docker CLI 28.5.1、Compose 2.40.2 | 客户端可运行。本轮无法连接 Docker Desktop 的 Linux 引擎，本机容器启动和卷持久化留待 ENV-01 验证。 |

## 文字模型和转写服务

| 用途 | 开发选型与费用 | 固定样例 |
|---|---|---|
| 文字模拟出题、评估、质疑与复核 | DeepSeek `deepseek-flash`，通过 OpenAI 兼容接口使用 JSON 输出。按官方美元价格，未缓存输入每百万 token 为 $0.15–$0.30，输出为 $0.60–$1.20。仅以未缓存输入 10,000 token 和输出 2,000 token 举例，合计约 $0.0027–$0.0054。真实实验按各角色实际输入、输出、缓存和重试记账。[模型与价格](https://api-docs.deepseek.com/quick_start/pricing/) |
| 录音与视频抽音后的转写 | 阿里云百炼 `paraformer-v2`，使用录音文件接口，保存句段时标与 `speaker_id`。角色归属仍由校订确认。官方标价为人民币 0.00008 元/秒，每小时每独立计费音轨约 0.288 元。测试按实际送入音频时长记录，重试可能重新计费。[录音接口](https://www.alibabacloud.com/help/zh/model-studio/paraformer-recorded-speech-recognition-restful-api) · [百炼价格](https://help.aliyun.com/zh/model-studio/model-pricing) |

使用本地固定样例作为默认开发输入。转写读取 [联调样例](联调样例.json) 的 `real.segments`，评审读取 `real.report`，文字模拟读取 `mock.turns`。固定样例可验证状态、超时和页面操作。模型判断质量、说话人区分和识别误差留给 EXP-01 至 EXP-03 的脱敏实验。

模型和语音服务的密钥从环境注入。默认本地配置不调用付费服务。云端转写只用获准的脱敏录音和限时地址，实验需记录模型版本、识别参数、输入长度以及真实费用。此轮已核对配置和官方资料，未调用计费接口。
