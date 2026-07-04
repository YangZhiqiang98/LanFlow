package handlers

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
)

func TestConfigHandler_UpdateConfigPreservesOmittedFields(t *testing.T) {
	gin.SetMode(gin.TestMode)

	handler := NewConfigHandler()
	handler.config.Port = 14305
	handler.config.UploadPath = "./uploads"
	handler.config.Password = "secret"
	handler.config.SelectedIP = "127.0.0.1"
	handler.config.ServiceOn = true

	w := performConfigUpdate(t, handler, map[string]interface{}{
		"selected_ip": "192.168.1.10",
	})

	if w.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d; body: %s", w.Code, http.StatusOK, w.Body.String())
	}

	got := handler.GetConfigCopy()
	if got.Port != 14305 {
		t.Fatalf("Port = %d, want 14305", got.Port)
	}
	if got.UploadPath != "./uploads" {
		t.Fatalf("UploadPath = %q, want ./uploads", got.UploadPath)
	}
	if got.Password != "secret" {
		t.Fatalf("Password = %q, want secret", got.Password)
	}
	if !got.ServiceOn {
		t.Fatal("ServiceOn = false, want true")
	}
	if got.SelectedIP != "192.168.1.10" {
		t.Fatalf("SelectedIP = %q, want 192.168.1.10", got.SelectedIP)
	}
}

func TestConfigHandler_UpdateConfigAllowsExplicitPasswordClear(t *testing.T) {
	gin.SetMode(gin.TestMode)

	handler := NewConfigHandler()
	handler.config.Password = "secret"

	w := performConfigUpdate(t, handler, map[string]interface{}{
		"password": "",
	})

	if w.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d; body: %s", w.Code, http.StatusOK, w.Body.String())
	}
	if got := handler.GetConfigCopy().Password; got != "" {
		t.Fatalf("Password = %q, want empty password", got)
	}
}

func performConfigUpdate(t *testing.T, handler *ConfigHandler, payload map[string]interface{}) *httptest.ResponseRecorder {
	t.Helper()

	body, err := json.Marshal(payload)
	if err != nil {
		t.Fatalf("marshal payload: %v", err)
	}

	req := httptest.NewRequest(http.MethodPost, "/api/config", bytes.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	req.RemoteAddr = "127.0.0.1:12345"

	w := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(w)
	c.Request = req

	handler.UpdateConfig(c)
	return w
}
