package dns

import (
	"context"
	"net"
	"testing"

	"github.com/miekg/dns"
)

func startServer(t *testing.T, handler dns.HandlerFunc) string {
	t.Helper()

	conn, err := net.ListenPacket("udp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}

	started := make(chan struct{})
	server := &dns.Server{PacketConn: conn, Handler: handler, NotifyStartedFunc: func() { close(started) }}

	go func() { _ = server.ActivateAndServe() }()

	<-started
	t.Cleanup(func() { _ = server.Shutdown() })

	return conn.LocalAddr().String()
}

func reply(t *testing.T, rcode int, lines ...string) dns.HandlerFunc {
	t.Helper()

	var answers []dns.RR

	for _, line := range lines {
		record, err := dns.NewRR(line)
		if err != nil {
			t.Fatal(err)
		}

		answers = append(answers, record)
	}

	return func(w dns.ResponseWriter, request *dns.Msg) {
		response := new(dns.Msg)
		response.SetRcode(request, rcode)
		response.Answer = answers
		_ = w.WriteMsg(response)
	}
}

func TestQueryAndAdd(t *testing.T) {
	broken := startServer(t, reply(t, dns.RcodeServerFailure))
	working := startServer(t, reply(t, dns.RcodeSuccess,
		"www.example.com. 60 IN CNAME example.com.",
		`example.com. 60 IN CAA 0 issue "letsencrypt.org"`,
	))

	answers, err := query(context.Background(), []string{broken, working}, "www.example.com", dns.TypeCAA)
	if err != nil {
		t.Fatal(err)
	}

	records := &DNSRecords{}
	records.add(answers, dns.TypeCAA)

	if len(records.CAA) != 1 || records.CAA[0].Tag != "issue" || records.CAA[0].Value != "letsencrypt.org" {
		t.Fatalf("unexpected CAA records: %+v", records.CAA)
	}
}

func TestQueryErrors(t *testing.T) {
	missing := startServer(t, reply(t, dns.RcodeNameError))
	if answers, err := query(context.Background(), []string{missing}, "missing.example.com", dns.TypeSOA); err != nil || len(answers) != 0 {
		t.Fatalf("a missing name must have no records and no error: %v %v", answers, err)
	}

	broken := startServer(t, reply(t, dns.RcodeServerFailure))
	if _, err := query(context.Background(), []string{broken}, "example.com", dns.TypeSOA); err == nil {
		t.Fatal("expected an error")
	}
}

func TestLookupTypeAsksPublicServers(t *testing.T) {
	empty := []string{startServer(t, reply(t, dns.RcodeSuccess))}
	public := []string{startServer(t, reply(t, dns.RcodeSuccess, `example.com. 60 IN CAA 0 issue "letsencrypt.org"`))}

	answers, err := lookupType(context.Background(), empty, public, "example.com", dns.TypeCAA)
	if err != nil || len(answers) != 1 {
		t.Fatalf("expected the public answer: %v %v", answers, err)
	}

	answers, err = lookupType(context.Background(), empty, public, "example.com", dns.TypeSOA)
	if err != nil || len(answers) != 0 {
		t.Fatalf("SOA must not use the public servers: %v %v", answers, err)
	}
}
