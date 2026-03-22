# LanFlow Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a LAN file transfer tool with Go backend and vanilla HTML/CSS/JS frontend supporting file upload/download, text messaging, and Web-based configuration.

**Architecture:** Go + Gin HTTP server with WebSocket support for real-time messaging. Frontend uses vanilla JS with drag-and-drop file handling. All state (transfer records) kept in memory, files on local filesystem.

**Tech Stack:** Go 1.21+, Gin framework, gorilla/websocket, vanilla HTML/CSS/JS

---

## File Structure

```
LanFlow/
├── main.go                  # Entry point, server setup, routes
├── go.mod                   # Go module definition
├── static/
│   ├── index.html           # Main page
│   ├── style.css            # Styles (blue theme, no purple)
│   └── app.js               # Frontend logic
├── handlers/
│   ├── file.go              # Upload, download, file list handlers
│   ├── message.go           # Text message + WebSocket handlers
│   └── config.go            # Config get/update handlers
├── models/
│   └── record.go            # TransferRecord struct, in-memory store
├── services/
│   └── auth.go              # Password authentication, session management
└── utils/
    └── network.go            # Get local IPs, interface selection
```

---

## Task 1: Project Initialization

**Files:**
- Create: `go.mod`
- Create: `main.go`
- Create: `static/.gitkeep`
- Create: `handlers/.gitkeep`
- Create: `models/.gitkeep`
- Create: `services/.gitkeep`
- Create: `utils/.gitkeep`

- [ ] **Step 1: Initialize Go module**

Run: `go mod init lanflow`
Expected: `go.mod` created with module name "lanflow"

- [ ] **Step 2: Install dependencies**

Run: `go get github.com/gin-gonic/gin github.com/gorilla/websocket`
Expected: Dependencies added to `go.mod`

- [ ] **Step 3: Create main.go with basic server**

```go
package main

import (
	"log"
	"github.com/gin-gonic/gin"
)

func main() {
	r := gin.Default()
	r.Run(":8080")
}
```

- [ ] **Step 4: Test server starts**

