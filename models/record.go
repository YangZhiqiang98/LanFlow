package models

import (
	"fmt"
	"sync"
	"time"
)

type TransferRecord struct {
	ID        string    `json:"id"`
	Filename  string    `json:"filename"`
	Size      int64     `json:"size"`
	Type      string    `json:"type"` // "upload", "download", "text"
	Content   string    `json:"content"`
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
