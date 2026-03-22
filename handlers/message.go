package handlers

import (
	"encoding/json"
	"log"
	"net/http"
	"sync"

	"github.com/gin-gonic/gin"
	"github.com/gorilla/websocket"
	"lanflow/models"
)

var upgrader = websocket.Upgrader{
	CheckOrigin: func(r *http.Request) bool {
		return true
	},
}

type MessageHandler struct {
	clients       map[*websocket.Conn]bool
	broadcast     chan Message
	register      chan *websocket.Conn
	unregister    chan *websocket.Conn
	recordStore   *models.RecordStore
	configHandler *ConfigHandler
	mu            sync.RWMutex
}

type Message struct {
	Type    string `json:"type"`
	Content string `json:"content"`
	FromIP  string `json:"from_ip"`
}

func NewMessageHandler(configHandler *ConfigHandler) *MessageHandler {
	h := &MessageHandler{
		clients:       make(map[*websocket.Conn]bool),
		broadcast:     make(chan Message),
		register:      make(chan *websocket.Conn),
		unregister:    make(chan *websocket.Conn),
		configHandler: configHandler,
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

// SetRecordStore sets the shared record store for text messages
func (h *MessageHandler) SetRecordStore(store *models.RecordStore) {
	h.recordStore = store
}

func (h *MessageHandler) SendText(c *gin.Context) {
	if !h.configHandler.IsServiceOn() {
		c.JSON(http.StatusForbidden, gin.H{"error": "服务已关闭"})
		return
	}
	var req struct {
		Content string `json:"content"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// Store the text message in record store
	if h.recordStore != nil {
		h.recordStore.Add(&models.TransferRecord{
			Filename: "",
			Size:     0,
			Type:     "text",
			Content:  req.Content,
			FromIP:  c.ClientIP(),
		})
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
	if !h.configHandler.IsServiceOn() {
		c.JSON(http.StatusForbidden, gin.H{"error": "服务已关闭"})
		return
	}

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

// Broadcast sends a message to all connected WebSocket clients
func (h *MessageHandler) Broadcast(msg Message) {
	h.broadcast <- msg
}

// CloseAllConnections closes all WebSocket connections
func (h *MessageHandler) CloseAllConnections() {
	h.mu.Lock()
	defer h.mu.Unlock()
	for conn := range h.clients {
		conn.Close()
	}
	h.clients = make(map[*websocket.Conn]bool)
}