Run: `go run main.go`
Expected: Server starts on port 8080 (will fail if port busy, that's OK)

- [ ] **Step 5: Commit**

```bash
git add go.mod main.go && git commit -m "init: project skeleton with Gin"
```

---

## Task 2: Models - TransferRecord

**Files:**
- Create: `models/record.go`

- [ ] **Step 1: Write test for TransferRecord model**

```go
package models

import "testing"

func TestTransferRecord(t *testing.T) {
	record := TransferRecord{
		ID:        "test-1",
		Filename:  "test.txt",
		Size:      1024,
		Type:      "upload",
		Timestamp: "2026-03-21T10:00:00Z",
	}

	if record.Filename != "test.txt" {
		t.Errorf("expected filename test.txt, got %s", record.Filename)
	}
	if record.Type != "upload" {
		t.Errorf("expected type upload, got %s", record.Type)
	}
}

func TestRecordStore(t *testing.T) {
	store := NewRecordStore()

	record := &TransferRecord{
		ID:       "rec-1",
		Filename: "doc.pdf",
		Type:     "upload",
	}
	store.Add(record)

	if store.Count() != 1 {
		t.Errorf("expected 1 record, got %d", store.Count())
	}

	store.Remove("rec-1")
	if store.Count() != 0 {
		t.Errorf("expected 0 records after remove, got %d", store.Count())
	}
}
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `go test ./models/... -v`
Expected: FAIL - undefined functions/structs

- [ ] **Step 3: Implement TransferRecord and RecordStore**

```go
package models

import "sync"
import "time"

type TransferRecord struct {
	ID        string    `json:"id"`
	Filename  string    `json:"filename"`
	Size      int64     `json:"size"`
	Type      string    `json:"type"` // "upload", "download", "text"
	Timestamp time.Time `json:"timestamp"`
	FromIP    string    `json:"from_ip"`
}

type RecordStore struct {
	mu      sync.RWMutex
	records []*TransferRecord
}

func NewRecordStore() *RecordStore {
	return &RecordStore{
		records: make([]*TransferRecord, 0),
	}
}

func (s *RecordStore) Add(r *TransferRecord) {
	s.mu.Lock()
	defer s.mu.Unlock()
	r.ID = fmt.Sprintf("%d", time.Now().UnixNano())
	r.Timestamp = time.Now()
	s.records = append(s.records, r)
}

func (s *RecordStore) Remove(id string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for i, r := range s.records {
		if r.ID == id {
			s.records = append(s.records[:i], s.records[i+1:]...)
			return
		}
	}
}

func (s *RecordStore) GetAll() []*TransferRecord {
	s.mu.RLock()
	defer s.mu.RUnlock()
	result := make([]*TransferRecord, len(s.records))
	copy(result, s.records)
	return result
}

func (s *RecordStore) Count() int {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return len(s.records)
}

func (s *RecordStore) Clear() {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.records = make([]*TransferRecord, 0)
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `go test ./models/... -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add models/record.go && git commit -m "feat: add TransferRecord model and RecordStore"
```

---

## Task 3: Utils - Network Helper

**Files:**
- Create: `utils/network.go`

- [ ] **Step 1: Write test for network utilities**

```go
package utils

import "testing"

func TestGetLocalIPs(t *testing.T) {
	ips, err := GetLocalIPs()
	if err != nil {
		t.Fatalf("GetLocalIPs failed: %v", err)
	}
	if len(ips) == 0 {
		t.Error("expected at least one local IP")
	}
}

func TestGetDefaultIP(t *testing.T) {
	ip, err := GetDefaultIP()
	if err != nil {
		t.Fatalf("GetDefaultIP failed: %v", err)
	}
	if ip == "" {
		t.Error("expected non-empty IP")
	}
}
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `go test ./utils/... -v`
Expected: FAIL - undefined functions

- [ ] **Step 3: Implement network utilities**

```go
package utils

import (
	"fmt"
	"net"
)

type NetworkInfo struct {
	Name string
	IP   string
}

func GetLocalIPs() ([]NetworkInfo, error) {
	var result []NetworkInfo

	ifaces, err := net.Interfaces()
	if err != nil {
		return nil, err
	}

	for _, iface := range ifaces {
		if iface.Flags&net.FlagUp == 0 || iface.Flags&net.FlagLoopback != 0 {
			continue
		}

		addrs, err := iface.Addrs()
		if err != nil {
			continue
		}

		for _, addr := range addrs {
			var ip net.IP
			switch v := addr.(type) {
			case *net.IPNet:
				ip = v.IP
			case *net.IPAddr:
				ip = v.IP
			}

			if ip != nil && ip.To4() != nil {
				result = append(result, NetworkInfo{
					Name: iface.Name,
					IP:   ip.String(),
				})
			}
		}
	}

	return result, nil
}

func GetDefaultIP() (string, error) {
	ips, err := GetLocalIPs()
	if err != nil {
		return "", err
	}
	if len(ips) == 0 {
		return "", fmt.Errorf("no local IP found")
	}
	return ips[0].IP, nil
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `go test ./utils/... -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add utils/network.go && git commit -m "feat: add network utility for local IP detection"
```

---

## Task 4: Services - Auth

**Files:**
- Create: `services/auth.go`

- [ ] **Step 1: Write test for auth service**

```go
package services

import "testing"

func TestAuthService_NoPassword(t *testing.T) {
	svc := NewAuthService("", 0)

	// No password configured - always valid
	if !svc.Validate("") {
		t.Error("expected empty password to be valid when no password set")
	}
	if svc.Validate("anything") {
		t.Error("password should not validate when no password configured")
	}
}

func TestAuthService_WithPassword(t *testing.T) {
	svc := NewAuthService("secret123", 3)

	if svc.Validate("secret123") {
		t.Error("password should not validate on wrong attempt")
	}
	if !svc.Validate("") {
		t.Error("empty password should still validate")
	}

	// After 3 wrong attempts, should be locked
	svc.Validate("wrong1")
	svc.Validate("wrong2")
	if svc.Validate("wrong3") {
		t.Error("should be locked after 3 attempts")
	}
}
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `go test ./services/... -v`
Expected: FAIL - undefined functions

- [ ] **Step 3: Implement auth service**

```go
package services

import (
	"crypto/subtle"
	"sync"
	"time"
)

type AuthService struct {
	password     string
	maxAttempts  int
	attempts     map[string]int
	mu           sync.Mutex
	lockoutUntil time.Time
}

func NewAuthService(password string, maxAttempts int) *AuthService {
	return &AuthService{
		password:    password,
		maxAttempts: maxAttempts,
		attempts:    make(map[string]int),
	}
}

func (s *AuthService) Validate(input string) bool {
	// If no password configured, allow all
	if s.password == "" {
		return true
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	// Check lockout
	if time.Now().Before(s.lockoutUntil) {
		return false
	}

	// Constant-time comparison
	if subtle.ConstantTimeCompare([]byte(input), []byte(s.password)) == 1 {
		// Reset attempts on success
		delete(s.attempts, "default")
		return true
	}

	// Record failed attempt
	s.attempts["default"]++
	if s.attempts["default"] >= s.maxAttempts {
		s.lockoutUntil = time.Now().Add(5 * time.Minute)
	}

	return false
}

func (s *AuthService) IsLocked() bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	return time.Now().Before(s.lockoutUntil)
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `go test ./services/... -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add services/auth.go && git commit -m "feat: add auth service with password validation and lockout"
```

---

## Task 5: Handlers - Config

**Files:**
- Create: `handlers/config.go`

- [ ] **Step 1: Write test for config handlers**

```go
package handlers

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestConfigHandler_GetConfig(t *testing.T) {
	r, _ := http.NewRequest("GET", "/api/config", nil)
	w := httptest.NewRecorder()

	handler := NewConfigHandler()
	handler.GetConfig(w, r)

	if w.Code != http.StatusOK {
		t.Errorf("expected status 200, got %d", w.Code)
	}

	var resp ConfigResponse
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("failed to parse response: %v", err)
	}
}

func TestConfigHandler_UpdateConfig(t *testing.T) {
	body := `{"port":9090,"upload_path":"/tmp","password":"test"}`
	r, _ := http.NewRequest("POST", "/api/config", strings.NewReader(body))
	r.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	handler := NewConfigHandler()
	handler.UpdateConfig(w, r)

	if w.Code != http.StatusOK {
		t.Errorf("expected status 200, got %d", w.Code)
	}
}
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `go test ./handlers/... -v`
Expected: FAIL - undefined types/functions

- [ ] **Step 3: Implement config handler**

```go
package handlers

import (
	"net/http"
	"sync"

	"github.com/gin-gonic/gin"
)

type Config struct {
	Port       int      `json:"port"`
	UploadPath string   `json:"upload_path"`
	Password   string   `json:"password"`
	IPs        []string `json:"ips"`
	SelectedIP string   `json:"selected_ip"`
}

type ConfigResponse struct {
	Port       int      `json:"port"`
	UploadPath string   `json:"upload_path"`
	Password   string   `json:"password"`
	IPs        []string `json:"ips"`
	SelectedIP string   `json:"selected_ip"`
}

type ConfigHandler struct {
	config  *Config
	mu      sync.RWMutex
}

func NewConfigHandler() *ConfigHandler {
	return &ConfigHandler{
		config: &Config{
			Port:       8080,
			UploadPath: "./uploads",
			Password:   "",
			IPs:        []string{},
			SelectedIP: "",
		},
	}
}

func (h *ConfigHandler) GetConfig(c *gin.Context) {
	h.mu.RLock()
	defer h.mu.RUnlock()

	c.JSON(http.StatusOK, ConfigResponse{
		Port:       h.config.Port,
		UploadPath: h.config.UploadPath,
		Password:   h.config.Password,
		IPs:        h.config.IPs,
		SelectedIP: h.config.SelectedIP,
	})
}

func (h *ConfigHandler) UpdateConfig(c *gin.Context) {
	var req Config
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	h.mu.Lock()
	defer h.mu.Unlock()

	h.config.Port = req.Port
	h.config.UploadPath = req.UploadPath
	h.config.Password = req.Password
	h.config.SelectedIP = req.SelectedIP

	c.JSON(http.StatusOK, gin.H{"message": "config updated"})
}

func (h *ConfigHandler) GetConfigCopy() *Config {
	h.mu.RLock()
	defer h.mu.RUnlock()
	return &Config{
		Port:       h.config.Port,
		UploadPath: h.config.UploadPath,
		Password:   h.config.Password,
		IPs:        h.config.IPs,
		SelectedIP: h.config.SelectedIP,
	}
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `go test ./handlers/... -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add handlers/config.go && git commit -m "feat: add config handler for service settings"
```

---

## Task 6: Handlers - File (Upload/Download/List)

**Files:**
- Create: `handlers/file.go`

- [ ] **Step 1: Write test for file handlers**

```go
package handlers

import (
	"io"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestFileHandler_UploadDownload(t *testing.T) {
	// Setup
	handler := NewFileHandler("./test_uploads")

	// Create test file
	body := &strings.Builder{}
	writer := multipart.NewWriter(body)
	part, _ := writer.CreateFormFile("file", "test.txt")
	io.WriteString(part, "hello world")
	writer.Close()

	r, _ := http.NewRequest("POST", "/api/upload", strings.NewReader(body.String()))
	r.Header.Set("Content-Type", writer.FormDataContentType())
	w := httptest.NewRecorder()

	handler.Upload(w, r)

	if w.Code != http.StatusOK {
		t.Errorf("expected status 200, got %d", w.Code)
	}
}

func TestFileHandler_ListFiles(t *testing.T) {
	r, _ := http.NewRequest("GET", "/api/files", nil)
	w := httptest.NewRecorder()

	handler := NewFileHandler(".")
	handler.ListFiles(w, r)

	if w.Code != http.StatusOK {
		t.Errorf("expected status 200, got %d", w.Code)
	}
}
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `go test ./handlers/... -v -run TestFile`
Expected: FAIL

- [ ] **Step 3: Implement file handler**

```go
package handlers

import (
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"sync"

	"github.com/gin-gonic/gin"
	"lanflow/models"
)

type FileHandler struct {
	uploadPath string
	recordStore *models.RecordStore
	mu         sync.RWMutex
}

func NewFileHandler(uploadPath string) *FileHandler {
	// Ensure upload directory exists
	os.MkdirAll(uploadPath, 0755)
	return &FileHandler{
		uploadPath:  uploadPath,
		recordStore: models.NewRecordStore(),
	}
}

func (h *FileHandler) Upload(c *gin.Context) {
	file, header, err := c.Request.FormFile("file")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "no file uploaded"})
		return
	}
	defer file.Close()

	// Create file
	dst, err := os.Create(filepath.Join(h.uploadPath, header.Filename))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	defer dst.Close()

	// Copy with size limit (10GB max)
	const maxSize int64 = 10 * 1024 * 1024 * 1024
	written, err := io.Copy(dst, io.LimitReader(file, maxSize))
	if err != nil {
		os.Remove(dst.Name())
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	// Record transfer
	h.recordStore.Add(&models.TransferRecord{
		Filename: header.Filename,
		Size:     written,
		Type:     "upload",
		FromIP:   c.ClientIP(),
	})

	c.JSON(http.StatusOK, gin.H{
		"filename": header.Filename,
		"size":     written,
	})
}

func (h *FileHandler) Download(c *gin.Context) {
	filename := c.Param("filename")
	filepath := filepath.Join(h.uploadPath, filename)

	if _, err := os.Stat(filepath); os.IsNotExist(err) {
		c.JSON(http.StatusNotFound, gin.H{"error": "file not found"})
		return
	}

	// Record download
	h.recordStore.Add(&models.TransferRecord{
		Filename: filename,
		Size:     0,
		Type:     "download",
		FromIP:   c.ClientIP(),
	})

	c.File(filepath)
}

func (h *FileHandler) ListFiles(c *gin.Context) {
	var files []map[string]interface{}

	entries, err := os.ReadDir(h.uploadPath)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	for _, entry := range entries {
		if entry.IsDir() {
			continue
		}
		info, _ := entry.Info()
		files = append(files, map[string]interface{}{
			"name": entry.Name(),
			"size": info.Size(),
		})
	}

	records := h.recordStore.GetAll()

	c.JSON(http.StatusOK, gin.H{
		"files":   files,
		"records": records,
	})
}

func (h *FileHandler) DeleteRecord(c *gin.Context) {
	id := c.Param("id")
	h.recordStore.Remove(id)
	c.JSON(http.StatusOK, gin.H{"message": "record deleted"})
}

func (h *FileHandler) ClearRecords(c *gin.Context) {
	h.recordStore.Clear()
	c.JSON(http.StatusOK, gin.H{"message": "records cleared"})
}

func (h *FileHandler) OpenFolder(c *gin.Context) {
	// On Windows, open the folder in Explorer
	folder := h.uploadPath
	cmd := fmt.Sprintf("explorer /select,%s", folder)
	os.system(cmd) // For demo - in real implementation use exec.LookPath
	c.JSON(http.StatusOK, gin.H{"message": "opening folder"})
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `go test ./handlers/... -v -run TestFile`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add handlers/file.go && git commit -m "feat: add file upload/download/list handlers"
```

---

## Task 7: Handlers - Message + WebSocket

**Files:**
- Create: `handlers/message.go`

- [ ] **Step 1: Write test for message handler**

```go
package handlers

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestMessageHandler_SendText(t *testing.T) {
	body := `{"content":"hello"}`
	r, _ := http.NewRequest("POST", "/api/message", strings.NewReader(body))
	r.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()

	handler := NewMessageHandler()
	handler.SendText(w, r)

	if w.Code != http.StatusOK {
		t.Errorf("expected status 200, got %d", w.Code)
	}
}
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `go test ./handlers/... -v -run TestMessage`
Expected: FAIL

- [ ] **Step 3: Implement message handler with WebSocket**

```go
package handlers

import (
	"encoding/json"
	"log"
	"net/http"
	"sync"

	"github.com/gin-gonic/gin"
	"github.com/gorilla/websocket"
)

var upgrader = websocket.Upgrader{
	CheckOrigin: func(r *http.Request) bool {
		return true // Allow all origins for LAN usage
	},
}

type MessageHandler struct {
	clients    map[*websocket.Conn]bool
	broadcast  chan Message
	register   chan *websocket.Conn
	unregister chan *websocket.Conn
	mu         sync.RWMutex
}

type Message struct {
	Type    string `json:"type"`
	Content string `json:"content"`
	FromIP  string `json:"from_ip"`
}

func NewMessageHandler() *MessageHandler {
	h := &MessageHandler{
		clients:    make(map[*websocket.Conn]bool),
		broadcast:  make(chan Message),
		register:   make(chan *websocket.Conn),
		unregister: make(chan *websocket.Conn),
	}
	go h.run()
	return h
}

func (h *MessageHandler) run() {
	for {
		select {
		case conn := <-h.register:
			h.mu.Lock()
			h.clients[conn] = true
			h.mu.Unlock()
		case conn := <-h.unregister:
			h.mu.Lock()
			delete(h.clients, conn)
			h.mu.Unlock()
		case message := <-h.broadcast:
			h.mu.RLock()
			for conn := range h.clients {
				data, _ := json.Marshal(message)
				if err := conn.WriteMessage(websocket.TextMessage, data); err != nil {
					conn.Close()
				}
			}
			h.mu.RUnlock()
		}
	}
}

func (h *MessageHandler) SendText(c *gin.Context) {
	var req struct {
		Content string `json:"content"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	message := Message{
		Type:    "text",
		Content: req.Content,
		FromIP:  c.ClientIP(),
	}

	h.broadcast <- message
	c.JSON(http.StatusOK, gin.H{"message": "sent"})
}

func (h *MessageHandler) WebSocket(c *gin.Context) {
	conn, err := upgrader.Upgrade(c.Writer, c.Request, nil)
	if err != nil {
		log.Printf("websocket upgrade error: %v", err)
		return
	}

	h.register <- conn
	defer func() {
		h.unregister <- conn
		conn.Close()
	}()

	for {
		_, _, err := conn.ReadMessage()
		if err != nil {
			break
		}
	}
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `go test ./handlers/... -v -run TestMessage`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add handlers/message.go && git commit -m "feat: add message handler with WebSocket support"
```

---

## Task 8: Main Server Setup

**Files:**
- Modify: `main.go`

- [ ] **Step 1: Write main.go with complete server setup**

```go
package main

import (
	"fmt"
	"log"
	"net/http"
	"os"

	"github.com/gin-gonic/gin"
	"lanflow/handlers"
	"lanflow/utils"
)

func main() {
	// Get available IPs
	ips, err := utils.GetLocalIPs()
	if err != nil {
		log.Fatalf("Failed to get local IPs: %v", err)
	}

	var ipList []string
	var defaultIP string
	for _, info := range ips {
		ipList = append(ipList, info.IP)
		if defaultIP == "" {
			defaultIP = info.IP
		}
	}

	// Initialize handlers
	fileHandler := handlers.NewFileHandler("./uploads")
	configHandler := handlers.NewConfigHandler()
	configHandler.UpdateConfig(&http.Request{}) // Initialize with IPs
	messageHandler := handlers.NewMessageHandler()

	// Setup Gin
	gin.SetMode(gin.ReleaseMode)
	r := gin.Default()

	// CORS for LAN access
	r.Use(func(c *gin.Context) {
		c.Header("Access-Control-Allow-Origin", "*")
		c.Header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
		c.Header("Access-Control-Allow-Headers", "Content-Type, Authorization")
		if c.Request.Method == "OPTIONS" {
			c.AbortWithStatus(204)
			return
		}
		c.Next()
	})

	// Serve static files
	r.Static("/static", "./static")
	r.GET("/", func(c *gin.Context) {
		c.File("./static/index.html")
	})

	// API routes
	api := r.Group("/api")
	{
		// File operations
		api.POST("/upload", fileHandler.Upload)
		api.GET("/download/:filename", fileHandler.Download)
		api.GET("/files", fileHandler.ListFiles)
		api.DELETE("/records/:id", fileHandler.DeleteRecord)
		api.DELETE("/records", fileHandler.ClearRecords)

		// Message
		api.POST("/message", messageHandler.SendText)

		// Config
		api.GET("/config", configHandler.GetConfig)
		api.POST("/config", configHandler.UpdateConfig)

		// WebSocket
		api.GET("/ws", messageHandler.WebSocket)
	}

	// Get port from env or default
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}

	fmt.Printf("LanFlow server starting...\n")
	fmt.Printf("Local IPs: %v\n", ipList)
	fmt.Printf("Access: http://%s:%s\n", defaultIP, port)

	if err := r.Run(fmt.Sprintf(":%s", port)); err != nil {
		log.Fatalf("Failed to start server: %v", err)
	}
}
```

- [ ] **Step 2: Test compilation**

Run: `go build -o lanflow.exe .`
Expected: Build succeeds, lanflow.exe created

- [ ] **Step 3: Commit**

```bash
git add main.go && git commit -m "feat: wire up main server with all handlers"
```

---

## Task 9: Frontend - HTML

**Files:**
- Create: `static/index.html`

- [ ] **Step 1: Create index.html**

```html
<!DOCTYPE html>
<html lang="zh-CN">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>LanFlow - 局域网文件传输</title>
    <link rel="stylesheet" href="/static/style.css">
</head>
<body>
    <div class="container">
        <!-- Header -->
        <header class="header">
            <h1 class="title">分享列表</h1>
            <div class="header-actions">
                <button id="btn-text" class="btn btn-icon" title="发送文本">
                    <span class="icon">💬</span>
                </button>
                <button id="btn-settings" class="btn btn-icon" title="设置">
                    <span class="icon">⚙️</span>
                </button>
            </div>
        </header>

        <!-- Drop Zone -->
        <div id="drop-zone" class="drop-zone">
            <div class="drop-zone-content">
                <span class="drop-icon">📁</span>
                <p class="drop-text">拖拽文件到此处或点击选择文件进行传输~</p>
            </div>
            <input type="file" id="file-input" multiple hidden>
        </div>

        <!-- File List -->
        <div id="file-list" class="file-list"></div>

        <!-- Status Bar -->
        <footer class="status-bar">
            <span id="local-ip" class="local-ip"></span>
            <button id="btn-clear" class="btn btn-text">清空列表</button>
        </footer>
    </div>

    <!-- Text Message Modal -->
    <div id="modal-text" class="modal hidden">
        <div class="modal-content">
            <div class="modal-header">
                <h2>发送文本消息</h2>
                <button class="btn-close" data-modal="modal-text">&times;</button>
            </div>
            <div class="modal-body">
                <textarea id="text-content" class="textarea" placeholder="输入文本内容..."></textarea>
            </div>
            <div class="modal-footer">
                <button class="btn btn-secondary" data-modal="modal-text">取消</button>
                <button id="btn-send-text" class="btn btn-primary">发送</button>
            </div>
        </div>
    </div>

    <!-- Settings Modal -->
    <div id="modal-settings" class="modal hidden">
        <div class="modal-content">
            <div class="modal-header">
                <h2>服务设置</h2>
                <button class="btn-close" data-modal="modal-settings">&times;</button>
            </div>
            <div class="modal-body">
                <div class="form-group">
                    <label>服务端口</label>
                    <input type="number" id="config-port" class="input" value="8080">
                </div>
                <div class="form-group">
                    <label>存储路径</label>
                    <input type="text" id="config-path" class="input" value="./uploads">
                </div>
                <div class="form-group">
                    <label>访问密码</label>
                    <input type="password" id="config-password" class="input" placeholder="留空则无需密码">
                </div>
                <div class="form-group">
                    <label>选择网卡</label>
                    <select id="config-ip" class="select"></select>
                </div>
            </div>
            <div class="modal-footer">
                <button class="btn btn-secondary" data-modal="modal-settings">取消</button>
                <button id="btn-save-config" class="btn btn-primary">保存</button>
            </div>
        </div>
    </div>

    <!-- Toast -->
    <div id="toast" class="toast hidden"></div>

    <script src="/static/app.js"></script>
</body>
</html>
```

- [ ] **Step 2: Commit**

```bash
git add static/index.html && git commit -m "feat: create main HTML page"
```

---

## Task 10: Frontend - CSS

**Files:**
- Create: `static/style.css`

- [ ] **Step 1: Create style.css**

```css
/* CSS Reset & Variables */
* {
    margin: 0;
    padding: 0;
    box-sizing: border-box;
}

:root {
    --bg-color: #FFFFFF;
    --border-color: #E5E5E5;
    --primary-color: #4A90D9;
    --primary-hover: #3A7BC8;
    --text-primary: #333333;
    --text-secondary: #888888;
    --btn-bg: #F5F5F5;
    --drop-border: #4A90D9;
    --drop-bg: #F8FBFF;
}

body {
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    background: var(--bg-color);
    color: var(--text-primary);
    line-height: 1.5;
    min-height: 100vh;
}

.container {
    max-width: 800px;
    margin: 0 auto;
    padding: 20px;
    min-height: 100vh;
    display: flex;
    flex-direction: column;
}

/* Header */
.header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 10px 0;
    border-bottom: 1px solid var(--border-color);
}

.title {
    font-size: 20px;
    font-weight: 600;
}

.header-actions {
    display: flex;
    gap: 8px;
}

/* Buttons */
.btn {
    border: none;
    background: var(--btn-bg);
    padding: 8px 16px;
    border-radius: 6px;
    cursor: pointer;
    font-size: 14px;
    transition: background 0.2s;
}

.btn:hover {
    background: #E8E8E8;
}

.btn-primary {
    background: var(--primary-color);
    color: white;
}

.btn-primary:hover {
    background: var(--primary-hover);
}

.btn-secondary {
    background: var(--btn-bg);
}

.btn-icon {
    padding: 8px 12px;
}

.icon {
    font-size: 18px;
}

/* Drop Zone */
.drop-zone {
    margin: 20px 0;
    border: 2px dashed var(--drop-border);
    border-radius: 12px;
    padding: 60px 20px;
    text-align: center;
    cursor: pointer;
    transition: all 0.2s;
    background: var(--drop-bg);
}

.drop-zone:hover,
.drop-zone.dragover {
    border-color: var(--primary-color);
    background: #EEF6FF;
}

.drop-zone-content {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
}

.drop-icon {
    font-size: 48px;
}

.drop-text {
    color: var(--text-secondary);
    font-size: 14px;
}

/* File List */
.file-list {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 8px;
}

.file-item {
    display: flex;
    align-items: center;
    padding: 12px 16px;
    background: var(--btn-bg);
    border-radius: 8px;
    gap: 12px;
}

.file-icon {
    font-size: 24px;
}

.file-name {
    flex: 1;
    font-size: 14px;
    word-break: break-all;
}

.file-actions {
    display: flex;
    gap: 8px;
}

.file-actions .btn {
    padding: 4px 8px;
    font-size: 12px;
}

/* Status Bar */
.status-bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 16px 0;
    border-top: 1px solid var(--border-color);
    margin-top: auto;
}

.local-ip {
    color: var(--text-secondary);
    font-size: 13px;
}

/* Modal */
.modal {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.5);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 1000;
}

