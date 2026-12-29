export interface CurlTarget {
  id: string;
  label: string;
  group: string;
  /** curlconverter export name without the "Warn" suffix. */
  fn: string;
  extension: string;
}

export const DEFAULT_CURL = `curl 'https://api.example.com/v1/items?limit=10' \\
  -X POST \\
  -H 'Content-Type: application/json' \\
  -H 'Authorization: Bearer YOUR_TOKEN' \\
  --data-raw '{"name":"Example","tags":["a","b"]}'`;

export const CURL_TARGETS: CurlTarget[] = [
  { id: "javascript", label: "JavaScript (fetch)", group: "JavaScript", fn: "toJavaScript", extension: "js" },
  { id: "node-fetch", label: "Node.js (fetch)", group: "JavaScript", fn: "toNode", extension: "js" },
  { id: "node-axios", label: "Node.js (axios)", group: "JavaScript", fn: "toNodeAxios", extension: "js" },
  { id: "node-got", label: "Node.js (got)", group: "JavaScript", fn: "toNodeGot", extension: "js" },
  { id: "node-ky", label: "Node.js (ky)", group: "JavaScript", fn: "toNodeKy", extension: "js" },
  { id: "node-http", label: "Node.js (http)", group: "JavaScript", fn: "toNodeHttp", extension: "js" },
  { id: "jquery", label: "jQuery", group: "JavaScript", fn: "toJavaScriptJquery", extension: "js" },
  { id: "xhr", label: "XMLHttpRequest", group: "JavaScript", fn: "toJavaScriptXHR", extension: "js" },
  { id: "python", label: "Python (requests)", group: "Python", fn: "toPython", extension: "py" },
  { id: "python-http", label: "Python (http.client)", group: "Python", fn: "toPythonHttp", extension: "py" },
  { id: "go", label: "Go", group: "Systems", fn: "toGo", extension: "go" },
  { id: "rust", label: "Rust (reqwest)", group: "Systems", fn: "toRust", extension: "rs" },
  { id: "c", label: "C (libcurl)", group: "Systems", fn: "toC", extension: "c" },
  { id: "java", label: "Java (HttpClient)", group: "JVM", fn: "toJava", extension: "java" },
  { id: "java-okhttp", label: "Java (OkHttp)", group: "JVM", fn: "toJavaOkHttp", extension: "java" },
  { id: "kotlin", label: "Kotlin (OkHttp)", group: "JVM", fn: "toKotlin", extension: "kt" },
  { id: "clojure", label: "Clojure", group: "JVM", fn: "toClojure", extension: "clj" },
  { id: "csharp", label: "C# (HttpClient)", group: ".NET", fn: "toCSharp", extension: "cs" },
  { id: "powershell", label: "PowerShell (Invoke-RestMethod)", group: ".NET", fn: "toPowershellRestMethod", extension: "ps1" },
  { id: "powershell-web", label: "PowerShell (Invoke-WebRequest)", group: ".NET", fn: "toPowershellWebRequest", extension: "ps1" },
  { id: "php", label: "PHP (curl)", group: "Scripting", fn: "toPhp", extension: "php" },
  { id: "php-guzzle", label: "PHP (Guzzle)", group: "Scripting", fn: "toPhpGuzzle", extension: "php" },
  { id: "ruby", label: "Ruby (Net::HTTP)", group: "Scripting", fn: "toRuby", extension: "rb" },
  { id: "perl", label: "Perl", group: "Scripting", fn: "toPerl", extension: "pl" },
  { id: "lua", label: "Lua", group: "Scripting", fn: "toLua", extension: "lua" },
  { id: "r", label: "R (httr)", group: "Scripting", fn: "toR", extension: "r" },
  { id: "elixir", label: "Elixir", group: "Scripting", fn: "toElixir", extension: "ex" },
  { id: "swift", label: "Swift", group: "Mobile", fn: "toSwift", extension: "swift" },
  { id: "dart", label: "Dart", group: "Mobile", fn: "toDart", extension: "dart" },
  { id: "objectivec", label: "Objective-C", group: "Mobile", fn: "toObjectiveC", extension: "m" },
  { id: "http", label: "Raw HTTP", group: "Other", fn: "toHTTP", extension: "http" },
  { id: "httpie", label: "HTTPie", group: "Other", fn: "toHttpie", extension: "sh" },
  { id: "wget", label: "Wget", group: "Other", fn: "toWget", extension: "sh" },
  { id: "ansible", label: "Ansible", group: "Other", fn: "toAnsible", extension: "yml" },
  { id: "har", label: "HAR", group: "Other", fn: "toHarString", extension: "har" },
  { id: "json", label: "JSON", group: "Other", fn: "toJsonString", extension: "json" },
];

/** Session storage key for a command passed from the HTTP client. A URL would keep its credentials in the history. */
export const CURL_HANDOFF_KEY = "curl-converter-command";
