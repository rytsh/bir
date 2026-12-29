package dns

import (
	"context"
	"errors"
	"net"
	"os"
	"strings"
	"sync"
	"time"

	"github.com/miekg/dns"
)

const queryTimeout = 3 * time.Second

var publicNameservers = []string{"1.1.1.1:53", "8.8.8.8:53"}

var nameservers = sync.OnceValue(func() []string {
	return loadNameservers("/etc/resolv.conf")
})

func loadNameservers(path string) []string {
	var servers []string

	if _, err := os.Stat(path); err == nil {
		if config, err := dns.ClientConfigFromFile(path); err == nil {
			for _, server := range config.Servers {
				servers = append(servers, net.JoinHostPort(server, config.Port))
			}
		}
	}

	if len(servers) == 0 {
		servers = publicNameservers
	}

	return servers
}

// lookupExtraRecords adds the record types that net.Resolver cannot query.
func lookupExtraRecords(ctx context.Context, domain string, records *DNSRecords, errs map[string]string) {
	var (
		wg sync.WaitGroup
		mu sync.Mutex
	)

	for _, qtype := range []uint16{dns.TypeSOA, dns.TypeCAA, dns.TypeSRV, dns.TypeDS} {
		wg.Go(func() {
			answers, err := lookupType(ctx, nameservers(), publicNameservers, domain, qtype)

			mu.Lock()
			defer mu.Unlock()

			if err != nil {
				errs[dns.TypeToString[qtype]] = simplifyError(err)
				return
			}

			records.add(answers, qtype)
		})
	}

	wg.Wait()
}

// lookupType asks the public servers again when CAA or DS come back empty,
// because some cloud resolvers return no records for these types without an error.
func lookupType(ctx context.Context, servers, public []string, domain string, qtype uint16) ([]dns.RR, error) {
	answers, err := query(ctx, servers, domain, qtype)
	if len(answers) > 0 || (qtype != dns.TypeCAA && qtype != dns.TypeDS) {
		return answers, err
	}

	return query(ctx, public, domain, qtype)
}

func query(ctx context.Context, servers []string, domain string, qtype uint16) ([]dns.RR, error) {
	message := new(dns.Msg)
	message.SetQuestion(dns.Fqdn(domain), qtype)
	message.SetEdns0(1232, false)

	var lastErr error

	for _, server := range servers {
		client := &dns.Client{Timeout: queryTimeout}

		response, _, err := client.ExchangeContext(ctx, message, server)
		if err == nil && response.Truncated {
			client.Net = "tcp"
			response, _, err = client.ExchangeContext(ctx, message, server)
		}

		if err != nil {
			lastErr = err
			continue
		}

		switch response.Rcode {
		case dns.RcodeSuccess, dns.RcodeNameError:
			return response.Answer, nil
		default:
			lastErr = errors.New(dns.RcodeToString[response.Rcode])
		}
	}

	return nil, lastErr
}

func (r *DNSRecords) add(answers []dns.RR, qtype uint16) {
	for _, answer := range answers {
		// Answers can also hold the CNAME records that lead to the result.
		if answer.Header().Rrtype != qtype {
			continue
		}

		switch record := answer.(type) {
		case *dns.SOA:
			r.SOA = &SOARecord{
				NS:      strings.TrimSuffix(record.Ns, "."),
				Mbox:    strings.TrimSuffix(record.Mbox, "."),
				Serial:  record.Serial,
				Refresh: record.Refresh,
				Retry:   record.Retry,
				Expire:  record.Expire,
				MinTTL:  record.Minttl,
			}
		case *dns.CAA:
			r.CAA = append(r.CAA, CAARecord{Flag: record.Flag, Tag: record.Tag, Value: record.Value})
		case *dns.SRV:
			r.SRV = append(r.SRV, SRVRecord{
				Target:   strings.TrimSuffix(record.Target, "."),
				Port:     record.Port,
				Priority: record.Priority,
				Weight:   record.Weight,
			})
		case *dns.DS:
			r.DS = append(r.DS, DSRecord{
				KeyTag:     record.KeyTag,
				Algorithm:  record.Algorithm,
				DigestType: record.DigestType,
				Digest:     strings.ToUpper(record.Digest),
			})
		}
	}
}