.modal.hidden {
    display: none;
}

.modal-content {
    background: white;
    border-radius: 12px;
    width: 90%;
    max-width: 400px;
    overflow: hidden;
}

.modal-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 16px 20px;
    border-bottom: 1px solid var(--border-color);
}

.modal-header h2 {
    font-size: 16px;
}

.btn-close {
    background: none;
    border: none;
    font-size: 24px;
    cursor: pointer;
    color: var(--text-secondary);
}

.modal-body {
    padding: 20px;
}

.modal-footer {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    padding: 16px 20px;
    border-top: 1px solid var(--border-color);
}

/* Form Elements */
.form-group {
    margin-bottom: 16px;
}

.form-group:last-child {
    margin-bottom: 0;
}

.form-group label {
    display: block;
    margin-bottom: 6px;
    font-size: 14px;
    color: var(--text-secondary);
}

.input,
.select,
.textarea {
    width: 100%;
    padding: 10px 12px;
    border: 1px solid var(--border-color);
    border-radius: 6px;
    font-size: 14px;
    font-family: inherit;
}

.input:focus,
.select:focus,
.textarea:focus {
    outline: none;
    border-color: var(--primary-color);
}

.textarea {
    min-height: 120px;
    resize: vertical;
}

/* Toast */
.toast {
    position: fixed;
    bottom: 30px;
    left: 50%;
    transform: translateX(-50%);
    background: #333;
    color: white;
    padding: 12px 24px;
    border-radius: 8px;
    font-size: 14px;
    z-index: 2000;
    animation: fadeIn 0.3s;
}

