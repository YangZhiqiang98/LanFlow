package handlers

import (
	"crypto/subtle"
	"net"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
)

type Config struct {
	Port        int      `json:"port"`
	UploadPath string   `json:"upload_path"`
	Password   string   `json:"password"`
	IPs        []string `json:"ips"`
	SelectedIP string   `json:"selected_ip"`
	ServiceOn  bool     `json:"service_on"`
}

type ConfigHandler struct {
	config    *Config
	msgHandler *MessageHandler
	mu        sync.RWMutex
}

func NewConfigHandler() *ConfigHandler {
	return &ConfigHandler{
		config: &Config{
			Port:       14305,
			UploadPath: "./uploads",
			Password:   "",
			IPs:        []string{},
			SelectedIP: "",
			ServiceOn:  false,
		},
	}
}

// SetIPs sets the available network IPs (filters out virtual adapters)
func (h *ConfigHandler) SetIPs(ips []string) {
	h.mu.Lock()
	defer h.mu.Unlock()
	h.config.IPs = FilterPrivateIPs(ips)
	if h.config.SelectedIP == "" && len(h.config.IPs) > 0 {
		h.config.SelectedIP = h.config.IPs[0]
	}
}

// getClientIP extracts the actual client IP from RemoteAddr
func getClientIP(c *gin.Context) string {
	addr := c.Request.RemoteAddr
	// Remove port if present
	if host, _, err := net.SplitHostPort(addr); err == nil {
		addr = host
	}
	return addr
}

func (h *ConfigHandler) GetConfig(c *gin.Context) {
	h.mu.RLock()
	defer h.mu.RUnlock()

	// Check if request is from the same machine by comparing client IP with server IPs
	clientIP := getClientIP(c)
	isAllowed := false

	// Client must match one of the server's IPs exactly
	for _, ip := range h.config.IPs {
		if ip == clientIP {
			isAllowed = true
			break
		}
	}

	// Also check if client is localhost (for same-machine access via localhost)
	if clientIP == "127.0.0.1" || clientIP == "::1" || clientIP == "localhost" {
		isAllowed = true
	}

	c.JSON(http.StatusOK, gin.H{
		"port":         h.config.Port,
		"upload_path":  h.config.UploadPath,
		"password":     "",
		"ips":          h.config.IPs,
		"selected_ip":  h.config.SelectedIP,
		"service_on":   h.config.ServiceOn,
		"allowed_edit": isAllowed,
	})
}

func (h *ConfigHandler) UpdateConfig(c *gin.Context) {
	h.mu.Lock()
	defer h.mu.Unlock()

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
		c.JSON(http.StatusForbidden, gin.H{"error": "无权限修改配置"})
		return
	}

	var req Config
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	h.config.Port = req.Port
	h.config.UploadPath = req.UploadPath
	h.config.Password = req.Password
	h.config.SelectedIP = req.SelectedIP
	h.config.ServiceOn = req.ServiceOn

	c.JSON(http.StatusOK, gin.H{"message": "config updated"})
}

func (h *ConfigHandler) GetConfigCopy() *Config {
	h.mu.RLock()
	defer h.mu.RUnlock()
	configCopy := *h.config
	return &configCopy
}

func (h *ConfigHandler) ServiceStatus(c *gin.Context) {
	h.mu.RLock()
	defer h.mu.RUnlock()
	c.JSON(http.StatusOK, gin.H{
		"service_on":   h.config.ServiceOn,
		"password_set": h.config.Password != "",
	})
}

func (h *ConfigHandler) ServiceToggle(c *gin.Context) {
	h.mu.Lock()
	defer h.mu.Unlock()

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

	c.JSON(http.StatusOK, gin.H{"service_on": h.config.ServiceOn})
}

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

	if subtle.ConstantTimeCompare([]byte(req.Password), []byte(h.config.Password)) == 1 {
		c.JSON(http.StatusOK, gin.H{"success": true})
	} else {
		c.JSON(http.StatusOK, gin.H{"success": false, "error": "密码错误"})
	}
}

func (h *ConfigHandler) IsServiceOn() bool {
	h.mu.RLock()
	defer h.mu.RUnlock()
	return h.config.ServiceOn
}

// SetMessageHandler sets the message handler for broadcasting
func (h *ConfigHandler) SetMessageHandler(msgHandler *MessageHandler) {
	h.msgHandler = msgHandler
}

// FilterPrivateIPs filters out virtual adapter IPs, keeping only normal LAN IPs
func FilterPrivateIPs(ips []string) []string {
	var filtered []string
	for _, ip := range ips {
		// Skip common virtual adapter prefixes
		lowerIP := strings.ToLower(ip)
		if strings.HasPrefix(lowerIP, "192.168.56") || // VirtualBox
			strings.HasPrefix(lowerIP, "172.17") || // Docker
			strings.HasPrefix(lowerIP, "172.18") ||
			strings.HasPrefix(lowerIP, "172.19") ||
			strings.HasPrefix(lowerIP, "172.2") || // Other Docker
			strings.HasPrefix(lowerIP, "10.0.75") || // Hyper-V
			strings.HasPrefix(lowerIP, "192.168.2") { // Virtual Switch
			continue
		}
		filtered = append(filtered, ip)
	}
	return filtered
}
