import { aiGuides } from "./guides/ai.ts";
import { codecsGuides } from "./guides/codecs.ts";
import { convertersGuides } from "./guides/converters.ts";
import { electronicsGuides } from "./guides/electronics.ts";
import { generatorsGuides } from "./guides/generators.ts";
import { graphicsGuides } from "./guides/graphics.ts";
import { mathGuides } from "./guides/math.ts";
import { networkGuides } from "./guides/network.ts";
import { partyGuides } from "./guides/party.ts";
import { testerGuides } from "./guides/tester.ts";
import { textGuides } from "./guides/text.ts";
import { privacyAnswer, type ToolGuide } from "./guides/types.ts";

export type { ToolFaq, ToolGuide } from "./guides/types.ts";

export const toolGuides: Record<string, ToolGuide> = {
  ...aiGuides,
  ...codecsGuides,
  ...convertersGuides,
  ...electronicsGuides,
  ...generatorsGuides,
  ...graphicsGuides,
  ...mathGuides,
  ...networkGuides,
  ...partyGuides,
  ...testerGuides,
  ...textGuides,
  "string-inspector": {
    title: "Invisible Character Detector – Find Zero-Width & Hidden Unicode",
    intro:
      "String Inspector reveals characters you cannot see: zero-width spaces, byte order marks (BOM), bidirectional override characters used in Trojan Source attacks, non-breaking and other unusual spaces, smart quotes, control characters, and homoglyphs that look like Latin letters but are not. It also shows exact lengths in graphemes, code points, UTF-16 units, and UTF-8 bytes, so you can see why a string is longer than it looks or why two strings that look the same do not compare equal.",
    steps: [
      "Paste the suspicious text into the input area.",
      "Look at the highlighted characters and the per-character table with code points and UTF-8 / UTF-16 bytes.",
      "Compare the length counters (graphemes, code points, JS length, bytes) to spot hidden content.",
      "Use the clean-up options to remove invisible characters, convert unusual spaces, replace smart quotes, map homoglyphs to Latin, or normalize line endings, then copy the result.",
    ],
    faq: [
      {
        question: "How do I find a zero-width space in text?",
        answer:
          "Paste the text into String Inspector. Zero-width spaces (U+200B), zero-width joiners, and other invisible characters are highlighted and listed with their code points, and you can remove them with one click.",
      },
      {
        question: "What is a Trojan Source attack?",
        answer:
          "Trojan Source uses Unicode bidirectional control characters (such as U+202E RIGHT-TO-LEFT OVERRIDE) to make source code display differently from how a compiler reads it. String Inspector flags these bidi characters so you can review or remove them.",
      },
      {
        question: "Why does my string length differ from what I see?",
        answer:
          "Emoji, combining accents, and hidden characters make the visible character count (graphemes) differ from code points, JavaScript length (UTF-16 units), and byte length. The inspector shows all of these side by side.",
      },
      { question: "Is my text uploaded anywhere?", answer: privacyAnswer },
    ],
  },
  "git-patch-viewer": {
    title: "Git Patch Viewer – View .patch and .diff Files Online",
    intro:
      "Git Patch Viewer renders Git patches and unified diffs as a readable code review. Paste the output of git diff or git format-patch, or open a .patch / .diff file, and browse changes file by file in unified or side-by-side view with line numbers, additions and deletions, rename and binary file detection, and filters. It is useful for reviewing patches sent by email, attached to issues, or exported from CI without checking out the branch.",
    steps: [
      "Paste a patch or diff, or open a .patch / .diff file.",
      "Pick a file from the file list to jump to its changes.",
      "Switch between unified and side-by-side views.",
      "Use filters and keyboard shortcuts to move through files and hunks quickly.",
    ],
    faq: [
      {
        question: "How do I open a .patch file?",
        answer:
          "A .patch file is plain text produced by git format-patch or git diff. Open it in Git Patch Viewer to see each changed file with highlighted additions and deletions instead of raw diff text.",
      },
      {
        question: "Does it support side-by-side diffs?",
        answer: "Yes. You can switch between a unified view and a side-by-side split view at any time.",
      },
      {
        question: "Can it show renamed and binary files?",
        answer: "Yes. Renames and binary file changes are detected from the patch headers and labeled in the file list.",
      },
      { question: "Is my patch uploaded anywhere?", answer: privacyAnswer },
    ],
  },
  "font-glyphs": {
    title: "Font Glyph Viewer – Inspect TTF, OTF, WOFF2 Characters Online",
    intro:
      "Font Glyphs lets you open a font file and see every glyph it contains. It supports TTF, OTF, TTC, WOFF, and WOFF2 files, filters glyphs by Unicode block, and includes the Private Use Area so you can browse icon fonts such as Font Awesome or Nerd Fonts. Click a glyph to copy it as a character, a U+ code point, an HTML entity, or a CSS escape.",
    steps: [
      "Upload a font file (TTF, OTF, TTC, WOFF, or WOFF2).",
      "Filter by Unicode block, or choose Private Use to see icon glyphs.",
      "Adjust the glyph size and preview text.",
      "Click a glyph and copy it in the format you need: character, U+ code, HTML entity, or CSS escape.",
    ],
    faq: [
      {
        question: "How can I see all characters in a font?",
        answer:
          "Upload the font file to Font Glyphs. Every glyph mapped to a Unicode code point is shown in a grid that you can filter by Unicode block.",
      },
      {
        question: "How do I find the code of an icon in an icon font?",
        answer:
          "Icon fonts usually place icons in the Unicode Private Use Area. Select the Private Use filter, click the icon, and copy its U+ code, HTML entity, or CSS content escape.",
      },
      { question: "Is my font file uploaded?", answer: privacyAnswer },
    ],
  },
  "serial-terminal": {
    title: "Online Serial Monitor – Web Serial Terminal for Arduino & ESP32",
    intro:
      "Serial Terminal is a serial monitor that runs in the browser using the Web Serial API. Connect to an Arduino, ESP32, Raspberry Pi Pico, or any USB-to-serial adapter, choose a baud rate from 300 to 921600, and send and receive data as text or hex. You can control line endings and DTR / RTS signals, see timestamps for each line, and export the session log. No driver-specific software or IDE is needed.",
    steps: [
      "Open the page in a Chromium-based browser (Chrome, Edge, Opera) that supports Web Serial.",
      "Select the baud rate that matches your device, for example 9600 or 115200.",
      "Click connect and choose the serial port from the browser prompt.",
      "Type a message and choose the line ending, or switch to hex mode to send raw bytes.",
      "Export the log when you are done.",
    ],
    faq: [
      {
        question: "Can I use this instead of the Arduino IDE serial monitor?",
        answer:
          "Yes. It reads and writes the same serial port as the Arduino IDE serial monitor. Close the IDE monitor first, because only one program can open a port at a time.",
      },
      {
        question: "Which browsers support Web Serial?",
        answer:
          "Web Serial is available in desktop Chrome, Edge, and Opera. Firefox and Safari do not support it.",
      },
      {
        question: "Why do I see garbled characters?",
        answer:
          "Garbled output almost always means the baud rate does not match the rate set in your firmware (for example Serial.begin(115200)). Select the same rate and reconnect.",
      },
    ],
  },
  "sound-transfer": {
    title: "Send Data with Sound – Transfer Text Between Devices via Audio",
    intro:
      "Sound Transfer sends text and small files from one device to another using sound. One device plays an encoded audio signal through its speaker and the other listens through its microphone, so no Wi-Fi, Bluetooth, pairing, or cables are needed. It is built on ggwave and offers several protocols, from audible reliable modes (about 8 bytes per second) to faster modes (up to about 32 bytes per second) and ultrasonic modes that most people cannot hear.",
    steps: [
      "Open the tool on both devices and allow microphone access on the receiving device.",
      "On the receiver, start listening.",
      "On the sender, type your message or choose a small file, pick a protocol, and press send.",
      "Keep the devices close together in a quiet room for the best results.",
    ],
    faq: [
      {
        question: "How does data over sound work?",
        answer:
          "The data is encoded into a sequence of audio tones (frequency-shift keying). The receiver records the tones with its microphone and decodes them back into bytes.",
      },
      {
        question: "Which protocol should I use?",
        answer:
          "Use an audible reliable mode in noisy rooms or across a larger distance. Use a faster mode for short distances. Use an ultrasonic mode if you do not want the transfer to be heard, but note that some speakers and microphones cannot handle high frequencies.",
      },
      {
        question: "Is it good for large files?",
        answer:
          "No. Sound has a very low data rate, so it is meant for short text, links, Wi-Fi passwords, and small files.",
      },
    ],
  },
  "har-analyzer": {
    title: "HAR File Viewer & Analyzer – Inspect Network Recordings Online",
    intro:
      "HAR Analyzer opens HTTP Archive (.har) files exported from Chrome, Firefox, Edge, or Safari DevTools and turns them into a readable report. See a request waterfall, timing breakdowns (DNS, connect, TLS, wait, download), traffic grouped by domain, and filters by status code and content type. Sort by slowest or largest requests to find performance problems, and preview request and response headers and bodies. HAR files often contain cookies and tokens, so everything stays in your browser tab.",
    steps: [
      "In browser DevTools, open the Network tab, reproduce the issue, and choose Save all as HAR.",
      "Drop the .har file into HAR Analyzer.",
      "Use the waterfall and timing breakdown to see where time is spent.",
      "Filter by status or type, sort by duration or size, and open a request to inspect headers and bodies.",
    ],
    faq: [
      {
        question: "How do I open a HAR file?",
        answer:
          "A HAR file is JSON. Drop it into HAR Analyzer to see a waterfall, per-request timings, headers, and bodies instead of reading raw JSON.",
      },
      {
        question: "Is it safe to open a HAR file here?",
        answer:
          "HAR files can include cookies, authorization headers, and private response data. HAR Analyzer processes the file locally in your browser and does not upload it.",
      },
      {
        question: "How do I find slow requests?",
        answer:
          "Sort requests by duration, then open a request to see whether the time was spent on DNS, connecting, TLS, waiting for the server (TTFB), or downloading.",
      },
    ],
  },
  "sprite-sheet-studio": {
    title: "Sprite Sheet Generator & Slicer – Pack and Split Sprite Atlases",
    intro:
      "Sprite Sheet Studio packs individual images into a sprite atlas and slices existing sprite sheets back into frames. Choose a uniform grid or compact rows, set padding, and optionally force power-of-two dimensions for game engines. Preview the animation, reorder frames, and export the sheet as PNG together with JSON frame data and CSS classes in a ZIP file.",
    steps: [
      "To pack: add your frames, choose a grid or compact layout, and set padding and size options.",
      "Reorder sprites and preview the animation.",
      "Export PNG, JSON, and CSS as a ZIP.",
      "To slice: open an existing sheet, enter the frame size or grid, and download the frames as PNG files.",
    ],
    faq: [
      {
        question: "How do I split a sprite sheet into frames?",
        answer:
          "Open the sheet in slice mode, set the number of columns and rows or the frame size, and export. Each frame is saved as a separate PNG.",
      },
      {
        question: "Why use power-of-two sizes?",
        answer:
          "Some older GPUs and game engines handle textures with sizes like 256, 512, or 1024 more efficiently. Enable the option if your engine recommends it.",
      },
      { question: "Are my images uploaded?", answer: privacyAnswer },
    ],
  },
  "image-diff": {
    title: "Image Diff – Compare Two Images Online and Highlight Differences",
    intro:
      "Image Diff compares two or more images to find visual differences. Use a draggable reveal slider, an opacity overlay, or a pixel difference heatmap that marks every changed pixel. It works well for visual regression testing, checking design changes, and comparing exports or compression results. Switch between pair, grid, and single-row views, zoom in, and export the diff as PNG.",
    steps: [
      "Add two or more images.",
      "Pick the images to compare with A/B selection.",
      "Use the slider, overlay, or heatmap mode to find differences.",
      "Zoom into details and export the difference image as PNG.",
    ],
    faq: [
      {
        question: "How do I find the differences between two images?",
        answer:
          "Load both images and switch to the difference heatmap. Pixels that changed are highlighted, and identical areas stay dark.",
      },
      {
        question: "Is there a size or image limit?",
        answer: "The tool does not set an upload size or image count limit. Only your device memory limits it.",
      },
      { question: "Are my images uploaded?", answer: privacyAnswer },
    ],
  },
  "env-converter": {
    title: ".env to JSON, YAML, Docker & Kubernetes Converter",
    intro:
      ".env Converter turns a .env file into JSON, YAML, TOML, a docker-compose environment block, a Kubernetes ConfigMap or Secret, GitHub Actions env syntax, docker run -e flags, or shell export lines. It also flattens nested JSON, YAML, or TOML back into .env format. Quotes, multi-line values, ${VAR} expansion, and duplicate keys are handled, secrets can be masked, and you can generate a .env.example file with values removed.",
    steps: [
      "Paste your .env file, or paste JSON / YAML / TOML to convert in the other direction.",
      "Choose the output format, such as Kubernetes Secret or docker-compose.",
      "Turn on secret masking if you are going to share the output.",
      "Copy the result, or generate a .env.example for your repository.",
    ],
    faq: [
      {
        question: "How do I convert a .env file to a Kubernetes Secret?",
        answer:
          "Paste the .env content and choose Kubernetes Secret. The tool outputs a Secret manifest with base64-encoded values that you can apply with kubectl.",
      },
      {
        question: "How do I create a .env.example file?",
        answer:
          "Paste your .env and choose the .env.example output. Keys are kept and values are removed, so the file is safe to commit.",
      },
      { question: "Are my secrets uploaded?", answer: privacyAnswer },
    ],
  },
  "csp-builder": {
    title: "Content Security Policy (CSP) Generator & Evaluator",
    intro:
      "CSP Builder helps you write and check a Content-Security-Policy header. Start from a preset (strict nonce-based, static site, or SPA) and adjust each directive visually. Paste an existing policy to get an A–F grade with warnings for XSS bypasses, unsafe-inline, unsafe-eval, wildcard sources, and missing object-src, base-uri, or frame-ancestors. Generate script hashes and nonces, and export ready-to-use configuration for Nginx, Apache, Caddy, Express, Netlify, Vercel, and Cloudflare.",
    steps: [
      "Choose a preset that matches your site, or paste an existing policy to analyze it.",
      "Adjust directives such as script-src, style-src, and connect-src.",
      "Review the grade and fix the reported weaknesses.",
      "Generate hashes or nonces for inline scripts and copy the config for your server or host.",
    ],
    faq: [
      {
        question: "What is a good Content Security Policy?",
        answer:
          "A strong policy uses nonces or hashes for scripts instead of 'unsafe-inline', sets object-src 'none' and base-uri 'none' or 'self', and restricts frame-ancestors. The strict nonce preset follows these recommendations.",
      },
      {
        question: "How do I add a CSP header in Nginx?",
        answer:
          "Build the policy, choose the Nginx export, and add the generated add_header Content-Security-Policy line to your server block.",
      },
      {
        question: "Why is 'unsafe-inline' a problem?",
        answer:
          "It allows any inline script to run, which makes most XSS attacks possible again and removes much of the protection CSP provides.",
      },
    ],
  },
  "sqlite-studio": {
    title: "SQLite Viewer & Editor Online – Open .db Files in the Browser",
    intro:
      "SQLite Studio opens SQLite database files (.db, .sqlite, .sqlite3) directly in your browser using SQLite compiled to WebAssembly. Browse tables and views in the schema explorer, run SQL queries in an editor, edit data, and export results as CSV or JSON. Nothing needs to be installed, and the database file never leaves your device.",
    steps: [
      "Open a .db, .sqlite, or .sqlite3 file, or create a new empty database.",
      "Browse tables, columns, and indexes in the schema explorer.",
      "Write SQL in the editor and run it to see results in a table.",
      "Export query results as CSV or JSON, or download the modified database.",
    ],
    faq: [
      {
        question: "How do I open a .db file without installing software?",
        answer:
          "If it is a SQLite database, open it in SQLite Studio. The SQLite engine runs in the browser through WebAssembly, so no installation is required.",
      },
      {
        question: "Can I edit the database and save it?",
        answer: "Yes. Run INSERT, UPDATE, DELETE, or schema changes, then download the updated database file.",
      },
      { question: "Is my database uploaded?", answer: privacyAnswer },
    ],
  },
  "subtitle-editor": {
    title: "Subtitle Editor Online – Edit & Convert SRT, VTT and ASS",
    intro:
      "Subtitle Editor lets you edit and convert subtitle files in the browser. It supports SRT, WebVTT, and ASS, shows a synced video preview and a visual timeline, and can shift all timings at once to fix subtitles that are out of sync. Split and merge cues, search and replace text, detect overlapping cues, and convert between formats.",
    steps: [
      "Open a subtitle file, and optionally a video to preview it with.",
      "Edit text and timings in the list or on the timeline.",
      "Use bulk time shift if the subtitles appear too early or too late.",
      "Fix any overlaps reported by the tool and export in SRT, VTT, or ASS format.",
    ],
    faq: [
      {
        question: "How do I fix subtitles that are out of sync?",
        answer:
          "Load the subtitle file and the video, find how many seconds the subtitles are early or late, and apply a bulk time shift to every cue.",
      },
      {
        question: "How do I convert SRT to VTT?",
        answer: "Open the SRT file and export it as WebVTT. Timings and text are converted to the VTT format.",
      },
      { question: "Are my files uploaded?", answer: privacyAnswer },
    ],
  },
  "regex-tester": {
    title: "Regex Tester – Test Regular Expressions Online (JavaScript)",
    intro:
      "Regex Tester lets you write a regular expression and see matches in your test text as you type. It uses the JavaScript regex engine and supports the g, i, m, s, and u flags, capture groups, named groups, and lookahead and lookbehind. Each match and capture group is listed, and a quick reference explains common tokens.",
    steps: [
      "Enter your pattern in the pattern field.",
      "Toggle flags such as g (global), i (case-insensitive), m (multiline), s (dotAll), and u (unicode).",
      "Paste the text you want to search into the test string area.",
      "Review the highlighted matches and the list of capture groups.",
    ],
    faq: [
      {
        question: "Which regex flavor does this use?",
        answer:
          "It uses the JavaScript (ECMAScript) engine built into your browser. Most syntax is shared with PCRE, Python, and Go, but some features such as possessive quantifiers are not available.",
      },
      {
        question: "How do named capture groups work?",
        answer: "Write (?<name>...) to name a group. The match list shows the value captured under each name.",
      },
      {
        question: "What does the s flag do?",
        answer: "The s (dotAll) flag makes the dot . also match line break characters.",
      },
    ],
  },
  jwt: {
    title: "JWT Decoder & Encoder – Decode and Sign JSON Web Tokens",
    intro:
      "The JWT tool decodes JSON Web Tokens to show the header and payload, and creates signed tokens. It supports HS256, HS384, HS512 (shared secret), RS256, RS384, RS512 (RSA), and ES256, ES384, ES512 (ECDSA) with keys in PEM or JWK format. Decoding shows claims such as sub, iat, and exp, so you can quickly see who a token was issued for and when it expires.",
    steps: [
      "Paste a token to decode it and see its header and payload.",
      "To create a token, edit the header and payload JSON.",
      "Choose an algorithm and enter a secret or key.",
      "Copy the signed token.",
    ],
    faq: [
      {
        question: "Is it safe to paste a JWT here?",
        answer:
          "Decoding and signing happen locally in your browser, and the token is not sent to a server. Still, avoid sharing production tokens anywhere you do not need to.",
      },
      {
        question: "Is a JWT encrypted?",
        answer:
          "No. A standard signed JWT (JWS) is only base64url-encoded, so anyone can read the payload. The signature only proves it was not changed.",
      },
      {
        question: "What is the difference between HS256 and RS256?",
        answer:
          "HS256 uses one shared secret to sign and verify. RS256 signs with an RSA private key and verifies with the public key, so verifiers never need the signing secret.",
      },
    ],
  },
  base64: {
    title: "Base64 Encode & Decode – Also Base62, Base58, Base32, Base85",
    intro:
      "Base Encoding converts text to and from Base64, Base64URL, Base62, Base58, Base32, and Base85 (Ascii85). Base64 is used in data URLs, email attachments, and HTTP Basic Auth. Base58 is common in Bitcoin addresses, Base32 in TOTP secrets, and Base85 in PDF and Git binary patches. Encoding and decoding update instantly.",
    steps: [
      "Choose the encoding, for example Base64.",
      "Type or paste text in the input to encode it.",
      "Paste encoded text to decode it back.",
      "Copy the result.",
    ],
    faq: [
      {
        question: "Is Base64 encryption?",
        answer: "No. Base64 is an encoding that anyone can reverse. Do not use it to protect secrets.",
      },
      {
        question: "What is the difference between Base64 and Base64URL?",
        answer:
          "Base64URL replaces + and / with - and _ and usually omits = padding, so the result is safe in URLs and file names. JWTs use Base64URL.",
      },
      { question: "Is my data uploaded?", answer: privacyAnswer },
    ],
  },
  "json-toolkit": {
    title: "JSON Toolkit – JSONPath, JSON Schema Validator & JSON to TypeScript/Go",
    intro:
      "JSON Toolkit combines several JSON tools in one place. Query documents with JSONPath filters, validate JSON against a JSON Schema (Draft 2020-12 or Draft-07) with detailed error paths, infer a schema from sample data, and generate TypeScript interfaces, Go structs, or Rust serde structs from an example payload.",
    steps: [
      "Paste your JSON document.",
      "Pick a mode: JSONPath query, schema validation, schema inference, or code generation.",
      "Enter a JSONPath expression or a schema, or choose the target language.",
      "Copy the result.",
    ],
    faq: [
      {
        question: "How do I generate TypeScript types from JSON?",
        answer:
          "Paste a sample JSON response, choose TypeScript, and copy the generated interfaces. Nested objects become separate interfaces.",
      },
      {
        question: "Which JSON Schema versions are supported?",
        answer: "Draft 2020-12 and Draft-07, with error messages that show the exact path of each failure.",
      },
      { question: "Is my JSON uploaded?", answer: privacyAnswer },
    ],
  },
  "ssh-key": {
    title: "SSH Key Generator – Ed25519, ECDSA & RSA Keys and Fingerprints",
    intro:
      "SSH Key creates new SSH key pairs in the same OpenSSH format as ssh-keygen: Ed25519, ECDSA on the P-256, P-384, and P-521 curves, or RSA 3072 and 4096. It also inspects existing keys. Paste a public key, an authorized_keys file, an OpenSSH private key, or a PEM key from OpenSSL to see its type, size, and the SHA256 and MD5 fingerprints that servers and GitHub show, and convert PEM keys to OpenSSH format. Keys are generated with your browser's Web Crypto API.",
    steps: [
      "Choose a key type. Ed25519 is the best default; pick RSA only for old servers.",
      "Add a comment such as your email or machine name, then generate the key.",
      "Download both files into ~/.ssh and run chmod 600 on the private key.",
      "Add a passphrase with ssh-keygen -p, then copy the public key to the server or GitHub.",
      "To check a key, switch to Inspect and paste it or open the file.",
    ],
    faq: [
      {
        question: "Which SSH key type should I use?",
        answer:
          "Ed25519 is short, fast, and supported by OpenSSH 6.5 and later, GitHub, GitLab, and most servers. Use ECDSA P-256 if a system requires NIST curves, and RSA 3072 or 4096 only for legacy systems.",
      },
      {
        question: "How do I find the fingerprint of an SSH key?",
        answer:
          "Paste the public or private key in Inspect mode. The SHA256 fingerprint matches ssh-keygen -lf and the value GitHub shows in your SSH key settings. The MD5 form matches ssh-keygen -E md5 -lf.",
      },
      {
        question: "Why is there no passphrase option?",
        answer:
          "Encrypting OpenSSH keys requires the bcrypt KDF, which this tool does not implement. Add a passphrase after downloading with ssh-keygen -p -f ~/.ssh/id_ed25519.",
      },
      {
        question: "Is it safe to generate a private key in a browser?",
        answer:
          "The key is generated with the browser's cryptographic random number generator and never leaves the page. For keys that protect critical systems, generating them on the machine that will use them with ssh-keygen is still the most conservative choice.",
      },
    ],
  },
  "curl-converter": {
    title: "cURL to Code Converter – Python, JavaScript, Go, PHP & More",
    intro:
      "cURL to Code turns a curl command into working code in more than 30 languages and libraries, including fetch, axios, Python requests, Go net/http, Rust reqwest, PHP, Java, Kotlin, C#, PowerShell, Swift, Dart, Ruby, HTTPie, and Ansible. Browser DevTools can copy any network request as cURL, so this is the fastest way to reproduce an API call in your own code. Headers, query strings, JSON and form bodies, basic auth, and cookies are converted.",
    steps: [
      "In browser DevTools, right-click a request in the Network tab and choose Copy as cURL.",
      "Paste the command into the input.",
      "Choose a language or library.",
      "Copy or download the generated code. Warnings list curl options that the target cannot express.",
    ],
    faq: [
      {
        question: "How do I convert curl to Python?",
        answer: "Paste the curl command and select Python (requests). The output builds headers, params, and json or data arguments for requests.",
      },
      {
        question: "Is the request sent when I convert it?",
        answer: "No. The command is only parsed and translated in your browser. Nothing is sent to the URL in the command or to any other server.",
      },
      {
        question: "Why do I get a warning about an ignored option?",
        answer:
          "Some curl options, such as certain proxy or TLS settings, have no equivalent in the chosen library. The generated code still works for the rest of the request.",
      },
    ],
  },
  "text-stats": {
    title: "Word Counter – Characters, Reading Time & Readability Score",
    intro:
      "Text Statistics counts words, characters with and without spaces, sentences, paragraphs, and lines as you type. It estimates reading time at 238 words per minute and speaking time at 150, and calculates the Flesch reading ease, Flesch–Kincaid grade level, Gunning fog index, and Coleman–Liau index. It shows how the text fits common limits such as tweets, SMS, and meta descriptions, and lists the most repeated words and two-word phrases so you can spot overused terms.",
    steps: [
      "Type or paste your text, or open a text file.",
      "Read the counts and reading time at the top.",
      "Check the readability scores and the length limits.",
      "Use the word frequency list to find repeated words; hide common words to focus on keywords, and export the list as CSV.",
    ],
    faq: [
      {
        question: "How is reading time calculated?",
        answer: "Word count divided by 238 words per minute, the average silent reading speed for adults reading English non-fiction. Speaking time uses 150 words per minute.",
      },
      {
        question: "What is a good Flesch reading ease score?",
        answer:
          "60 to 70 is plain English that most adults read easily. Higher is easier. Scores under 30 are very difficult and typical of academic or legal writing.",
      },
      {
        question: "Does it work for languages other than English?",
        answer:
          "Word, sentence, and character counts work for most languages, including those without spaces between words. Readability formulas are designed for English, so treat them as rough guides for other languages.",
      },
      { question: "Is my text uploaded anywhere?", answer: privacyAnswer },
    ],
  },
  "password-strength": {
    title: "Password Strength Checker – How Long to Crack My Password?",
    intro:
      "Password Strength estimates how many guesses an attacker needs to crack a password, then shows the time for online and offline attacks. Instead of only counting uppercase letters and symbols, it looks for the patterns cracking tools try first: the 10,000 most common passwords, dictionary words, letter swaps like @ for a, keyboard walks like qwerty, sequences, repeats, dates, and your own name or email. It also generates diceware passphrases from the EFF wordlist.",
    steps: [
      "Type a password. It is checked on this page and never sent anywhere.",
      "Optionally add your name, email, or the site name; passwords containing them are easier to guess.",
      "Review the score, crack times, and the parts an attacker would recognize.",
      "Generate a passphrase if you need something strong that is easy to type and remember.",
    ],
    faq: [
      {
        question: "Is P@ssw0rd1! a strong password?",
        answer:
          "No. Swapping letters for look-alike symbols and adding a digit or ! at the end are the first rules cracking tools apply. The checker recognizes it as a common password with substitutions.",
      },
      {
        question: "How long should a passphrase be?",
        answer:
          "Five random words from the 7,776-word EFF list give about 65 bits of entropy, enough for most accounts. Use six or more words for a password manager master password or disk encryption.",
      },
      {
        question: "Why do the crack times differ so much?",
        answer:
          "Websites limit login attempts, so online attacks are slow. If a site's password database leaks, attackers can guess offline as fast as their hardware and the hash function allow, which can be billions of guesses per second for fast hashes like MD5.",
      },
      { question: "Is my password sent anywhere?", answer: privacyAnswer },
    ],
  },
  "token-counter": {
    title: "Token Counter – Count GPT Tokens and Estimate API Cost",
    intro:
      "Token Counter tokenizes text with the same encodings OpenAI models use: o200k_base for GPT-5, GPT-4.1, GPT-4o, o3, o4-mini, and gpt-oss, and cl100k_base for GPT-4 and GPT-3.5 Turbo. It shows the exact token count, highlights each token so you can see how text is split, compares the length against each model's context window, and estimates cost from the prices you enter. The tokenizer runs in your browser.",
    steps: [
      "Paste a prompt or open a file.",
      "Pick the tokenizer for your model.",
      "Check the token count and context window usage.",
      "Enter input and output prices per million tokens to estimate the cost per request.",
    ],
    faq: [
      {
        question: "How many words is 1,000 tokens?",
        answer: "In English, 1,000 tokens is about 750 words. Code, numbers, and other languages usually need more tokens per word.",
      },
      {
        question: "Can I count tokens for Claude or Gemini?",
        answer:
          "Their tokenizers are different, so the count here is an estimate, usually within 10 to 20 percent. Use the provider's own token counting API when you need exact numbers.",
      },
      { question: "Is my text sent to OpenAI?", answer: privacyAnswer },
    ],
  },
  spreadsheet: {
    title: "XLSX Viewer & Editor Online – Open Excel Files in the Browser",
    intro:
      "Spreadsheet opens Excel workbooks (.xlsx) and CSV or TSV files without Excel or an account. Formulas are calculated as you type. Drag column and row borders to resize them, format and merge cells, freeze rows, and undo changes. Save the workbook as .xlsx or export the current sheet as CSV or JSON.",
    steps: [
      "Open an .xlsx, .csv, or .tsv file, or start typing in the empty workbook.",
      "Drag the border between two column letters or row numbers to change the size.",
      "Use the toolbar for number formats, fonts, colors, borders, and alignment. Right-click for rows and columns.",
      "Select a range to see its count, sum, average, minimum, and maximum below the sheet.",
      "Choose Export to save the workbook as XLSX, or the current sheet as CSV or JSON.",
    ],
    faq: [
      { question: "Are formulas calculated?", answer: "Yes. Results update when you change a cell. The engine is IronCalc, which supports most common Excel functions but not all of them." },
      { question: "What is lost when I edit an Excel file?", answer: "Images, charts, comments, pivot tables, macros, drop-down lists, filters, and sheet protection are not kept. The tool warns you when a file has them, so keep the original." },
      { question: "Can I open old .xls files?", answer: "No. Save them as .xlsx in Excel or LibreOffice first. Password-protected workbooks are also not supported." },
      { question: "How do I convert Excel to JSON?", answer: "Open the workbook, pick a sheet, and export JSON. The first row becomes the keys, and each following row becomes an object." },
      { question: "Is my spreadsheet uploaded?", answer: privacyAnswer },
    ],
  },
  webhook: {
    title: "Webhook Signature Verifier – GitHub, Stripe, Slack, Shopify",
    intro:
      "Check whether a webhook signature matches its secret and body. When it does not, the tool tries common causes, such as reformatted JSON, a changed line break, or a secret in the wrong encoding.",
    steps: [
      "Choose the service that sent the webhook.",
      "Paste the secret and the signature header.",
      "Paste the raw request body and read the result.",
    ],
    faq: [
      { question: "Why does my signature not match?", answer: "Most often the body was parsed and formatted again before the check. The signature covers the exact bytes that were sent, so use the raw request body." },
      { question: "Why is a valid signature rejected by my server?", answer: "Stripe, Slack, and Standard Webhooks also sign the time. Libraries usually reject messages older than five minutes." },
      { question: "Is my secret uploaded?", answer: privacyAnswer },
    ],
  },
  "stack-trace": {
    title: "Stack Trace Decoder – Read Minified JavaScript Errors with Source Maps",
    intro:
      "Paste an error from a minified JavaScript app and add its source maps to see the original files, lines, and code.",
    steps: [
      "Paste the stack trace.",
      "Add the .map files. The tool lists the files that still need one.",
      "Open a step to see the original code around it.",
    ],
    faq: [
      { question: "Which source maps work?", answer: "Version 3 source maps, as separate files or inside a JavaScript file. The map must come from the same build as the error." },
      { question: "Why is there no code?", answer: "Some source maps leave out the source code. You still get the file name and line." },
      { question: "Are my source maps uploaded?", answer: privacyAnswer },
    ],
  },
  "mail-headers": {
    title: "Email Header Analyzer – Route, Delays, SPF, DKIM, and DMARC",
    intro:
      "Paste the headers of an email to see each server it passed, where it was delayed, and whether SPF, DKIM, and DMARC passed. You can also check SPF and DMARC records for mistakes.",
    steps: [
      "Open the original message in your mail app and copy it.",
      "Paste it here and read the checks.",
      "Look at the route to find slow steps.",
    ],
    faq: [
      { question: "Does a pass mean the email is safe?", answer: "No. It means the sending domain is genuine. A scammer can own a domain that passes every check." },
      { question: "Does it verify the DKIM signature?", answer: "No. It shows the result that the receiving mail server reported." },
      { question: "Is my email uploaded?", answer: privacyAnswer },
    ],
  },
  "query-plan": {
    title: "PostgreSQL EXPLAIN Visualizer – Find Slow Steps",
    intro:
      "Paste the output of EXPLAIN to see the plan as a tree. The tool shows the time of each step and points out wrong row estimates, large table scans, and work that did not fit in memory.",
    steps: [
      "Run EXPLAIN (ANALYZE, BUFFERS) before your query.",
      "Paste the text or JSON output.",
      "Start with the longest bar and the points to check.",
    ],
    faq: [
      { question: "Is EXPLAIN ANALYZE safe?", answer: "It runs the query. For INSERT, UPDATE, or DELETE, run it inside a transaction and roll it back." },
      { question: "Does it support MySQL?", answer: "No. It reads PostgreSQL plans." },
      { question: "Is my query plan uploaded?", answer: privacyAnswer },
    ],
  },
  "data-query": {
    title: "Query Parquet, CSV, and JSON with SQL Online",
    intro:
      "Open Parquet, CSV, and JSON files and query them with SQL. DuckDB runs in your browser, so you can filter, group, and join files without a database.",
    steps: [
      "Open one or more files. Each file becomes a table.",
      "Write a query and press Ctrl/⌘+Enter.",
      "Export the full result as CSV, JSON, or Parquet.",
    ],
    faq: [
      { question: "How large can a file be?", answer: "Files are read in parts, but results must fit in browser memory. Parquet files work best for large data." },
      { question: "What is downloaded?", answer: "The first use downloads DuckDB, about 36 MB. For Parquet and JSON files DuckDB also downloads a reader from extensions.duckdb.org." },
      { question: "Is my data uploaded?", answer: "No. Queries run in your browser and your files are not sent. Only the DuckDB engine and its readers are downloaded." },
    ],
  },
  "webusb-tester": {
    title: "WebUSB Tester – USB Descriptor Viewer & Transfer Tool",
    intro:
      "WebUSB Tester connects to USB devices from the browser using the WebUSB API. It lists the device's vendor and product IDs, manufacturer, serial number, class, and interfaces with their endpoints. Claim an interface to send and receive bulk or interrupt transfers as hex, text, decimal, or Base64, or send standard, class, and vendor control transfers. It is handy for testing firmware on microcontrollers and custom USB gadgets without writing a host program.",
    steps: [
      "Open the page in Chrome, Edge, or another Chromium browser over HTTPS.",
      "Click Add device and pick the device in the browser prompt. Enter a vendor ID to narrow the list.",
      "Open the device, then claim an interface that has the endpoints you need.",
      "Send data to an OUT endpoint, read from an IN endpoint once or continuously, or send a control transfer.",
    ],
    faq: [
      {
        question: "Why do I get Access denied when opening or claiming?",
        answer:
          "Another driver owns the device or interface. On Windows, install the WinUSB driver for it, for example with Zadig. On Linux, add a udev rule that gives your user access. Browsers also block classes such as HID, mass storage, audio, and video for WebUSB.",
      },
      {
        question: "Can I use this with a keyboard, mouse, or USB drive?",
        answer: "No. Those classes are protected and handled by the operating system. Use the WebHID tester for HID devices.",
      },
      {
        question: "Which browsers support WebUSB?",
        answer: "Chrome, Edge, Opera, and other Chromium browsers on desktop and Android. Firefox and Safari do not support it.",
      },
    ],
  },
  "webhid-tester": {
    title: "WebHID Tester – View and Send HID Reports in the Browser",
    intro:
      "WebHID Tester connects to Human Interface Devices such as game controllers, macro pads, LED controllers, and custom firmware using the WebHID API. It shows each collection's usage page and the input, output, and feature report IDs with their sizes, logs input reports live as you press buttons or move controls, and sends output and feature reports in hex, text, decimal, or Base64.",
    steps: [
      "Open the page in desktop Chrome or Edge.",
      "Choose a filter, click Add device, and pick the device.",
      "Open it and use the controls on the device to see input reports.",
      "Send an output or feature report, or read a feature report by its ID.",
    ],
    faq: [
      {
        question: "Why is my keyboard or mouse not listed?",
        answer: "Browsers hide keyboards and mice from WebHID so websites cannot capture typing. Use the Input Tester to see key and mouse events instead.",
      },
      {
        question: "Should the report ID be part of the data?",
        answer: "No. Enter the report ID in its own field and only the payload bytes in the data box. Devices without numbered reports use report ID 0.",
      },
    ],
  },
  "webnfc-tester": {
    title: "NFC Reader & Writer Online – Read and Write NFC Tags",
    intro:
      "The NFC tool reads and writes NFC tags using Web NFC in Chrome on Android. Scanning shows the tag's serial number and every NDEF record: URLs, text with its language, MIME data such as JSON, and smart posters, as readable text and as hex bytes. Writing puts a URL, text, Wi-Fi details, or JSON on a tag, for example to make a tag that opens a website when tapped.",
    steps: [
      "Open the page in Chrome on an Android phone with NFC turned on.",
      "Tap Start scanning and allow NFC access.",
      "Hold a tag against the back of the phone to read it.",
      "To write, choose the content type, fill it in, tap Write to tag, and hold the tag against the phone.",
    ],
    faq: [
      {
        question: "Does this work on iPhone?",
        answer: "No. Safari and other iOS browsers do not support Web NFC. It also does not work on desktop computers.",
      },
      {
        question: "Why can a tag be detected but not read?",
        answer: "The tag may be empty, not formatted for NDEF, password-protected, or a type the phone cannot read, such as some MIFARE Classic tags.",
      },
    ],
  },
  benchmark: {
    title: "Browser Benchmark – Test CPU, GPU and Storage Speed Online",
    intro:
      "Benchmark measures this device from inside the browser. The CPU test runs integer, floating-point, memory, sort, and JSON workloads in Web Workers, first on one thread and then on all cores, and turns them into single-thread and multi-thread scores. The GPU test renders a demanding 1080p shader with WebGL 2 and runs a WebGPU compute shader when available. The storage test writes and reads 32 MB in the Origin Private File System and IndexedDB.",
    steps: [
      "Close other tabs and plug in a laptop to reduce noise.",
      "Run the CPU test. It takes about 15 seconds.",
      "Run the GPU and storage tests if you want those numbers too.",
      "Compare with earlier runs in the history table.",
    ],
    faq: [
      {
        question: "Can I compare my score with other computers?",
        answer: "Roughly. Scores are scaled so a 2023 mid-range laptop in Chrome is about 1000, but different browsers, power modes, and background load change results.",
      },
      {
        question: "Why is the multi-thread score not the single score times the number of cores?",
        answer: "Efficiency cores, hyper-threading, shared memory bandwidth, and thermal limits all reduce scaling. A ratio well below the core count is normal.",
      },
    ],
  },
  "reaction-time": {
    title: "Reaction Time Test – How Fast Are Your Reflexes?",
    intro:
      "The reaction time test measures how quickly you respond to a signal. Wait for the box to turn green, or for a beep in sound mode, then click, tap, or press Space. After five rounds you get your average, median, best time, and spread, and your all-time best is saved in this browser. The signal appears after a random delay so it cannot be predicted.",
    steps: [
      "Choose Visual or Sound.",
      "Click the box to start and wait without clicking.",
      "Click as soon as the box turns green or you hear the beep.",
      "Repeat for five rounds to see your results.",
    ],
    faq: [
      {
        question: "What is a good reaction time?",
        answer: "Most adults score 200 to 300 ms for a visual signal. Under 200 ms is very fast. Sound reactions are usually 20 to 40 ms quicker.",
      },
      {
        question: "Does my monitor or mouse affect the result?",
        answer: "Yes. Display refresh, input lag, and wireless devices each add a few milliseconds, and Bluetooth headphones can add 100 ms or more in sound mode.",
      },
    ],
  },
  "text-to-speech": {
    title: "Text to Speech Online – Read Text Aloud with Natural Voices",
    intro:
      "Text to Speech reads any text aloud using the voices available in your browser and operating system, often dozens of languages and accents. Choose a voice, set the speed, pitch, and volume, and follow along as each word is highlighted. Long texts are spoken sentence by sentence so playback does not stop halfway.",
    steps: [
      "Type or paste text, or open a .txt file.",
      "Pick a language and a voice.",
      "Adjust speed and pitch.",
      "Press Read aloud. Pause, resume, or stop at any time.",
    ],
    faq: [
      {
        question: "Why are the voices different on each device?",
        answer: "The tool uses voices installed by your operating system and browser. Windows, macOS, Android, and Chrome each provide their own set, and you can install more in your system's language settings.",
      },
      {
        question: "Can I download the audio as MP3?",
        answer: "No. Browsers do not let websites record their built-in voices. Use your operating system's speech feature to save audio files.",
      },
      {
        question: "Is my text sent anywhere?",
        answer: "Voices marked as local run on your device. Voices marked online may send the text to your browser vendor's speech service to generate audio.",
      },
    ],
  },
  "image-ocr": {
    title: "Image to Text (OCR) – Extract Text from Screenshots and Photos",
    intro:
      "Image OCR reads the text in a picture and turns it into editable text. It runs Tesseract in your browser, supports 18 languages including Turkish, Arabic, Chinese, and Japanese, and lets you combine up to three when a document mixes languages. Small screenshots and dark-mode images are enhanced automatically. Word boxes colored by confidence show where recognition may be wrong.",
    steps: [
      "Drop an image, choose a file, or press Ctrl+V to paste a screenshot.",
      "Select the language or languages in the image.",
      "Wait for recognition. The first run downloads the language data.",
      "Check the low-confidence words, edit the text if needed, and copy or download it.",
    ],
    faq: [
      {
        question: "Can I recognize text in just part of an image?",
        answer: "Choose Select area above the image, draw a rectangle, then choose Extract selection. Clear selection to return to full-image OCR.",
      },
      {
        question: "How do I copy text from a screenshot?",
        answer: "Take the screenshot, then press Ctrl+V (⌘V on Mac) on this page. The text is recognized automatically and can be copied with one click.",
      },
      {
        question: "Can it read handwriting?",
        answer: "Not reliably. Tesseract is designed for printed text. Clear, typed text at a good resolution gives the best results.",
      },
      { question: "Is my image uploaded?", answer: privacyAnswer },
    ],
  },
  "model-viewer": {
    title: "Online 3D Viewer – Open glTF, FBX, OBJ, STL, STEP, IFC and More",
    intro:
      "3D Viewer opens 3D models directly in your browser without installing software or uploading files. It supports game and animation formats (glTF/GLB, FBX, Collada, USDZ, 3DS, LightWave), 3D printing formats (STL, 3MF, AMF, OBJ, PLY), CAD formats (STEP, IGES, BREP, Rhino 3DM), BIM models (IFC), point clouds and Gaussian splats, molecules (PDB), G-code tool paths, and BVH motion capture. Orbit and zoom, switch between shaded, clay, wireframe, and normal views, see triangle counts and dimensions, show or hide parts in the scene tree, play animations, and export the model to GLB, STL, OBJ, or PLY.",
    steps: [
      "Drop the model file onto the page. For OBJ, glTF, FBX, and similar formats, drop the textures and .mtl or .bin files together with it.",
      "Drag to orbit, right-drag or Shift-drag to pan, and scroll to zoom. Use Front, Side, Top, and 3D for standard views.",
      "Check the stats, dimensions, and scene tree, and switch to Z up if a CAD model appears lying down.",
      "Save a screenshot or export the model to another format.",
    ],
    faq: [
      {
        question: "Why does my OBJ or glTF model have no textures?",
        answer:
          "The model refers to separate image and material files. Select or drop all of them together with the model file. The viewer lists any referenced files that are missing.",
      },
      {
        question: "How do I convert STEP to STL?",
        answer:
          "Open the STEP file, wait for it to be triangulated, then choose STL under Export. STL contains triangles only; point clouds, curves, textures, and animations are not included.",
      },
      {
        question: "Are large CAD and BIM files supported?",
        answer:
          "Yes, within your device's memory. STEP, IGES, and BREP use OpenCascade (a 7 MB download on first use), Rhino files use rhino3dm, and IFC uses web-ifc. Everything runs locally in WebAssembly.",
      },
      {
        question: "Can I open a Blender .blend file?",
        answer: "Export the scene as GLB in Blender first. The viewer does not read Blender project files directly.",
      },
      { question: "Are my models uploaded?", answer: privacyAnswer },
    ],
  },
  "js-playground": {
    title: "JavaScript Playground – Run JS Online with a Console",
    intro:
      "JS Playground runs JavaScript in your browser and shows the output in a console: console.log, console.table, errors with stack traces, timers, and the value of the last expression, like a REPL. Top-level await works, packages can be imported from esm.sh, and a preview pane lets you build small pages with DOM APIs. Code runs in a sandboxed frame with its own origin, so it cannot read this site's storage, and long-running code is stopped after ten seconds.",
    steps: [
      "Write code in the editor, or load an example.",
      "Press Run or Ctrl/⌘ + Enter. Turn on Run as I type for instant feedback.",
      "Read logs, tables, errors, and the final result in the console.",
      "Import packages with import { x } from \"https://esm.sh/package\" and show the page preview for DOM experiments.",
    ],
    faq: [
      {
        question: "Can I use npm packages?",
        answer: "Yes. Import them from esm.sh, jsDelivr, or unpkg with a full URL, for example import _ from \"https://esm.sh/lodash-es\".",
      },
      {
        question: "Is it safe to run untrusted code here?",
        answer:
          "The code runs in an iframe sandbox with an opaque origin, so it cannot access this site's cookies, storage, or page. It can still make HTTPS requests from your browser and use your CPU, so only run code you understand.",
      },
      {
        question: "Is TypeScript supported?",
        answer: "Not yet. The playground runs plain JavaScript as supported by your browser.",
      },
    ],
  },
  "tuner-metronome": {
    title: "Online Tuner & Metronome – Guitar, Bass, Ukulele, Violin",
    intro:
      "Tuner & Metronome listens to your instrument through the microphone and shows whether each string is too low, too high, or in tune. It supports guitar, bass, ukulele, violin, viola, and cello, plus a chromatic mode for any note. The metronome runs from 20 to 300 BPM with accents, subdivisions, and tap tempo.",
    steps: [
      "On the Tuner tab, choose your instrument and select Start. Allow microphone access.",
      "Play one string and turn its peg until the needle is in the green area.",
      "Select a string button to hear its note and tune only that string.",
      "On the Metronome tab, set the tempo or tap the beat, and select Start.",
    ],
    faq: [
      { question: "Is my microphone recorded?", answer: "No. The sound is analyzed on your device to find the note. It is not recorded or uploaded." },
      { question: "Why does the tuner jump between notes?", answer: "Background noise and several strings ringing together confuse it. Play one string at a time, close to the microphone." },
    ],
  },
  "docker-compose": {
    title: "Docker Run to Compose Converter – and Compose to Docker Run",
    intro:
      "Docker Run ↔ Compose turns docker run commands into a compose.yaml file, and turns Compose files back into docker run commands. It handles ports, volumes, environment variables, networks, health checks, GPUs, logging, and resource limits, and lists anything that has no equivalent.",
    steps: [
      "Paste one or more docker run commands, or switch direction and paste a Compose file.",
      "Read the points to check below the result.",
      "Turn on “Use existing volumes and networks” if the containers already have data.",
      "Copy or download the result.",
    ],
    faq: [
      { question: "Will I lose my data when I move to Compose?", answer: "Compose adds the project name to volume names, so by default it creates new, empty volumes. Turn on “Use existing volumes and networks” to keep using the current ones." },
      { question: "Does it convert depends_on?", answer: "docker run has no equivalent. The commands are listed in dependency order, but they do not wait for health checks." },
      { question: "Are my commands uploaded?", answer: privacyAnswer },
    ],
  },
  "binary-decoder": {
    title: "Protobuf Decoder Without Schema – MessagePack & CBOR to JSON",
    intro:
      "This decoder turns Protobuf, MessagePack, and CBOR data into readable text. Protobuf works without a schema: you see field numbers and each way a value can be read. Add a .proto file to get names and exact types. gRPC message framing is removed automatically.",
    steps: [
      "Choose the format.",
      "Paste hex or Base64, or open a binary file.",
      "For Protobuf, add a .proto schema if you have one and choose the message type.",
      "Read or copy the decoded data.",
    ],
    faq: [
      { question: "Can I decode Protobuf without the .proto file?", answer: "Yes, but only partly. The data contains field numbers and raw values, not names or exact types, so each value is shown in every likely way." },
      { question: "Is my data uploaded?", answer: privacyAnswer },
    ],
  },
  "openapi-viewer": {
    title: "OpenAPI Viewer – Open Swagger Files Online",
    intro:
      "OpenAPI Viewer opens OpenAPI 3.x and Swagger 2.0 documents from a file, a URL, or pasted text. Browse endpoints by tag, inspect parameters, request bodies, responses, and nested schemas, and open a ready-made request in the HTTP Client.",
    steps: [
      "Open a JSON or YAML file, paste it, or enter its URL.",
      "Filter the list and choose an endpoint.",
      "Expand the schemas and examples you need.",
      "Select Open in HTTP Client to try the request.",
    ],
    faq: [
      { question: "Why does loading from a URL fail?", answer: "Your browser only allows it when the server permits requests from other sites (CORS). Download the file and open it here instead." },
      { question: "Is my API document uploaded?", answer: "No. Files and pasted text stay in your browser. When you enter a URL, your browser contacts that server directly." },
    ],
  },
  "systemd": {
    title: "systemd Service & Timer Generator and Checker",
    intro:
      "Create a systemd service or timer by filling in a form. You get the unit files and the commands to install them. The checker finds common mistakes in existing files, such as settings in the wrong section, pipes in ExecStart, and cron syntax in OnCalendar.",
    steps: [
      "Enter a name and the command with its full path.",
      "Choose the user, restart rule, and environment variables.",
      "Turn on the timer to run it on a schedule.",
      "Download the files and run the install commands.",
    ],
    faq: [
      { question: "Why does my service fail with the security options on?", answer: "The file system becomes read-only for the service. Add every folder it writes to, for example /var/lib/myapp." },
      { question: "Why do pipes not work in ExecStart?", answer: "systemd does not run commands in a shell. Use /bin/sh -c '…' when you need pipes or redirects." },
    ],
  },
  "gitignore": {
    title: ".gitignore Generator & Tester – Find Out Why a File Is Ignored",
    intro:
      "Build a .gitignore file from templates for common languages, frameworks, tools, editors, and operating systems. The tester shows whether a path is ignored and which rule decides it, following the same matching rules as Git.",
    steps: [
      "Choose everything your project uses.",
      "Add your own rules.",
      "Enter paths to test them.",
      "Copy or download the file.",
    ],
    faq: [
      { question: "Why is my file still tracked?", answer: "Rules do not affect files that Git already tracks. Run git rm --cached on the file and commit." },
      { question: "Why does my ! rule not work?", answer: "Git cannot include a file again when its folder is ignored. Ignore the folder's content with folder/* instead of folder/." },
    ],
  },
  "secret-splitter": {
    title: "Shamir's Secret Sharing – Split a Password into Shares",
    intro:
      "Secret Splitter divides a password, recovery phrase, or key into several shares. You choose how many are needed to restore it, for example any 3 of 5. Fewer shares reveal nothing except the length of the secret. Each share has a checksum that catches typing mistakes.",
    steps: [
      "Enter the secret and choose how many shares to make and how many are needed.",
      "Select Split and store each share in a different place.",
      "Restore the secret once to test the shares.",
      "To restore it later, paste enough shares and select Restore.",
    ],
    faq: [
      { question: "What if I lose a share?", answer: "You can still restore the secret as long as you have the required number of other shares." },
      { question: "Can I use the shares in another program?", answer: "No. Shamir programs use different formats. Restore the secret with this tool." },
      { question: "Is my secret uploaded?", answer: privacyAnswer },
    ],
  },
  "saml-decoder": {
    title: "SAML Decoder – Read SAML Responses and Requests",
    intro:
      "SAML Decoder reads SAMLResponse and SAMLRequest values from forms, redirect URLs, or XML. It shows the user, attributes, audience, valid times, and certificates, and points out common causes of failed logins.",
    steps: [
      "Copy the SAMLResponse from your browser's network tools.",
      "Paste it. Base64, compressed, and URL-encoded values are detected.",
      "Read the checks and compare the audience and recipient with your settings.",
      "Copy a certificate to inspect it in the X.509 Decoder.",
    ],
    faq: [
      { question: "Does it verify the signature?", answer: "No. It shows whether a signature is present and which algorithm it uses. Your service must verify it." },
      { question: "Can it read encrypted assertions?", answer: "No. They need the private key of the service provider." },
      { question: "Is the message uploaded?", answer: privacyAnswer },
    ],
  },
  "easing-editor": {
    title: "CSS Easing Editor – cubic-bezier & Spring Generator",
    intro:
      "Create CSS easing curves by eye. Drag the handles of a cubic-bezier curve, or set the stiffness, damping, and mass of a spring and get a CSS linear() function. The preview plays each change.",
    steps: [
      "Choose cubic-bezier or Spring.",
      "Start from a preset, then drag the handles or move the sliders.",
      "Watch the preview and adjust the time.",
      "Copy the easing or the complete transition.",
    ],
    faq: [
      { question: "Can cubic-bezier make a bounce?", answer: "It can overshoot once at each end, but it cannot bounce several times. Use a spring for that." },
      { question: "Which browsers support springs?", answer: "The linear() function works in Chrome 113, Firefox 112, Safari 17.2, and newer." },
    ],
  },
  "geo-viewer": {
    title: "GPX Viewer – Map, Elevation Profile & GeoJSON Converter",
    intro:
      "Open a GPX or GeoJSON file to see its tracks, routes, areas, and points on a map. You get distance, climb, moving time, speed, and an elevation chart that is linked to the map. You can also convert between GPX and GeoJSON.",
    steps: [
      "Open a .gpx or .geojson file.",
      "Choose a track to see its numbers.",
      "Move over the elevation chart to find a place on the map.",
      "Download the data as GPX or GeoJSON.",
    ],
    faq: [
      { question: "Is my track uploaded?", answer: "No. The file is read in your browser. Map images come from OpenStreetMap, so its servers can see which area you view. You can turn off the map background." },
      { question: "Why is the climb different from my watch?", answer: "GPS height is noisy, and every app smooths it differently. This tool ignores changes smaller than 3 meters." },
    ],
  },
};