.toast.hidden {
    display: none;
}

@keyframes fadeIn {
    from { opacity: 0; transform: translateX(-50%) translateY(10px); }
    to { opacity: 1; transform: translateX(-50%) translateY(0); }
}

/* Responsive */
@media (max-width: 600px) {
    .container {
        padding: 16px;
    }

    .drop-zone {
        padding: 40px 20px;
    }

    .file-item {
        flex-wrap: wrap;
    }

    .file-name {
        width: 100%;
        order: 1;
    }

    .file-actions {
        order: 2;
        width: 100%;
        justify-content: flex-end;
        margin-top: 8px;
    }
}
```

- [ ] **Step 2: Commit**

```bash
git add static/style.css && git commit -m "feat: create CSS styles with blue theme"
```

---

## Task 11: Frontend - JavaScript

**Files:**
- Create: `static/app.js`

- [ ] **Step 1: Create app.js**

```javascript
// State
let ws = null;
let localIP = '';

// DOM Elements
const dropZone = document.getElementById('drop-zone');
const fileInput = document.getElementById('file-input');
const fileList = document.getElementById('file-list');
const localIPEl = document.getElementById('local-ip');
const toast = document.getElementById('toast');

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    initDropZone();
    initModals();
    initWebSocket();
    loadFiles();
});

