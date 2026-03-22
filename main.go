package main

import (
	"fmt"
	"log"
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
	configHandler := handlers.NewConfigHandler()
	configHandler.SetIPs(ipList)

	messageHandler := handlers.NewMessageHandler(configHandler)
	configHandler.SetMessageHandler(messageHandler)
	fileHandler := handlers.NewFileHandler("./uploads", messageHandler, configHandler)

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

	fmt.Printf("LanFlow server starting...\n")
	fmt.Printf("Local IPs: %v\n", ipList)
	fmt.Printf("Access: http://%s:%s\n", defaultIP, port)

	if err := r.Run(fmt.Sprintf(":%s", port)); err != nil {
		log.Fatalf("Failed to start server: %v", err)
	}
}
