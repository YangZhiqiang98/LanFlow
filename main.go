package main

import (
	"embed"
	"fmt"
	"log"
	"os"

	"github.com/gin-gonic/gin"
	"lanflow/handlers"
	"lanflow/utils"
)

//go:embed static/*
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

	// Serve static files (embedded)
	r.GET("/static/*filepath", func(c *gin.Context) {
		fp := c.Param("filepath")
		// Remove leading slash for embed.FS
		if len(fp) > 0 && fp[0] == '/' {
			fp = fp[1:]
		}
		content, err := staticFiles.ReadFile("static/" + fp)
		if err != nil {
			c.String(404, "File not found")
			return
		}
		// Set content type based on extension
		contentType := "text/plain"
		if len(fp) > 0 {
			switch {
			case len(fp) >= 5 && fp[len(fp)-5:] == ".html":
				contentType = "text/html"
			case len(fp) >= 4 && fp[len(fp)-4:] == ".css":
				contentType = "text/css"
			case len(fp) >= 3 && fp[len(fp)-3:] == ".js":
				contentType = "application/javascript"
			}
		}
		c.Data(200, contentType, content)
	})

	// Handle root path - serve index.html
	r.GET("/", func(c *gin.Context) {
		content, err := staticFiles.ReadFile("static/index.html")
		if err != nil {
			c.String(404, "index.html not found")
			return
		}
		c.Data(200, "text/html", content)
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

		// Service control
		api.GET("/service/status", configHandler.ServiceStatus)
		api.POST("/service/toggle", configHandler.ServiceToggle)

		// Auth
		api.POST("/auth", configHandler.Auth)

		// WebSocket
		api.GET("/ws", messageHandler.WebSocket)
	}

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