// Drop Zone
function initDropZone() {
    dropZone.addEventListener('click', () => fileInput.click());

    dropZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropZone.classList.add('dragover');
    });

    dropZone.addEventListener('dragleave', () => {
        dropZone.classList.remove('dragover');
    });

    dropZone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropZone.classList.remove('dragover');
        handleFiles(e.dataTransfer.files);
    });

    fileInput.addEventListener('change', () => {
        handleFiles(fileInput.files);
        fileInput.value = '';
    });
}

function handleFiles(files) {
    Array.from(files).forEach(uploadFile);
}

async function uploadFile(file) {
    const formData = new FormData();
    formData.append('file', file);

    try {
        const resp = await fetch('/api/upload', {
            method: 'POST',
            body: formData
        });

        if (resp.ok) {
            showToast(`上传成功: ${file.name}`);
            loadFiles();
        } else {
            const err = await resp.json();
            showToast(`上传失败: ${err.error}`, true);
        }
    } catch (e) {
        showToast(`上传失败: ${e.message}`, true);
    }
}

// File List
async function loadFiles() {
    try {
        const resp = await fetch('/api/files');
        const data = await resp.json();
        renderFileList(data);
    } catch (e) {
        showToast('加载文件列表失败', true);
    }
}

function renderFileList(data) {
    fileList.innerHTML = '';

    // Render records (file transfer history)
    (data.records || []).forEach(record => {
        const item = document.createElement('div');
        item.className = 'file-item';
        item.innerHTML = `
            <span class="file-icon">${getFileIcon(record.type)}</span>
            <span class="file-name">${escapeHtml(record.filename)} - ${record.type}</span>
            <div class="file-actions">
                <button class="btn" onclick="copyLink('${record.filename}')" title="复制链接">🔗</button>
                <button class="btn" onclick="openFolder()" title="打开文件夹">📂</button>
                <button class="btn" onclick="deleteRecord('${record.id}')" title="删除">🗑️</button>
            </div>
        `;
        fileList.appendChild(item);
    });
}

