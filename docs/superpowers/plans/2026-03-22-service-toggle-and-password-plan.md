# 服务开关与密码访问实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 实现服务端控制服务开关，以及可选密码访问功能

**Architecture:** 通过在 ConfigHandler 中添加 ServiceOn 字段管理服务状态，所有文件操作和消息发送前检查服务状态。密码验证使用客户端内存状态（页面刷新需重新验证），服务状态变更通过 WebSocket 广播通知所有客户端并关闭所有连接。

**Tech Stack:** Go + Gin, WebSocket, HTML/CSS/JS (vanilla)

---

## 文件变更

- **修改** `handlers/config.go` - 添加 ServiceOn 字段、服务开关 API、密码验证 API
- **修改** `handlers/file.go` - 上传/下载操作检查服务状态
- **修改** `handlers/message.go` - 发送消息检查服务状态
- **修改** `main.go` - 添加新路由
- **修改** `static/index.html` - 新 UI（服务开关按钮、密码输入框）
- **修改** `static/app.js` - 服务开关逻辑、密码验证流程

---

## Task 1: 后端 - Config 添加 ServiceOn 字段和服务状态 API

**Files:**
- Modify: `handlers/config.go`

- [ ] **Step 1: 添加 ServiceOn 字段到 Config 结构体**

在 Config 结构体中添加 `ServiceOn bool` 字段（默认 false）

```go
type Config struct {
    Port        int      `json:"port"`
    UploadPath string   `json:"upload_path"`
    Password   string   `json:"password"`
    IPs        []string `json:"ips"`
    SelectedIP string   `json:"selected_ip"`
    ServiceOn  bool     `json:"service_on"` // 新增
}
```

- [ ] **Step 2: 修改 NewConfigHandler 默认 ServiceOn 为 false**

```go
func NewConfigHandler() *ConfigHandler {
    return &ConfigHandler{
        config: &Config{
            Port:       14305,
            UploadPath: "./uploads",
            Password:   "",
            IPs:        []string{},
            SelectedIP: "",
            ServiceOn:  false, // 默认关闭
        },
    }
}
```

- [ ] **Step 3: 修改 GetConfig 返回 service_on 字段**

在 `GetConfig` 的响应 gin.H 中添加 `"service_on": h.config.ServiceOn`。注意：此修改让所有客户端能通过 /api/config 看到服务状态，但不包含密码信息（密码不在前端返回）。

- [ ] **Step 4: 添加 ServiceStatus API**

新增 `GET /api/service/status` 处理函数，返回 { service_on, password_set }

```go
func (h *ConfigHandler) ServiceStatus(c *gin.Context) {
    h.mu.RLock()
    defer h.mu.RUnlock()
    c.JSON(http.StatusOK, gin.H{
        "service_on":    h.config.ServiceOn,
        "password_set":  h.config.Password != "",
    })
}
```

- [ ] **Step 5: 添加 ServiceToggle API**

新增 `POST /api/service/toggle` 处理函数

```go
func (h *ConfigHandler) ServiceToggle(c *gin.Context) {
    clientIP := getClientIP(c)
    isAllowed := false
    for _, ip := range h.config.IPs {
        if ip == clientIP {
            isAllowed = true
            break
        }
    }
    if clientIP == "127.0.0.1" || clientIP == "::1" || clientIP == "localhost" {
        isAllowed = true
    }

    if !isAllowed {
        c.JSON(http.StatusForbidden, gin.H{"error": "无权限"})
        return
    }

    var req struct {
        Action string `json:"action"` // "on" or "off"
    }
    if err := c.ShouldBindJSON(&req); err != nil {
        c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
        return
    }

    h.mu.Lock()
    defer h.mu.Unlock()
    if req.Action == "on" {
        h.config.ServiceOn = true
    } else if req.Action == "off" {
        h.config.ServiceOn = false
    }

    c.JSON(http.StatusOK, gin.H{"service_on": h.config.ServiceOn})
}
```

- [ ] **Step 6: 添加 Auth API**

新增 `POST /api/auth` 处理函数

```go
func (h *ConfigHandler) Auth(c *gin.Context) {
    h.mu.RLock()
    defer h.mu.RUnlock()

    // 如果没有设置密码，直接成功
    if h.config.Password == "" {
        c.JSON(http.StatusOK, gin.H{"success": true})
        return
    }

    var req struct {
        Password string `json:"password"`
    }
    if err := c.ShouldBindJSON(&req); err != nil {
        c.JSON(http.StatusBadRequest, gin.H{"success": false, "error": err.Error()})
        return
    }

    if req.Password == h.config.Password {
        c.JSON(http.StatusOK, gin.H{"success": true})
    } else {
        c.JSON(http.StatusOK, gin.H{"success": false, "error": "密码错误"})
    }
}
```

