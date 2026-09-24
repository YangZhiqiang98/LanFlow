# LanFlow

局域网文件传输与消息服务，基于 Go + Gin 构建。

## 功能特点

- **文件传输** - 局域网内上传/下载文件
- **实时消息** - WebSocket 驱动的即时通讯
- **服务管理** - 开启/关闭服务，支持密码验证
- **跨域访问** - 同一局域网下任意设备均可访问

## 界面预览

![服务界面](image/README/image-20260322132931482.png)

![客户端界面](image/README/image-20260322133352499.png)

## 快速开始

### 下载预编译版本

从 [GitHub Releases](https://github.com/YangZhiqiang98/LanFlow/releases) 下载最新版本。

### 运行

```bash
./lanflow.exe
```

服务默认监听端口 `14305`，访问 `http://<你的IP>:14305` 打开Web界面。

> 批量下载到本地文件夹需使用 Chrome 或 Edge，并通过 HTTPS 访问服务；HTTP 下浏览器不会授予网页写入本地目录的权限，LanFlow 会自动使用原有的逐文件下载方式。

## 编译构建

### 环境要求

- Go 1.25+
- UPX（用于压缩 Windows 可执行文件；可放置在 `tools/upx/upx.exe` 或加入系统 `PATH`）

### 编译

**Windows：**
```bash
.\build.bat
```

构建脚本会先移除调试符号，再使用 UPX 的 `--best --lzma` 模式压缩 `lanflow.exe`。可从 [UPX Releases](https://github.com/upx/upx/releases) 下载 Windows x64 版本，解压后将 `upx.exe` 放到 `tools/upx/`。

**Linux/macOS：**
```bash
go build -o lanflow .
```

### 运行

```bash
./lanflow
```

## 配置说明

| 环境变量 | 默认值 | 说明 |
|---------|--------|------|
| `PORT` | `14305` | 服务端口 |
| `TLS_CERT_FILE` | 空 | HTTPS 证书文件；与 `TLS_KEY_FILE` 同时设置时启用 HTTPS |
| `TLS_KEY_FILE` | 空 | HTTPS 私钥文件；与 `TLS_CERT_FILE` 同时设置时启用 HTTPS |

示例：
```bash
PORT=8080 ./lanflow
```

启用 HTTPS（证书须被访问设备信任）：

```bash
TLS_CERT_FILE=./cert.pem TLS_KEY_FILE=./key.pem ./lanflow
```

## 项目结构

```
.
├── handlers/      # HTTP 处理器
├── models/       # 数据模型
├── services/     # 业务逻辑
├── static/       # Web 前端资源
├── utils/        # 工具函数
├── main.go       # 程序入口
└── build.bat     # Windows 编译脚本
```

## API 接口

| 方法 | 路径 | 说明 |
|------|------|------|
| `GET` | `/` | Web 界面 |
| `POST` | `/api/upload` | 上传文件 |
| `GET` | `/api/download/:filename` | 下载文件 |
| `GET` | `/api/files` | 获取文件列表 |
| `DELETE` | `/api/records/:id` | 删除记录 |
| `DELETE` | `/api/records` | 清空记录 |
| `POST` | `/api/message` | 发送文本消息 |
| `GET` | `/api/config` | 获取配置 |
| `POST` | `/api/config` | 更新配置 |
| `GET` | `/api/service/status` | 服务状态 |
| `POST` | `/api/service/toggle` | 开关服务 |
| `POST` | `/api/auth` | 密码验证 |
| `GET` | `/api/ws` | WebSocket 端点 |

## 开源许可

MIT