function getFileIcon(type) {
    switch(type) {
        case 'upload': return '📤';
        case 'download': return '📥';
        case 'text': return '💬';
        default: return '📄';
    }
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// Actions
async function copyLink(filename) {
    const url = `${window.location.origin}/api/download/${encodeURIComponent(filename)}`;
    await navigator.clipboard.writeText(url);
    showToast('链接已复制');
}

function openFolder() {
    // In browser we can't directly open folder, show message
    showToast('请手动打开文件管理器访问上传目录');
}

async function deleteRecord(id) {
    try {
        await fetch(`/api/records/${id}`, { method: 'DELETE' });
        loadFiles();
    } catch (e) {
        showToast('删除失败', true);
    }
}

document.getElementById('btn-clear').addEventListener('click', async () => {
    try {
        await fetch('/api/records', { method: 'DELETE' });
        loadFiles();
    } catch (e) {
        showToast('清空失败', true);
    }
});

// Modals
function initModals() {
    // Open modal buttons
    document.getElementById('btn-text').addEventListener('click', () => openModal('modal-text'));
    document.getElementById('btn-settings').addEventListener('click', () => {
        loadConfig();
        openModal('modal-settings');
    });

    // Close modal buttons
    document.querySelectorAll('[data-modal]').forEach(btn => {
        btn.addEventListener('click', () => closeModal(btn.dataset.modal));
    });

    // Close on backdrop click
    document.querySelectorAll('.modal').forEach(modal => {
        modal.addEventListener('click', (e) => {
            if (e.target === modal) closeModal(modal.id);
        });
    });

    // Send text
    document.getElementById('btn-send-text').addEventListener('click', sendTextMessage);

    // Save config
    document.getElementById('btn-save-config').addEventListener('click', saveConfig);
}

function openModal(id) {
    document.getElementById(id).classList.remove('hidden');
}

function closeModal(id) {
    document.getElementById(id).classList.add('hidden');
}

// Text Message
async function sendTextMessage() {
    const content = document.getElementById('text-content').value.trim();
    if (!content) return;

    try {
        await fetch('/api/message', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ content })
        });
        document.getElementById('text-content').value = '';
        closeModal('modal-text');
        showToast('消息已发送');
    } catch (e) {
        showToast('发送失败', true);
    }
}