- [ ] **Step 7: 添加 IsServiceOn 方法**

```go
func (h *ConfigHandler) IsServiceOn() bool {
    h.mu.RLock()
    defer h.mu.RUnlock()
    return h.config.ServiceOn
}
```

- [ ] **Step 8: Commit**

---

## Task 2: 后端 - 操作前检查服务状态

**Files:**
- Modify: `handlers/file.go`
- Modify: `handlers/message.go`

- [ ] **Step 1: FileHandler 添加 configHandler 引用**

```go
type FileHandler struct {
    uploadPath   string
    recordStore  *models.RecordStore
    msgHandler   *MessageHandler
    configHandler *ConfigHandler  // 新增
}
```

- [ ] **Step 2: NewFileHandler 添加 configHandler 参数**

```go
func NewFileHandler(uploadPath string, msgHandler *MessageHandler, configHandler *ConfigHandler) *FileHandler {
    os.MkdirAll(uploadPath, 0755)
    return &FileHandler{
        uploadPath:   uploadPath,
        recordStore:  models.NewRecordStore(),
        msgHandler:   msgHandler,
        configHandler: configHandler,
    }
}
```

- [ ] **Step 3: Upload 方法添加服务状态检查**

在 Upload 函数开头添加：

```go
func (h *FileHandler) Upload(c *gin.Context) {
    if !h.configHandler.IsServiceOn() {
        c.JSON(http.StatusForbidden, gin.H{"error": "服务已关闭"})
        return
    }
    // ... 原有代码
}
```

- [ ] **Step 4: ListFiles 方法添加服务状态检查**

```go
func (h *FileHandler) ListFiles(c *gin.Context) {
    if !h.configHandler.IsServiceOn() {
        c.JSON(http.StatusForbidden, gin.H{"error": "服务已关闭"})
        return
    }
    // ... 原有代码
}
```

- [ ] **Step 5: Download 方法添加服务状态检查**

```go
func (h *FileHandler) Download(c *gin.Context) {
    if !h.configHandler.IsServiceOn() {
        c.JSON(http.StatusForbidden, gin.H{"error": "服务已关闭"})
        return
    }
    // ... 原有代码
}
```

- [ ] **Step 6: MessageHandler 添加 configHandler 引用**

```go
type MessageHandler struct {
    clients       map[*websocket.Conn]bool
    broadcast     chan Message
    register      chan *websocket.Conn
    unregister    chan *websocket.Conn
    recordStore   *models.RecordStore
    configHandler *ConfigHandler  // 新增
    mu            sync.RWMutex
}
```

- [ ] **Step 6: NewMessageHandler 添加 configHandler 参数**

```go
func NewMessageHandler(configHandler *ConfigHandler) *MessageHandler {
    h := &MessageHandler{
        clients:       make(map[*websocket.Conn]bool),
        broadcast:     make(chan Message),
        register:      make(chan *websocket.Conn),
        unregister:    make(chan *websocket.Conn),
        configHandler: configHandler,  // 新增
    }
    go h.run()
    return h
}
```

- [ ] **Step 7: SendText 方法添加服务状态检查**

```go
func (h *MessageHandler) SendText(c *gin.Context) {
    if !h.configHandler.IsServiceOn() {
        c.JSON(http.StatusForbidden, gin.H{"error": "服务已关闭"})
        return
    }
    // ... 原有代码
}
```

- [ ] **Step 8: Commit**

---

## Task 3: 后端 - 路由注册

**Files:**
- Modify: `main.go`

- [ ] **Step 1: 修改 NewFileHandler 和 NewMessageHandler 调用**

```go
// Initialize handlers
configHandler := handlers.NewConfigHandler()
configHandler.SetIPs(ipList)

messageHandler := handlers.NewMessageHandler(configHandler)
fileHandler := handlers.NewFileHandler("./uploads", messageHandler, configHandler)
```

- [ ] **Step 2: 添加新路由**

```go
// Service control
api.GET("/service/status", configHandler.ServiceStatus)
api.POST("/service/toggle", configHandler.ServiceToggle)

// Auth
api.POST("/auth", configHandler.Auth)
```

- [ ] **Step 3: Commit**

---

## Task 4: 前端 - HTML 结构变更

**Files:**
- Modify: `static/index.html`

- [ ] **Step 1: 添加服务开启状态的引导页面**

在 `<div class="container">` 内部，添加服务关闭时的界面（默认显示）：

```html
<div id="service-off-screen" class="service-off-screen">
    <div class="service-off-content">
        <button id="btn-start-service" class="btn btn-start-service">开启服务</button>
        <button id="btn-open-settings" class="btn btn-secondary">设置</button>
    </div>
</div>
```

- [ ] **Step 2: 添加密码输入界面（默认隐藏）**