export function getToolGuide(toolId: string | undefined): ToolGuide | undefined {
  return toolId ? toolGuides[toolId] : undefined;
}

export const toolHelpNotes: Record<string, string> = {
  "assistant": "Local modes run in your browser. Cloud endpoint mode sends your input to the selected provider.",
  "browser-info": "Scan results are collected locally and stay in this page.",
  "chronometer": "Press Space to start or stop, L to record a lap, and R to reset.",
  "dead-pixel-tester": "Use Left/Right to cycle colors, Up/Down to cycle patterns, or Space to advance. On touch devices, double-tap to exit full screen.",
  "dice-roller": "Click a die to change its colors.",
  "emoji-picker": "Click an emoji to copy it. Search in English or Turkish. Newer emojis may need an updated operating system or emoji font.",
  "hash-generator": "To verify a download, add the file and paste the expected hash or the contents of its SHA256SUMS file. HMAC mode works with MD5, SHA-1, SHA-2, SHA-3, BLAKE2, and other cryptographic hashes.",
  "hex-viewer": "Hover to highlight bytes. Use Compare mode to highlight differences between two files.",
  "http-client": "The browser's CORS policy can block requests to some endpoints.",
  "http-status": "Click a status code to copy it.",
  "image-resizer": "Type a size or drag the edges to resize. Choose “Change only the canvas” to add or trim space around it instead. Layers are moved by dragging; their corners keep proportions and their sides stretch. Esc deselects, Delete removes, and Ctrl/⌘+Z undoes.",
  "video-editor": "Space plays, S splits at the playhead, Delete removes a clip, Shift+Delete also closes the gap, and arrow keys step by frame. Press the diamond next to Position to add keyframes. The project is kept in this browser until you start a new one.",
  "input-tester": "On the Keyboard tab, press a key to inspect its event properties. On the Gamepad tab, connect a controller and press buttons or move its sticks.",
  "matrix-calculator": "Cells accept expressions such as 1/3 and sqrt(2).",
  "meme-generator": "Click text on the canvas to select it, drag it to reposition it, and edit it in the controls.",
  "morse": "Use Play to hear the code or see it as screen flashes. Use Listen to detect signals from the microphone.",
  "multi-touch-tester": "Touch the test area with multiple fingers to see how many points the device detects at once.",
  "ohms-law": "The two most recently edited fields are used as inputs. Values accept SI notation such as 4.7k, 20m, and 100µ.",
  "port-reference": "Click a port number to copy it.",
  "screen-resolution": "Resize the window to see the viewport measurements update live.",
  "serial-terminal": "Data travels directly between this browser and the selected device.",
  "sqlite-studio": "Changes affect only the in-memory copy. Export the database to keep them.",
  "team-splitter": "Enter participants as name | weight to balance teams by skill.",
  "translate": "Text translation runs locally after the model files download. Voice input requires an internet connection.",
};