// Config
async function loadConfig() {
    try {
        const resp = await fetch('/api/config');
        const data = await resp.json();

        document.getElementById('config-port').value = data.port || 8080;
        document.getElementById('config-path').value = data.upload_path || './uploads';
        document.getElementById('config-password').value = data.password || '';

        const select = document.getElementById('config-ip');
        select.innerHTML = '';
        (data.ips || []).forEach(ip => {
            const opt = document.createElement('option');
            opt.value = ip;
            opt.textContent = ip;
            if (ip === data.selected_ip) opt.selected = true;
            select.appendChild(opt);
        });

        localIP = data.selected_ip || (data.ips && data.ips[0]) || '';
        localIPEl.textContent = localIP;
    } catch (e) {
        console.error('Failed to load config', e);
    }
}

async function saveConfig() {
    const config = {
        port: parseInt(document.getElementById('config-port').value),
        upload_path: document.getElementById('config-path').value,
        password: document.getElementById('config-password').value,
        selected_ip: document.getElementById('config-ip').value
    };

    try {
        await fetch('/api/config', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(config)
        });
        closeModal('modal-settings');
        showToast('设置已保存');
        localIP = config.selected_ip;
        localIPEl.textContent = localIP;
    } catch (e) {
        showToast('保存失败', true);
    }
}