```html
<div id="password-screen" class="password-screen hidden">
    <div class="password-content">
        <h2>请输入访问密码</h2>
        <input type="password" id="input-password" class="input" placeholder="输入密码">
        <button id="btn-submit-password" class="btn btn-primary">确认</button>
        <p id="password-error" class="error-text hidden">密码错误</p>
    </div>
</div>
```

- [ ] **Step 3: 添加服务已关闭提示（客户端用）**

```html
<div id="service-closed-screen" class="service-closed-screen hidden">
    <div class="service-closed-content">
        <p class="service-closed-text">服务已关闭</p>
    </div>
</div>
```

- [ ] **Step 4: 修改顶部栏，添加"取消分享"按钮（服务开启时显示）**

```html
<div id="service-on-header" class="header-actions hidden">
    <span class="service-status">已分享</span>
    <button id="btn-stop-service" class="btn btn-text">取消分享</button>
    <button id="btn-settings" class="btn btn-icon" title="设置">
        <span class="icon">⚙️</span>
    </button>
</div>
```

- [ ] **Step 5: 添加隐藏主内容区域**

```html
<div id="main-content" class="hidden">
    <!-- 原有内容 -->
</div>
```

- [ ] **Step 6: 添加 CSS 样式**

```css
.service-off-screen {
    display: flex;
    justify-content: center;
    align-items: center;
    min-height: 60vh;
}

.service-off-content {
    text-align: center;
}

.btn-start-service {
    width: 160px;
    height: 160px;
    border-radius: 50%;
    background: var(--primary-color);
    color: white;
    font-size: 18px;
    border: none;
    cursor: pointer;
    margin-bottom: 20px;
}

.btn-start-service:hover {
    background: var(--primary-hover);
}

.password-screen,
.service-closed-screen {
    display: flex;
    justify-content: center;
    align-items: center;
    min-height: 60vh;
}

.password-content,
.service-closed-content {
    text-align: center;
}

.error-text {
    color: #E53935;
    margin-top: 10px;
}

.service-status {
    color: #4CAF50;
    font-size: 14px;
}
```

- [ ] **Step 7: Commit**

---

## Task 5: 前端 - JavaScript 逻辑

**Files:**
- Modify: `static/app.js`

- [ ] **Step 1: 添加状态变量**

```javascript
let serviceOn = false;
let passwordSet = false;
let authenticated = false;
```

- [ ] **Step 2: 修改 init 函数逻辑**

```javascript
document.addEventListener('DOMContentLoaded', async () => {
    initDropZone();
    initModals();
    initWebSocket();
    initTextInput();
    initFileListEvents();
    initSelectAllEvents();
    initServiceToggle();
    await checkServiceStatus();
});
```

- [ ] **Step 3: 添加 checkServiceStatus 函数**

```javascript
async function checkServiceStatus() {
    try {
        const resp = await fetch('/api/service/status');
        const data = await resp.json();
        serviceOn = data.service_on;
        passwordSet = data.password_set;

        // 如果服务关闭，显示服务关闭界面
        if (!serviceOn) {
            showServiceOffScreen();
            return;
        }

        // 如果有密码且未验证，显示密码输入
        if (passwordSet && !authenticated) {
            showPasswordScreen();
            return;
        }

        // 否则显示主界面
        showMainContent();
        loadFiles();
    } catch (e) {
        console.error('Failed to check service status', e);
    }
}
```

- [ ] **Step 4: 添加 showScreen 辅助函数**

```javascript
function showServiceOffScreen() {
    document.getElementById('service-off-screen').classList.remove('hidden');
    document.getElementById('password-screen').classList.add('hidden');
    document.getElementById('service-closed-screen').classList.add('hidden');
    document.getElementById('main-content').classList.add('hidden');
    document.getElementById('service-on-header').classList.add('hidden');
}

function showPasswordScreen() {
    document.getElementById('service-off-screen').classList.add('hidden');
    document.getElementById('password-screen').classList.remove('hidden');
    document.getElementById('service-closed-screen').classList.add('hidden');
    document.getElementById('main-content').classList.add('hidden');
}

function showServiceClosedScreen() {
    document.getElementById('service-off-screen').classList.add('hidden');
    document.getElementById('password-screen').classList.add('hidden');
    document.getElementById('service-closed-screen').classList.remove('hidden');
    document.getElementById('main-content').classList.add('hidden');
}

function showMainContent() {
    document.getElementById('service-off-screen').classList.add('hidden');
    document.getElementById('password-screen').classList.add('hidden');
    document.getElementById('service-closed-screen').classList.add('hidden');
    document.getElementById('main-content').classList.remove('hidden');
    document.getElementById('service-on-header').classList.remove('hidden');
}
```

- [ ] **Step 5: 添加 initServiceToggle 函数**

