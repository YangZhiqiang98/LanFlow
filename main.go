package main

import (
	"embed"
	"fmt"
	"io/fs"
	"log"
	"net/http"
	"os"
	"strings"

	"github.com/gin-gonic/gin"
	"lanflow/handlers"
	"lanflow/utils"
)

// 嵌入前端构建产物（web/dist 由 `cd web && npm run build` 生成）。
// all: 前缀确保以下划线/点开头的文件也被嵌入；
// 产物目录缺失或为空时此处编译期报错（FR-R7-5），构建前端是 go build 的前置步骤。
//
//go:embed all:web/dist
var staticFiles embed.FS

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
	configHandler := handlers.NewConfigHandler()
	configHandler.SetIPs(ipList)

	messageHandler := handlers.NewMessageHandler(configHandler)
	configHandler.SetMessageHandler(messageHandler)
	fileHandler := handlers.NewFileHandler("./uploads", messageHandler, configHandler)
	messageHandler.SetRecordStore(fileHandler.GetRecordStore())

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

	// Static file server: 取根目录一次，避免每请求重复 Sub
	dist, err := fs.Sub(staticFiles, "web/dist")
	if err != nil {
		log.Fatalf("Failed to locate embedded web/dist: %v", err)
	}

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

		// Service control
		api.GET("/service/status", configHandler.ServiceStatus)
		api.POST("/service/toggle", configHandler.ServiceToggle)

		// Auth
		api.POST("/auth", configHandler.Auth)

		// WebSocket
		api.GET("/ws", messageHandler.WebSocket)
	}

	// 未匹配路由：/api/* 返回 JSON 404；其余交给静态文件服务（"/" 由
	// http.FileServer 自动返回 index.html，带哈希资源的 MIME 由 Go mime 库处理）。
	// 无前端路由，未知静态路径一律 404，不做 history fallback。
	r.NoRoute(func(c *gin.Context) {
		p := c.Request.URL.Path
		if strings.HasPrefix(p, "/api/") {
			c.JSON(http.StatusNotFound, gin.H{"error": "not found"})
			return
		}
		if p != "/" && strings.HasSuffix(p, "/") {
			// 目录请求不开放列表（不引入新攻击面）
			c.String(http.StatusNotFound, "404 page not found")
			return
		}
		http.FileServer(http.FS(dist)).ServeHTTP(c.Writer, c.Request)
	})

	// Get port from env or default
	port := os.Getenv("PORT")
	if port == "" {
		port = "14305"
	}
	certFile := os.Getenv("TLS_CERT_FILE")
	keyFile := os.Getenv("TLS_KEY_FILE")
	if (certFile == "") != (keyFile == "") {
		log.Fatal("TLS_CERT_FILE and TLS_KEY_FILE must be set together")
	}

	fmt.Printf("LanFlow server starting...\n")
	fmt.Printf("Local IPs: %v\n", ipList)
	if certFile != "" {
		fmt.Printf("Access: https://%s:%s\n", defaultIP, port)
		if err := r.RunTLS(fmt.Sprintf(":%s", port), certFile, keyFile); err != nil {
			log.Fatalf("Failed to start HTTPS server: %v", err)
		}
		return
	}

	fmt.Printf("Access: http://%s:%s\n", defaultIP, port)
	if err := r.Run(fmt.Sprintf(":%s", port)); err != nil {
		log.Fatalf("Failed to start server: %v", err)
	}
}
