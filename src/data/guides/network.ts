import { privacyAnswer, type ToolGuide } from "./types.ts";

export const networkGuides: Record<string, ToolGuide> = {
  "cert-generator": {
    title: "Self-Signed Certificate Generator – CA and Server Certs",
    intro:
      "Cert Generator creates a root CA, an optional intermediate CA, and a server certificate for development and internal networks. You can add DNS names and IP addresses, choose RSA or ECDSA keys, and set how long each certificate is valid. You can also sign with a CA you already have. Export PEM files, a full chain, or a PKCS#12 (.p12) file.",
    steps: [
      "Choose the key algorithm and the validity periods.",
      "Create a new root CA, or choose Use existing CA and import its certificate and key.",
      "Fill in the server name and add every DNS name and IP address under Subject Alternative Names.",
      "Click Generate Certificate Chain.",
      "Download the server key and fullchain for your server, and add the root CA to the trust store of your devices.",
    ],
    faq: [
      {
        question: "Why does my browser not trust the certificate?",
        answer:
          "The root CA is your own, so no device knows it yet. Import root-ca.crt into the trust store of each device. Firefox may need the import in its own settings. Never share the root CA private key.",
      },
      {
        question: "How do I create a certificate for an IP address or localhost?",
        answer:
          "Add the address as an IP entry, such as 192.168.1.100, under Subject Alternative Names. For localhost, use the Local Dev preset, which adds localhost, 127.0.0.1, and ::1. Browsers check these names, not the Common Name.",
      },
      {
        question: "Can I use these certificates on a public website?",
        answer:
          "No. Visitors would see a security warning. For a public site, get a certificate from a trusted CA, such as the free ones from Let's Encrypt.",
      },
      { question: "Are my private keys uploaded?", answer: privacyAnswer },
    ],
  },
  "cors-checker": {
    title: "CORS Checker – Test If a URL Allows Cross-Origin Requests",
    intro:
      "CORS Checker sends a GET request from your browser to a URL and tells you whether this page may read the response. That is the same check your own web app faces. If the request works, you see the status code and the response headers the browser makes visible.",
    steps: [
      "Enter the URL of the API or file. https:// is added if you leave it out.",
      "Click Check CORS.",
      "Look for CORS Enabled or CORS Blocked.",
      "If it is blocked, open the browser developer tools to see the exact reason.",
    ],
    faq: [
      {
        question: "How do I fix a CORS error?",
        answer:
          "Fix it on the server. It must send Access-Control-Allow-Origin with your site's origin, or * for public data without cookies. For methods such as PUT, or custom headers, the server must also answer the OPTIONS preflight request.",
      },
      {
        question: "Why is Allow-Origin shown as Not set when CORS is enabled?",
        answer:
          "The browser hides most response headers from web pages unless the server lists them in Access-Control-Expose-Headers. If the result is CORS Enabled, the browser did accept Allow-Origin. Use curl -I or the Network panel to see all headers.",
      },
      {
        question: "Can a URL be blocked here but work on my site?",
        answer:
          "Yes. The request comes from this site's origin, so an API that allows only your domain is blocked here. A server that is down or an address that does not exist also shows as blocked.",
      },
      {
        question: "What is sent when I check a URL?",
        answer:
          "Your browser sends one GET request directly to the URL you enter. It does not pass through our server. The target server sees your IP address and this site's origin.",
      },
    ],
  },
  "dns-lookup": {
    title: "DNS Lookup – Check A, MX, TXT, CNAME, and NS Records",
    intro:
      "DNS Lookup shows the DNS records of a domain: A, AAAA, MX, TXT, CNAME, NS, SOA, CAA, SRV, and DS. The Reverse Lookup tab finds the hostname (PTR record) of an IP address. The lookup is done by our API server, because browsers cannot make these DNS queries themselves.",
    steps: [
      "On Forward Lookup, enter a domain such as example.com.",
      "Click Lookup and read the records by type.",
      "Click Copy next to a record to copy it.",
      "To find a hostname for an IP address, use Reverse Lookup (PTR).",
    ],
    faq: [
      {
        question: "Why do I still see the old DNS record?",
        answer:
          "DNS servers cache a record until its TTL runs out, so a change can take from minutes to a day or more to appear. This tool asks from our server, so its result can also differ from what your computer sees.",
      },
      {
        question: "How do I check SPF, DKIM, and DMARC records?",
        answer:
          "SPF is a TXT record on the domain itself. For DMARC, look up _dmarc.example.com. For DKIM, look up selector._domainkey.example.com, where the selector comes from your mail provider.",
      },
      {
        question: "Why is there no PTR record for my IP address?",
        answer:
          "PTR records are optional and are set by the owner of the IP address, usually the internet or hosting provider. They are not set in the DNS zone of your domain.",
      },
      {
        question: "What is sent when I look up a domain?",
        answer:
          "The domain or IP address you enter is sent to our API at api.1.tools, which asks DNS servers for the records. As with any website, the API also sees your IP address.",
      },
    ],
  },
  "http-client": {
    title: "Online HTTP Client – Send and Test REST API Requests",
    intro:
      "HTTP Client sends API requests from your browser, like a small version of Postman. Choose a method, add query parameters, headers, a body, and authentication, and see the status, time, size, headers, and body of the response. You can import cURL commands, copy a request as code, and save requests in collections.",
    steps: [
      "Choose the method and enter the URL.",
      "Fill in the Params, Headers, Body, and Auth tabs as needed.",
      "Click Send and read the response under Body, Headers, or Raw.",
      "Save the request with the plus button on a collection, or use Copy cURL or Copy as code.",
    ],
    faq: [
      {
        question: "Why does my request fail with Failed to fetch?",
        answer:
          "The most common cause is CORS. A browser can read a response only if the API allows this site's origin. Desktop tools and curl do not have this limit, so use Copy cURL and run the request in a terminal.",
      },
      {
        question: "Can I call an API on localhost?",
        answer:
          "Often yes, if the local server sends CORS headers. Browsers normally treat http://localhost as safe even from an HTTPS page, but some ask for permission or block it. Other plain http:// addresses are blocked as mixed content.",
      },
      {
        question: "How do I import a cURL command?",
        answer:
          "Click Import cURL, paste the command, and click Parse. The method, URL, headers, body, and basic authentication are filled in. Check the Body tab before you send, because data from the command is set as JSON.",
      },
      {
        question: "Where do my requests and passwords go?",
        answer:
          "Requests go directly from your browser to the URL you enter. History and collections are stored in this browser. Saved requests and exported collections include passwords and tokens as plain text. The More languages link puts the whole command in a page address, so do not use it with secrets.",
      },
    ],
  },
  "http-status": {
    title: "HTTP Status Codes List – Meaning of 1xx to 5xx Codes",
    intro:
      "HTTP Status is a searchable list of HTTP status codes with a short explanation of each one. The codes are grouped into informational, success, redirection, client error, and server error. Search by number, name, or a word from the description.",
    steps: [
      "Type a code such as 404, or a word such as timeout, in the search field.",
      "Use the category list to show only one group, such as 4xx Client Error.",
      "Click a code to copy its number.",
    ],
    faq: [
      {
        question: "What is the difference between 401 and 403?",
        answer:
          "401 Unauthorized means you are not signed in, or your credentials are wrong. 403 Forbidden means the server understood the request but does not allow you to do this.",
      },
      {
        question: "What is the difference between 301 and 302 redirects?",
        answer:
          "301 is permanent, so browsers may cache it and search engines move to the new address. 302 is temporary. If the method and body must stay the same, use 308 for permanent and 307 for temporary redirects.",
      },
      {
        question: "What is the difference between 502, 503, and 504?",
        answer:
          "502 means a proxy got an invalid answer from the server behind it. 503 means the server cannot handle the request now, for example because of overload or maintenance. 504 means the proxy waited too long for an answer.",
      },
    ],
  },
  "subnet-calculator": {
    title: "Subnet Calculator – IPv4, IPv6, VLSM, and CIDR Merge",
    intro:
      "IP Subnet calculates the network address, broadcast address, host range, and masks of an IPv4 network, and the range and type of an IPv6 network. It can also split a network into equal subnets or by the number of hosts you need (VLSM), and merge a list of ranges into fewer CIDR blocks.",
    steps: [
      "On the IPv4 tab, enter an address and set the prefix, or click single bits to change them.",
      "Use the IPv6 tab for an IPv6 address or CIDR.",
      "Use Split to divide a network by Equal size or by Hosts needed, with lines such as Office: 200.",
      "Use Merge to combine a list of addresses and ranges, then copy the result.",
    ],
    faq: [
      {
        question: "How many hosts are in a /24 subnet?",
        answer:
          "A /24 has 256 addresses, and 254 of them can be used by hosts. The first is the network address and the last is the broadcast address. Its subnet mask is 255.255.255.0.",
      },
      {
        question: "What is VLSM?",
        answer:
          "Variable Length Subnet Masking means using subnets of different sizes in one network, so a small office does not take as many addresses as a large one. Choose Hosts needed on the Split tab to plan this.",
      },
      {
        question: "Can I use a /31 subnet?",
        answer:
          "Yes, for a link between two devices. RFC 3021 allows both addresses to be used, because such a link needs no network or broadcast address. The calculator counts 2 usable hosts for a /31.",
      },
      { question: "Are my IP addresses uploaded?", answer: privacyAnswer },
    ],
  },
  "mqtt-client": {
    title: "Online MQTT Client – Test a Broker over WebSocket",
    intro:
      "MQTT Client connects your browser to an MQTT broker over WebSocket. Subscribe to topics with wildcards, publish messages with QoS 0, 1, or 2 and the retain flag, and watch messages arrive live. JSON messages are formatted when you open them, and the list keeps the last 500 messages.",
    steps: [
      "Enter the broker URL, starting with ws:// or wss://, and a username and password if needed.",
      "Click Connect and wait for CONNECTED.",
      "Enter a topic such as sensors/+/temperature, choose the QoS, and click the plus button.",
      "To send a message, fill in the topic and payload under Publish and click Publish.",
    ],
    faq: [
      {
        question: "Why can I not connect to port 1883?",
        answer:
          "Port 1883 is for plain MQTT over TCP, and browsers cannot open TCP connections. Your broker needs a WebSocket listener, which often uses another port, such as 8083, 8084, or 9001. The path is often /mqtt.",
      },
      {
        question: "Why does ws:// not work here?",
        answer:
          "This page uses HTTPS, so browsers block unencrypted ws:// connections to other hosts. Use wss:// with a valid certificate. ws://localhost usually works.",
      },
      {
        question: "What is the difference between + and # in MQTT topics?",
        answer:
          "+ matches exactly one level, so home/+/light matches home/kitchen/light. # matches all levels below it and must be the last character, as in home/#.",
      },
      {
        question: "Where are my messages and password sent?",
        answer:
          "Directly from your browser to the broker you enter, not through our server. The default broker, test.mosquitto.org, is public, so anyone can read what you publish there. Do not send private data to it.",
      },
    ],
  },
  "my-ip": {
    title: "What Is My IP Address? See Your Public IPv4 or IPv6",
    intro:
      "My IP shows the public IP address that websites see when you connect to them. It also tells you whether the address is IPv4 or IPv6 and whether it is public or private. The page asks our API server for the address as soon as it opens.",
    steps: [
      "Open the page and wait for your address to appear.",
      "Click Copy to copy it.",
      "If you turn a VPN on or off or change networks, click Refresh.",
    ],
    faq: [
      {
        question: "Why is my public IP different from the one on my computer?",
        answer:
          "Your router gives your computer a private address, such as 192.168.1.20, that works only in your home or office. All your devices usually share one public IPv4 address on the internet.",
      },
      {
        question: "Does my public IP address change?",
        answer:
          "It can. Many internet providers give a dynamic address that may change after a router restart or after some time. A static address normally has to be requested from the provider.",
      },
      {
        question: "Can someone find my home from my IP address?",
        answer:
          "Usually an IP address shows only your provider and an approximate area, not your street address. The provider knows which customer used it.",
      },
      {
        question: "What does this page send?",
        answer:
          "Your browser sends a request to api.1.tools/ip. The server reads the address from the connection and returns it. You do not need to enter anything.",
      },
    ],
  },
  "oauth2-explorer": {
    title: "OAuth 2.0 Tester – Try PKCE and Other Flows Step by Step",
    intro:
      "OAuth 2.0 Explorer explains the OAuth flows and lets you test them against your own authorization server. It covers Authorization Code, PKCE, Client Credentials, and Device Code, plus the deprecated Implicit and Password flows. The tool builds the URLs, creates the PKCE values, sends token requests, and gives you a curl command for each request.",
    steps: [
      "Choose a flow and read its steps.",
      "Enter the endpoints, client ID, scope, and other values of your test client.",
      "For redirect flows, add the Redirect URI shown here to the allowed list of your client.",
      "Start the test with the button under Test Flow. After a redirect, click Exchange Code for Token.",
      "Read the response, or copy the curl command.",
    ],
    faq: [
      {
        question: "What is PKCE in OAuth 2.0?",
        answer:
          "PKCE protects the authorization code. The app creates a random code_verifier and sends only its SHA-256 hash first. It shows the verifier later, when it exchanges the code, so a stolen code alone is useless.",
      },
      {
        question: "Which OAuth flow should I use?",
        answer:
          "Use Authorization Code with PKCE for web, mobile, and single-page apps with users. Use Client Credentials between servers, and Device Code for devices without a good keyboard. Avoid the Implicit and Password flows.",
      },
      {
        question: "Why is my token request blocked by CORS?",
        answer:
          "Many token endpoints do not accept requests from browser pages. That is a rule of the server, not an error in your values. Run the curl command shown in the result instead.",
      },
      {
        question: "Where are my client secret and tokens sent?",
        answer:
          "Requests go directly from your browser to the endpoints you enter. For redirect flows, your values, including the client secret, are kept in the tab's session storage until you return, and the code comes back in this page's address. Use a test client, not production secrets.",
      },
    ],
  },
  "port-reference": {
    title: "Common Port Numbers – TCP and UDP Port List",
    intro:
      "Port Reference is a searchable table of more than 100 common network ports with their protocol, service, and purpose. It covers web, email, databases, remote access, VPN, containers, and development servers. It is a reference list only and does not scan any ports.",
    steps: [
      "Search by port number, service name, or description, such as 5432 or Redis.",
      "Filter by category or by TCP and UDP.",
      "Click a column heading to sort by port, service, or category.",
      "Click a port number to copy it.",
    ],
    faq: [
      {
        question: "What is the difference between TCP and UDP ports?",
        answer:
          "TCP makes a connection and delivers data complete and in order. UDP sends packets without these guarantees and with less overhead. TCP port 53 and UDP port 53 are separate, so a firewall rule must name the protocol.",
      },
      {
        question: "What port does HTTPS use?",
        answer:
          "HTTPS uses port 443, and plain HTTP uses port 80. HTTP/3 also uses port 443, but over UDP. Ports 8443 and 8080 are common alternatives for tests and admin pages.",
      },
      {
        question: "How do I see which program is using a port?",
        answer:
          "On Linux, run sudo ss -tulpn. On macOS, run lsof -i :8080 with your port number. On Windows, run netstat -ano and look up the process ID in Task Manager.",
      },
      {
        question: "What are well-known ports?",
        answer:
          "Ports 0 to 1023 are well-known (system) ports, 1024 to 49151 are registered (user) ports, and 49152 to 65535 are dynamic ports for temporary use.",
      },
    ],
  },
  "robots-txt": {
    title: "Robots.txt Generator and Tester – Block AI Crawlers",
    intro:
      "This tool creates, checks, and tests robots.txt files. Start from a preset, such as blocking AI training crawlers, or write your own rules. The Validate & Test tab finds syntax problems and shows which paths Googlebot, Bingbot, GPTBot, ClaudeBot, and other crawlers may visit, including the line that decided it.",
    steps: [
      "On the Generator tab, choose a preset or add user-agents and rules.",
      "Add your sitemap address, then copy or download the file.",
      "To check a file, open Validate & Test and paste it, or enter a domain and click Fetch.",
      "List the paths to test and read the table of crawlers.",
      "Put the file at the root of your site, as in https://example.com/robots.txt.",
    ],
    faq: [
      {
        question: "How do I block GPTBot and other AI crawlers?",
        answer:
          "Choose Block AI training to stop crawlers that collect training data, or Block all AI to include AI search and assistants. Crawlers follow robots.txt by choice, so it does not stop one that ignores it.",
      },
      {
        question: "Does robots.txt remove a page from Google?",
        answer:
          "No. It stops crawling, but a blocked address can still appear in results if other pages link to it. Use a noindex tag instead, and do not block that page, because Google must be able to read the tag.",
      },
      {
        question: "Which rule wins when Allow and Disallow both match?",
        answer:
          "The rule with the longest matching path wins. If both are the same length, Allow wins. The tester uses this method, which RFC 9309 and Google describe.",
      },
      {
        question: "Is my robots.txt uploaded?",
        answer:
          "No. Building and testing run in your browser. Fetch makes your browser request the file directly from the site you enter, which works only if that site allows cross-origin requests. If it fails, paste the file.",
      },
    ],
  },
  "sse-tester": {
    title: "SSE Tester – Test Server-Sent Events Streams Online",
    intro:
      "This tool connects to a Server-Sent Events (SSE) endpoint and shows each event as it arrives. It listens to default message events and to any custom event names you list. Events show their time, type, id, and data, with JSON formatted. The last 500 events are kept.",
    steps: [
      "Enter the address of the SSE endpoint.",
      "If the stream uses named events, list the names with commas, such as ping, alert.",
      "Turn on with credentials if the server needs cookies.",
      "Click Connect, then open an event to see its data. Use the filter to find events.",
    ],
    faq: [
      {
        question: "Why am I connected but see no events?",
        answer:
          "The stream may use named events. The browser delivers those only to a listener with that name, so disconnect and add the names to the custom event types field. A proxy that buffers the response can also hold events back.",
      },
      {
        question: "Can I send an Authorization header with SSE?",
        answer:
          "No. The browser's EventSource sends only GET requests and cannot set custom headers. Common solutions are cookies, a short-lived token in the URL, or reading the stream with fetch in your own code.",
      },
      {
        question: "What is the difference between SSE and WebSocket?",
        answer:
          "SSE sends text from server to client over normal HTTP and reconnects by itself. WebSocket works in both directions and also supports binary data. For live feeds and notifications, SSE is often simpler.",
      },
      {
        question: "Where does the connection go?",
        answer:
          "Your browser connects directly to the address you enter, not through our server. The endpoint must allow this site with CORS headers. The example address is a public Wikimedia stream.",
      },
    ],
  },
  "ssl-checker": {
    title: "SSL Certificate Checker – Expiry Date, Chain, and TLS",
    intro:
      "SSL/TLS Checker shows the certificate a server uses: names, issuer, validity dates, days until expiry, chain, TLS version, and cipher suite. You can download the certificates as PEM. Server Check runs from our API server. Browser Check tests from your own browser, which helps with internal sites, but it cannot show certificate details.",
    steps: [
      "Choose Server Check for certificate details, or Browser Check for a site only you can reach.",
      "Enter the domain, and change the port if it is not 443.",
      "Click Check SSL.",
      "Check the expiry date, the names, and the certificate chain.",
    ],
    faq: [
      {
        question: "Does Valid mean that browsers trust the certificate?",
        answer:
          "Not always. Server Check looks at the dates and whether the name matches. It does not check that a trusted authority issued the certificate, so look at the issuer too. If Browser Check can reach the site, your browser accepted the certificate.",
      },
      {
        question: "Why does my certificate work in browsers but not in other programs?",
        answer:
          "The server probably does not send the intermediate certificate. Some browsers can find it themselves, while tools such as curl often fail. If the chain shows only one certificate, configure the server with the full chain file.",
      },
      {
        question: "What happens when an SSL certificate expires?",
        answer:
          "Browsers show a full-page warning, and API clients refuse to connect. Renew it before the date. Automatic renewal, for example with an ACME client, prevents this problem.",
      },
      {
        question: "What is sent when I check a domain?",
        answer:
          "Server Check sends the domain and port to our API at api.1.tools, which connects to that server. Browser Check connects directly from your browser to the site.",
      },
    ],
  },
  "url-inspector": {
    title: "URL Parser – Edit Query Parameters and Remove Trackers",
    intro:
      "URL Inspector splits a URL into scheme, host, port, path, query parameters, and fragment, and lets you edit them. It keeps the order of parameters and repeated keys. It also removes tracking parameters such as utm_source and fbclid, decodes text that was encoded several times, and warns about passwords and Punycode hostnames.",
    steps: [
      "Paste a URL. For a relative URL, add a base address.",
      "Read the parts and any warnings.",
      "Edit the path, fragment, or query parameters. The URL updates as you type.",
      "Click the Remove trackers button if it appears, then click Copy URL.",
    ],
    faq: [
      {
        question: "How do I remove UTM parameters from a URL?",
        answer:
          "Paste the URL and click the Remove button that shows the number of trackers. It removes utm_ parameters, fbclid, gclid, msclkid, and several others, and keeps the rest.",
      },
      {
        question: "What does %2520 mean in a URL?",
        answer:
          "It is a space that was encoded twice. A space becomes %20, and encoding it again turns the percent sign into %25. Decode nested encoding shows each step, up to 5 layers.",
      },
      {
        question: "What does xn-- mean in a domain name?",
        answer:
          "It marks Punycode, the ASCII form of a domain with other characters, such as ü. Such domains are normal, but they can also imitate a known name with letters that look the same, so check them with care.",
      },
      {
        question: "Does the tool open or send my URL?",
        answer: privacyAnswer,
      },
    ],
  },
  "webrtc-tool": {
    title: "WebRTC Chat, Video Call, and File Transfer in the Browser",
    intro:
      "This tool connects two browsers directly for text chat, video calls, and file transfer. Quick Connect uses a six-character room code or a link, and our server only helps the two sides find each other. Manual mode needs no signaling server, because you exchange the connection data yourself. Messages, calls, and files then travel encrypted between the two devices.",
    steps: [
      "On one device, choose Quick Connect and click Create Room.",
      "Send the code or link to the other person, who enters it under Join Room.",
      "When you are connected, use the Chat, Video, and Files tabs.",
      "In Manual mode, send the link you get, then paste the raw answer data that comes back.",
    ],
    faq: [
      {
        question: "Why does the connection fail?",
        answer:
          "Some company, school, and mobile networks do not allow direct connections. The tool uses STUN servers, which only find your address and do not relay traffic. Try another network on one side.",
      },
      {
        question: "How long does a room code work?",
        answer:
          "At most 10 minutes, and for two people only. Once you are connected, the room is no longer needed. If the code has expired, create a new room.",
      },
      {
        question: "Can the other person see my IP address?",
        answer:
          "Yes, that is possible. A direct connection means both devices learn each other's network addresses, so connect only with people you trust.",
      },
      {
        question: "What is sent to a server?",
        answer:
          "With Quick Connect, our server passes on the connection data, which includes network addresses. The STUN servers you select, by default Google and Cloudflare, see your public IP address. Chat, video, and files do not pass through our server.",
      },
    ],
  },
  "websocket-tester": {
    title: "WebSocket Tester – Connect to ws and wss Online",
    intro:
      "This WebSocket client connects to a ws:// or wss:// address, sends text or binary messages, and logs everything with time, direction, and size. It supports subprotocols, automatic reconnect, hex and Base64 input, filters, and log export as TXT or JSON. The log keeps the last 1,000 entries.",
    steps: [
      "Enter a WebSocket address, or choose a preset echo server.",
      "Add subprotocols if your server needs them, then click Connect.",
      "Choose Text, Hex, or Base64, write a message, and click Send.",
      "Read the log, filter it, or export it.",
    ],
    faq: [
      {
        question: "What does WebSocket close code 1006 mean?",
        answer:
          "The connection ended without a proper close message. Common causes are a wrong address, a certificate problem, a proxy that does not support WebSocket, or a server that crashed or refused the connection.",
      },
      {
        question: "Can I send custom headers with a WebSocket connection?",
        answer:
          "No. Browsers do not let a page set headers such as Authorization for a WebSocket. Servers usually accept a token in the URL, in a subprotocol, or in the first message instead.",
      },
      {
        question: "Why does Ping show no result?",
        answer:
          "Browsers cannot send real WebSocket ping frames. The button sends a text message and measures how long it takes to come back, so it works only with a server that echoes messages.",
      },
      {
        question: "Where are my messages sent?",
        answer:
          "Directly from your browser to the address you enter, not through our server. The preset echo servers belong to other companies, so do not send them private data. Saved presets stay in this browser.",
      },
    ],
  },
  "whois-lookup": {
    title: "WHOIS Lookup – Domain Registrar, Age, and Expiry Date",
    intro:
      "WHOIS Lookup shows when a domain was registered, when it expires, which registrar and nameservers it uses, and its status codes. It also calculates the domain age and shows the raw WHOIS response. The query is made by our API server, because browsers cannot use the WHOIS protocol.",
    steps: [
      "Enter a domain such as example.com, without a subdomain.",
      "Click Lookup WHOIS.",
      "Check the created, updated, and expiry dates, the nameservers, and the status.",
      "Click Show under Raw WHOIS Response to see fields that are not listed above.",
    ],
    faq: [
      {
        question: "Why can I not see who owns the domain?",
        answer:
          "Most registrars hide personal details because of privacy laws such as the GDPR, or because the owner uses a privacy service. You can often still reach the owner through a contact form or address given by the registrar.",
      },
      {
        question: "What does clientTransferProhibited mean?",
        answer:
          "It is a normal safety lock set by the registrar. It stops the domain from being moved to another registrar until the owner removes the lock.",
      },
      {
        question: "Why are dates or other details missing?",
        answer:
          "Each registry uses its own format, and some publish very little. Many are also moving from WHOIS to a newer system called RDAP. Check the raw response for details the tool could not read.",
      },
      {
        question: "What is sent when I look up a domain?",
        answer:
          "The domain is sent to our API at api.1.tools, which asks the WHOIS servers. Those servers see our server, not your IP address.",
      },
    ],
  },
  "x509-decoder": {
    title: "X.509 Certificate Decoder – Read PEM, DER, and CSR Files",
    intro:
      "X.509 Decoder shows what is inside a certificate, a certificate request (CSR), or a public key. You see the subject, issuer, validity, names, key type, extensions, and SHA-1 and SHA-256 fingerprints. Paste a whole chain to check whether each certificate was signed by another one in the list.",
    steps: [
      "Paste one or more PEM blocks, or open a .pem, .crt, .cer, .der, or .csr file.",
      "Check the validity, the Subject Alternative Name entries, and the other fields.",
      "For a chain, look for the Signed by labels.",
      "Copy single values, the PEM, or the full text dump.",
    ],
    faq: [
      {
        question: "What is the difference between PEM and DER?",
        answer:
          "They hold the same data. DER is the binary form. PEM is that data as Base64 text between BEGIN and END lines. The file ending .crt or .cer can be either one, and the tool reads both.",
      },
      {
        question: "How do I check a CSR before I send it to a CA?",
        answer:
          "Paste the CSR and check the subject, the key type, and the DNS names under Subject Alternative Name. The label Signature valid means the request was signed with the matching private key and was not changed.",
      },
      {
        question: "Does this tool tell me if a certificate is trusted?",
        answer:
          "No. It checks dates and signatures between the certificates you paste. It does not compare them with a list of trusted authorities or check whether a certificate was revoked.",
      },
      {
        question: "Is my certificate uploaded?",
        answer:
          "No. Decoding runs in your browser. Certificates are public data, but private keys are not, so do not paste those. The tool refuses to decode them.",
      },
    ],
  },
  passkey: {
    title: "Passkey Tester & WebAuthn Debugger – Decode Responses",
    intro:
      "Create a test passkey, sign in with it, and see what the browser returns. You can also paste a WebAuthn response from your own site to read its flags, public key, and origin, and to find out why your server rejects it.",
    steps: [
      "Choose the options and select Create passkey.",
      "Select Sign in to test it. The signature is checked with the saved public key.",
      "Read the checks and the decoded values.",
      "To debug your own site, open Decode a response and paste the JSON it sends.",
    ],
    faq: [
      { question: "Can I test a passkey from another site here?", answer: "No. A passkey only works on the domain it was made for. You can decode the response of the other site instead." },
      { question: "Why does the RP ID hash not match?", answer: "The RP ID must be the domain of the page or a parent domain, without https:// or a port. A passkey made for www.example.com does not work for example.com." },
      { question: "How do I delete a test passkey?", answer: "Select Remove. Some browsers then tell your password manager to remove it. If it is still there, delete it in the password manager or on the security key." },
      { question: "Is anything sent to a server?", answer: "No. The test runs in your browser, which keeps only the public keys of your test passkeys." },
    ],
  },
};
