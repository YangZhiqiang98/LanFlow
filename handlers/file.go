package handlers

import (
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"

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

	filename, err := safeLocalFilename(header.Filename)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid filename"})
		return
	}

	dst, err := os.Create(filepath.Join(h.uploadPath, filename))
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
		Filename: filename,
		Size:     written,
		Type:     "upload",
		FromIP:   c.ClientIP(),
	})

	// Broadcast file upload to all clients
	if h.msgHandler != nil {
		h.msgHandler.Broadcast(Message{
			Type:    "upload",
			Content: filename,
			FromIP:  c.ClientIP(),
		})
	}

	c.JSON(http.StatusOK, gin.H{
		"filename": filename,
		"size":     written,
	})
}

func (h *FileHandler) Download(c *gin.Context) {
	if !h.configHandler.IsServiceOn() {
		c.JSON(http.StatusForbidden, gin.H{"error": "服务已关闭"})
		return
	}
	path, filename, err := h.uploadFilePath(c.Param("filename"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid filename"})
		return
	}

	info, err := os.Stat(path)
	if os.IsNotExist(err) {
		c.JSON(http.StatusNotFound, gin.H{"error": "file not found"})
		return
	}
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	if info.IsDir() {
		c.JSON(http.StatusNotFound, gin.H{"error": "file not found"})
		return
	}

	c.FileAttachment(path, filename)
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

func (h *FileHandler) uploadFilePath(filename string) (string, string, error) {
	localName, err := safeLocalFilename(filename)
	if err != nil {
		return "", "", err
	}
	return filepath.Join(h.uploadPath, localName), localName, nil
}

func safeLocalFilename(filename string) (string, error) {
	localName := filepath.Base(filename)
	if localName == "" || localName == "." || localName == ".." || strings.ContainsAny(localName, `/\`) {
		return "", fmt.Errorf("invalid filename %q", filename)
	}
	return localName, nil
}
