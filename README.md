# LanFlow

A lightweight LAN file transfer and messaging service built with Go and Gin.

## Features

- **File Transfer**: Upload and download files over LAN
- **Real-time Messaging**: WebSocket-based instant messaging
- **Service Management**: Start/stop the service with authentication
- **Cross-origin Support**: Accessible from any device on the local network

## Quick Start

### Download Pre-built Binary

Download the latest release from [GitHub Releases](https://github.com/YangZhiqiang98/LanFlow/releases).

### Run

```bash
./lanflow.exe
```

The server will start on port `14305` by default. Access the web interface at `http://<your-ip>:14305`.

## Building from Source

### Prerequisites

- Go 1.25+

### Build

**Windows:**
```bash
.\build.bat
```

**Linux/macOS:**
```bash
go build -o lanflow .
```

### Run

```bash
./lanflow
```

## Configuration

| Environment Variable | Default | Description |
|----------------------|---------|-------------|
| `PORT` | `14305` | Server port |

Example:
```bash
PORT=8080 ./lanflow
```

## Project Structure

```
.
├── handlers/          # HTTP handlers
├── models/            # Data models
├── services/          # Business logic
├── static/            # Web frontend
├── uploads/           # Uploaded files (git-ignored)
├── utils/            # Utilities
├── main.go           # Entry point
└── build.bat         # Windows build script
```

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/` | Web interface |
| `POST` | `/api/upload` | Upload file |
| `GET` | `/api/download/:filename` | Download file |
| `GET` | `/api/files` | List all files |
| `DELETE` | `/api/records/:id` | Delete file record |
| `DELETE` | `/api/records` | Clear all records |
| `POST` | `/api/message` | Send message |
| `GET` | `/api/config` | Get config |
| `POST` | `/api/config` | Update config |
| `GET` | `/api/service/status` | Service status |
| `POST` | `/api/service/toggle` | Toggle service |
| `POST` | `/api/auth` | Authenticate |
| `GET` | `/api/ws` | WebSocket endpoint |

## License

MIT
