package handlers

import (
	"io"
	"net/http"
	"os"
	"path/filepath"

	"github.com/gin-gonic/gin"
	"lanflow/models"
)

type FileHandler struct {
	uploadPath    string
	recordStore   *models.RecordStore
	msgHandler    *MessageHandler
	configHandler *ConfigHandler
}

func NewFileHandler(uploadPath string, msgHandler *MessageHandler, configHandler *ConfigHandler) *FileHandler {
	os.MkdirAll(uploadPath, 0755)
	return &FileHandler{
		uploadPath:    uploadPath,
		recordStore:   models.NewRecordStore(),
		msgHandler:    msgHandler,
		configHandler: configHandler,
	}
}

// GetRecordStore returns the record store for sharing with MessageHandler
func (h *FileHandler) GetRecordStore() *models.RecordStore {
	return h.recordStore
}

func (h *FileHandler) Upload(c *gin.Context) {
	if !h.configHandler.IsServiceOn() {
		c.JSON(http.StatusForbidden, gin.H{"error": "服务已关闭"})
		return
	}
	file, header, err := c.Request.FormFile("file")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "no file uploaded"})
		return
	}
	defer file.Close()

	dst, err := os.Create(filepath.Join(h.uploadPath, header.Filename))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	defer dst.Close()

	const maxSize int64 = 10 * 1024 * 1024 * 1024 // 10GB
	written, err := io.Copy(dst, io.LimitReader(file, maxSize))
	if err != nil {
		os.Remove(dst.Name())
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	h.recordStore.Add(&models.TransferRecord{
		Filename: header.Filename,
		Size:     written,
		Type:     "upload",
		FromIP:   c.ClientIP(),
	})

	// Broadcast file upload to all clients
	if h.msgHandler != nil {
		h.msgHandler.Broadcast(Message{
			Type:    "upload",
			Content: header.Filename,
			FromIP:  c.ClientIP(),
		})
	}

	c.JSON(http.StatusOK, gin.H{
		"filename": header.Filename,
		"size":     written,
	})
}

func (h *FileHandler) Download(c *gin.Context) {
	if !h.configHandler.IsServiceOn() {
		c.JSON(http.StatusForbidden, gin.H{"error": "服务已关闭"})
		return
	}
	filename := c.Param("filename")
	filepath := filepath.Join(h.uploadPath, filename)

	if _, err := os.Stat(filepath); os.IsNotExist(err) {
		c.JSON(http.StatusNotFound, gin.H{"error": "file not found"})
		return
	}

	c.File(filepath)
}

func (h *FileHandler) ListFiles(c *gin.Context) {
	if !h.configHandler.IsServiceOn() {
		c.JSON(http.StatusForbidden, gin.H{"error": "服务已关闭"})
		return
	}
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
