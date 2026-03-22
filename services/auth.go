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
