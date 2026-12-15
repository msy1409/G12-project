# 后端 Maven 打包（mvn package）成功留痕

| 项 | 内容 |
|---|---|
| 图片 | 无终端窗口截图（无头环境）；打包输出文本见「实际输出」段，完整日志 `_raw/01-image/backend-mvn-package.txt` |
| 所属目录 | `evidence/01-image/` |
| 采集人 | B（本机 Windows 构建环境代采） |
| 采集时间 | 2026-12-15（Asia/Shanghai） |
| 环境 | Windows x86_64 / JDK 21（Temurin 21.0.12.1）/ Maven 3.9.16；依赖经 `backend/settings.xml` 走阿里云 public 镜像（`https://maven.aliyun.com/repository/public`） |
| 关联文档 | `docs/runbook.md §6`、`backend/Dockerfile` |

## 对应命令

```bash
cd backend
mvn -B -s settings.xml clean package -DskipTests
```

- `-s settings.xml`：指定仓库内 Maven 配置，repositories/mirror 指向阿里云国内镜像，避免走国外 Central；
- `-DskipTests`：跳过单元测试（课程范围不在本课程评分，打包阶段不执行测试用例）；
- `clean package`：清理 `target/` 后重新编译、打包出可执行 Spring Boot Jar。

## 图上应当看得出

- `BUILD SUCCESS`：编译、打包、Spring Boot repackage 全部通过，无编译错误；
- `Replacing main artifact ... g12-backend.jar with repackaged archive`：`spring-boot-maven-plugin` 完成可执行 Jar 重打包，内嵌 `BOOT-INF/` 与全部依赖；
- 产物 `target/g12-backend.jar`（约 32.3 MB）可直接由 JRE 运行，对应 `backend/Dockerfile` 第二阶段 `eclipse-temurin:21-jre`。

## 实际输出（截取，完整见 raw 日志）

```text
[INFO] ------------------------< com.g12:g12-backend >-------------------------
[INFO] Building g12-backend 1.0.0
[INFO]   from pom.xml
[INFO] --------------------------------[ jar ]---------------------------------
...
[INFO] Replacing main artifact ... g12-backend.jar with repackaged archive, adding nested dependencies in BOOT-INF/.
[INFO] The original artifact has been renamed to ... g12-backend.jar.original
[INFO] ------------------------------------------------------------------------
[INFO] BUILD SUCCESS
[INFO] ------------------------------------------------------------------------
[INFO] Total time:  18.025 s
[INFO] Finished at: 2026-12-15T21:51:20+08:00
[INFO] ------------------------------------------------------------------------
```

- 产物：`backend/target/g12-backend.jar`，长度 32,329,791 字节，生成时间 2026-12-15 21:51:20。
- 编译目标：Java 21（`pom.xml` `<java.version>21</java.version>`），Spring Boot 3.5.16，MyBatis-Plus 3.5.17，JJWT 0.12.6。

## 观察结论

后端在本机 JDK21 + Maven 3.9.16 环境下 `mvn package` 成功：编译与可执行 Jar 打包通过，`g12-backend.jar` 产物齐全。`backend/Dockerfile` 为多阶段构建：第一阶段 `maven:3.9-eclipse-temurin-21 AS build` 拷贝 `settings.xml` 后执行 `mvn clean package -DskipTests` 产出 Jar，第二阶段 `eclipse-temurin:21-jre` 拷贝 Jar 运行；线上镜像 `g12-api:v4` 即由该多阶段流程构建并在集群运行。

## 备注

- 控制台输出中本机中文工作目录（`DeepSeek工作`）因 Windows 终端代码页/控制台编码显示为乱码字符，属控制台编码显示问题，不影响 `target/g12-backend.jar` 产物内容与可执行性；日志文件本身未损坏。
- 打包日志不含任何数据库密码、Token、JWT 密钥等敏感信息；环境变量注入口径见 `backend/Dockerfile` 与 `k8s/02-configmap.yaml`、`k8s/03-secret.example.yaml`。
