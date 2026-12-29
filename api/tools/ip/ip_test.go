package ip

import (
	"net/http/httptest"
	"testing"
)

func TestGetClientIP(t *testing.T) {
	tests := map[string]struct {
		headers map[string]string
		want    string
	}{
		"real ip wins over a forged entry": {
			headers: map[string]string{"X-Real-IP": "203.0.113.1", "X-Forwarded-For": "1.2.3.4, 203.0.113.1"},
			want:    "203.0.113.1",
		},
		"forwarded for": {
			headers: map[string]string{"X-Forwarded-For": "203.0.113.1, 10.0.0.1"},
			want:    "203.0.113.1",
		},
		"connection address": {want: "192.0.2.1"},
	}

	for name, test := range tests {
		t.Run(name, func(t *testing.T) {
			request := httptest.NewRequest("GET", "/ip", nil)
			for key, value := range test.headers {
				request.Header.Set(key, value)
			}

			if got := getClientIP(request); got != test.want {
				t.Fatalf("got %s, want %s", got, test.want)
			}
		})
	}
}