// WebSocket
function initWebSocket() {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsURL = `${protocol}//${window.location.host}/api/ws`;

    ws = new WebSocket(wsURL);

    ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        if (msg.type === 'text') {
            showToast(`收到消息: ${msg.content}`);
            // Could render in a message list here
        }
    };

    ws.onclose = () => {
        // Reconnect after 3 seconds
        setTimeout(initWebSocket, 3000);
    };

    ws.onerror = () => {
        ws.close();
    };
}

// Toast
function showToast(message, isError = false) {
    toast.textContent = message;
    toast.className = 'toast';
    if (isError) toast.style.background = '#E53935';
    setTimeout(() => toast.classList.add('hidden'), 3000);
}
```

- [ ] **Step 2: Commit**

```bash
git add static/app.js && git commit -m "feat: create frontend JavaScript"
```

---

## Task 12: Integration Test

**Files:**
- Create: `integration_test.sh` (or verify manually)

- [ ] **Step 1: Start server**

Run: `go run main.go &`
Expected: Server starts

- [ ] **Step 2: Test API endpoints**

```bash
curl http://localhost:8080/api/config
curl http://localhost:8080/api/files
```

- [ ] **Step 3: Verify static file serving**

Open browser to http://localhost:8080

- [ ] **Step 4: Test file upload**

```bash
echo "test content" > /tmp/test.txt
curl -F "file=@/tmp/test.txt" http://localhost:8080/api/upload
```

- [ ] **Step 5: Commit**

```bash
git add integration_test.md && git commit -m "docs: add integration test guide"
```

---

## Task 13: Build & Release

**Files:**
- Create: `build.bat`

- [ ] **Step 1: Create build script**

```batch
@echo off
set VERSION=1.0.0
set OUTPUT=lanflow.exe

echo Building LanFlow v%sVERSION%...
go build -ldflags "-X main.version=%VERSION%" -o %OUTPUT% .

echo Build complete: %OUTPUT%
```

- [ ] **Step 2: Build release**

Run: `./build.bat`
Expected: `lanflow.exe` created

- [ ] **Step 3: Test executable**

Run: `./lanflow.exe`
Expected: Server starts, shows local IPs

- [ ] **Step 4: Commit**

```bash
git add build.bat && git commit -m "chore: add build script"
```

---

## Summary

| Task | Description |
|------|-------------|
| 1 | Project initialization, Go module, basic server |
| 2 | TransferRecord model and RecordStore |
| 3 | Network utilities for IP detection |
| 4 | Auth service with password validation |
| 5 | Config handler |
| 6 | File handlers (upload, download, list) |
| 7 | Message handler with WebSocket |
| 8 | Main server wiring |
| 9 | Frontend HTML |
| 10 | Frontend CSS |
| 11 | Frontend JavaScript |
| 12 | Integration testing |
| 13 | Build & release |