```javascript
function initServiceToggle() {
    // 开启服务按钮
    document.getElementById('btn-start-service').addEventListener('click', async () => {
        try {
            await fetch('/api/service/toggle', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'on' })
            });
            serviceOn = true;
            showMainContent();
            loadFiles();
        } catch (e) {
            showToast('开启服务失败', true);
        }
    });

    // 取消分享按钮
    document.getElementById('btn-stop-service').addEventListener('click', async () => {
        try {
            await fetch('/api/service/toggle', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'off' })
            });
            serviceOn = false;
            authenticated = false;
            showServiceOffScreen();
        } catch (e) {
            showToast('关闭服务失败', true);
        }
    });

    // 密码提交
    document.getElementById('btn-submit-password').addEventListener('click', submitPassword);
    document.getElementById('input-password').addEventListener('keypress', (e) => {
        if (e.key === 'Enter') submitPassword();
    });
}
```

- [ ] **Step 6: 添加 submitPassword 函数**

```javascript
async function submitPassword() {
    const password = document.getElementById('input-password').value;
    const errorEl = document.getElementById('password-error');

    try {
        const resp = await fetch('/api/auth', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ password })
        });
        const data = await resp.json();

        if (data.success) {
            authenticated = true;
            errorEl.classList.add('hidden');
            showMainContent();
            loadFiles();
        } else {
            errorEl.textContent = data.error || '密码错误';
            errorEl.classList.remove('hidden');
        }
    } catch (e) {
        showToast('验证失败', true);
    }
}
```

- [ ] **Step 7: 修改 WebSocket onmessage 处理**

当收到服务状态变更消息时，重新检查状态

```javascript
ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.type === 'service_off') {
        authenticated = false;
        showServiceClosedScreen();
    } else if (msg.type === 'service_on') {
        // 服务重新开启，重新检查状态
        checkServiceStatus();
    } else if (msg.type === 'text') {
        showToast(`收到文本消息`);
    } else if (msg.type === 'upload') {
        showToast(`收到新文件: ${msg.content}`);
    }
    loadFiles();
};
```

- [ ] **Step 8: Commit**

---

## Task 6: 前端 - 服务状态变更广播

**Files:**
- Modify: `handlers/config.go`

- [ ] **Step 1: ConfigHandler 添加 Broadcast 引用**

```go
type ConfigHandler struct {
    config       *Config
    mu           sync.RWMutex
    msgHandler   *MessageHandler  // 新增
}
```

- [ ] **Step 2: 添加 SetMessageHandler 方法**

```go
func (h *ConfigHandler) SetMessageHandler(msgHandler *MessageHandler) {
    h.msgHandler = msgHandler
}
```

- [ ] **Step 3: MessageHandler 添加 CloseAllConnections 方法**

在 `handlers/message.go` 中添加：

```go
// CloseAllConnections closes all WebSocket connections
func (h *MessageHandler) CloseAllConnections() {
    h.mu.Lock()
    defer h.mu.Unlock()
    for conn := range h.clients {
        conn.Close()
    }
    h.clients = make(map[*websocket.Conn]bool)
}
```

- [ ] **Step 4: 修改 ServiceToggle 广播服务状态变更消息**

当服务关闭时，广播给所有客户端并关闭连接；当服务开启时，广播通知客户端刷新状态

```go
if req.Action == "off" {
    h.config.ServiceOn = false
    if h.msgHandler != nil {
        h.msgHandler.Broadcast(Message{
            Type: "service_off",
        })
        // 延迟关闭连接，等待消息发送
        go func() {
            time.Sleep(100 * time.Millisecond)
            h.msgHandler.CloseAllConnections()
        }()
    }
} else if req.Action == "on" {
    h.config.ServiceOn = true
    if h.msgHandler != nil {
        h.msgHandler.Broadcast(Message{
            Type: "service_on",
        })
    }
}
```

注意：需要添加 `time` 包导入。

- [ ] **Step 5: main.go 中设置 MessageHandler 引用**

```go
configHandler.SetMessageHandler(messageHandler)
```

- [ ] **Step 6: Commit**

---

## Task 7: 集成测试

- [ ] **Step 1: 编译并运行**

```bash
go build -o lanflow.exe .
./lanflow.exe
```

- [ ] **Step 2: 服务端访问 http://localhost:14305**

- 预期：显示"开启服务"大按钮
- 点击"开启服务"后，显示正常传输界面

- [ ] **Step 3: 客户端访问（服务开启状态）**

- 预期：正常显示传输界面

- [ ] **Step 4: 设置密码后，客户端访问**

- 预期：显示密码输入框，输入正确密码后显示传输界面

- [ ] **Step 5: 服务端点击"取消分享"**

- 预期：客户端显示"服务已关闭"

- [ ] **Step 6: Commit**
