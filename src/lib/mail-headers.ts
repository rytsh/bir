export interface MailHeader {
  name: string;
  value: string;
}

export interface MailHop {
  from: string;
  by: string;
  protocol: string;
  time: number | null;
  delay: number | null;
  encrypted: boolean;
}

export interface AuthResult {
  server: string;
  method: string;
  result: string;
  detail: string;
}

export interface MailCheck {
  level: "ok" | "warning" | "error" | "info";
  message: string;
}

export interface MailReport {
  headers: MailHeader[];
  hops: MailHop[];
  totalDelay: number | null;
  auth: AuthResult[];
  signatures: { domain: string; selector: string; algorithm: string }[];
  checks: MailCheck[];
}

const decodeWords = (value: string): string =>
  value
    .replace(/(=\?[^?\s]+\?[bq]\?[^?]*\?=)\s+(?==\?)/gi, "$1")
    .replace(/=\?([^?*\s]+)(?:\*[^?]*)?\?([bq])\?([^?]*)\?=/gi, (word, charset: string, encoding: string, text: string) => {
      try {
        const binary = encoding.toLowerCase() === "b"
          ? atob(text)
          : text.replaceAll("_", " ").replace(/=([0-9a-f]{2})/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
        return new TextDecoder(charset).decode(Uint8Array.from(binary, (char) => char.charCodeAt(0)));
      } catch {
        return word;
      }
    });

export const parseHeaders = (source: string): MailHeader[] => {
  const headers: MailHeader[] = [];
  for (const line of source.replace(/^\s*\n/, "").split(/\r?\n/)) {
    if (!line.trim()) {
      if (headers.length) break;
      continue;
    }
    const match = /^([!-9;-~]+):\s*(.*)$/.exec(line);
    if (/^[ \t]/.test(line) && headers.length) headers[headers.length - 1].value += ` ${line.trim()}`;
    else if (match) headers.push({ name: match[1], value: match[2].trim() });
  }
  return headers;
};

const stripComments = (value: string): string => {
  let result = value;
  let previous = "";
  while (result !== previous) {
    previous = result;
    result = result.replace(/\([^()]*\)/g, " ");
  }
  return result.replace(/\s+/g, " ").trim();
};

const parseDate = (text: string): number | null => {
  const time = Date.parse(stripComments(text));
  return Number.isNaN(time) ? null : time;
};

const parseHop = (value: string): MailHop => {
  const split = value.lastIndexOf(";");
  const route = split < 0 ? value : value.slice(0, split);
  const plain = stripComments(route);
  const word = (name: string): string => new RegExp(`(?:^|\\s)${name}\\s+(\\S+)`, "i").exec(plain)?.[1] ?? "";
  const from = word("from");
  const address = from ? /\[(?:IPv6:)?([0-9a-f.:]+)\]/i.exec(route.split(/\sby\s/i)[0])?.[1] : "";
  const protocol = word("with");
  return {
    from: address && !from.includes(address) ? `${from} [${address}]` : from,
    by: word("by"),
    protocol,
    time: split < 0 ? null : parseDate(value.slice(split + 1)),
    delay: null,
    encrypted: /^(E|L)SMTPSA?$|^UTF8SMTPSA?$/i.test(protocol) || /TLS/i.test(route),
  };
};

const parseAuthResults = (value: string): AuthResult[] => {
  const parts = value.replace(/\([^()]*\)/g, (comment) => comment.replaceAll(";", ",")).split(";").map((part) => part.trim());
  const server = parts.shift()?.split(/\s/)[0] ?? "";
  return parts.flatMap((part) => {
    const match = /^([\w-]+)(?:\/\d+)?\s*=\s*(\w+)\s*(.*)$/s.exec(part);
    return match ? [{ server, method: match[1].toLowerCase(), result: match[2].toLowerCase(), detail: match[3] }] : [];
  });
};

export const addressDomain = (value: string): string => /@([^\s<>@,;"]+)/.exec(value.match(/<([^<>]*)>\s*$/)?.[1] ?? value)?.[1].toLowerCase() ?? "";

// Without the public suffix list, only a parent and child relation can be confirmed.
const related = (a: string, b: string): boolean => a === b || a.endsWith(`.${b}`) || b.endsWith(`.${a}`);

const tags = (value: string): Record<string, string> =>
  Object.fromEntries(value.split(";").flatMap((part) => {
    const index = part.indexOf("=");
    return index < 0 ? [] : [[part.slice(0, index).trim().toLowerCase(), part.slice(index + 1).trim()]];
  }));

export const analyzeMail = (source: string): MailReport => {
  const raw = parseHeaders(source);
  if (!raw.length) throw new Error("No email headers were found. Paste the original message or its headers.");
  const all = (name: string): string[] => raw.filter((header) => header.name.toLowerCase() === name).map((header) => header.value);
  const first = (name: string): string => all(name)[0] ?? "";

  const hops = all("received").reverse().map(parseHop);
  let previous: number | null = null;
  for (const hop of hops) {
    if (hop.time === null) continue;
    if (previous !== null) hop.delay = hop.time - previous;
    previous = hop.time;
  }
  const times = hops.flatMap((hop) => (hop.time === null ? [] : [hop.time]));
  const totalDelay = times.length > 1 ? times[times.length - 1] - times[0] : null;

  // Receivers add headers at the top, so the first result is from the last server.
  const auth = all("authentication-results").flatMap(parseAuthResults);
  const signatures = all("dkim-signature").map((value) => {
    const { d = "", s = "", a = "" } = tags(value);
    return { domain: d.toLowerCase(), selector: s, algorithm: a };
  });

  const checks: MailCheck[] = [];
  const fromDomain = addressDomain(first("from"));
  if (all("from").length > 1) checks.push({ level: "error", message: "There is more than one From header" });
  for (const method of ["spf", "dkim", "dmarc"]) {
    const results = auth.filter((item) => item.method === method && item.server === auth[0].server);
    const label = method.toUpperCase();
    if (!results.length) checks.push({ level: "info", message: `${label}: the receiving server reported no result` });
    else if (results.some((item) => item.result === "pass")) checks.push({ level: "ok", message: `${label} passed` });
    else checks.push({ level: /^(none|neutral|temperror)$/.test(results[0].result) ? "warning" : "error", message: `${label}: ${results[0].result}` });
  }
  if (fromDomain && signatures.length && !signatures.some((item) => related(item.domain, fromDomain))) {
    checks.push({ level: "warning", message: `The DKIM signature is from ${signatures.map((item) => item.domain).join(", ")}, not from ${fromDomain}` });
  }
  const returnDomain = addressDomain(first("return-path"));
  if (fromDomain && returnDomain && !related(returnDomain, fromDomain)) {
    checks.push({ level: "info", message: `Return-Path uses ${returnDomain}, From uses ${fromDomain}. This is common with mailing services` });
  }
  const replyDomain = addressDomain(first("reply-to"));
  if (fromDomain && replyDomain && !related(replyDomain, fromDomain)) {
    checks.push({ level: "warning", message: `Replies go to ${replyDomain}, not to ${fromDomain}` });
  }
  const slow = hops.filter((hop) => (hop.delay ?? 0) > 300_000);
  for (const hop of slow) checks.push({ level: "warning", message: `Slow step: ${hop.by || "a server"} received it ${formatDelay(hop.delay ?? 0)} after the previous step` });
  if (hops.some((hop) => (hop.delay ?? 0) < -5_000)) checks.push({ level: "info", message: "Some times go backwards, so at least one server clock is wrong" });

  return { headers: raw.map(({ name, value }) => ({ name, value: decodeWords(value) })), hops, totalDelay, auth, signatures, checks };
};

export const formatDelay = (milliseconds: number): string => {
  const seconds = Math.round(Math.abs(milliseconds) / 1000);
  const sign = milliseconds <= -1000 ? "-" : "";
  if (seconds < 60) return `${sign}${seconds} s`;
  if (seconds < 3600) return `${sign}${Math.floor(seconds / 60)} min ${seconds % 60} s`;
  return `${sign}${Math.floor(seconds / 3600)} h ${Math.floor((seconds % 3600) / 60)} min`;
};

const cleanRecord = (record: string): string => record.trim().replace(/"\s+"/g, "").replace(/^"|"$/g, "").trim();

export const checkSpf = (record: string): MailCheck[] => {
  const [version, ...terms] = cleanRecord(record).split(/\s+/);
  if (version.toLowerCase() !== "v=spf1") return [{ level: "error", message: "An SPF record starts with v=spf1" }];
  const checks: MailCheck[] = [];
  let lookups = 0;
  let all = -1;
  let redirect = false;
  terms.forEach((term, index) => {
    const match = /^([+?~-]?)(all|include|a|mx|ptr|ip4|ip6|exists)(?:([:/])(.*))?$/i.exec(term);
    const modifier = /^([a-z][\w.-]*)=(.+)$/i.exec(term);
    if (match) {
      const name = match[2].toLowerCase();
      if (["include", "a", "mx", "ptr", "exists"].includes(name)) lookups++;
      if (["include", "exists", "ip4", "ip6"].includes(name) && (match[3] !== ":" || !match[4])) checks.push({ level: "error", message: `"${term}" needs a value after the colon` });
      if (name === "ptr") checks.push({ level: "warning", message: '"ptr" is slow and should not be used' });
      if (name === "all" && all < 0) {
        all = index;
        const messages: Record<string, MailCheck> = {
          "-": { level: "ok", message: '"-all" rejects other senders' },
          "~": { level: "ok", message: '"~all" marks other senders as suspicious' },
          "?": { level: "warning", message: '"?all" gives no protection' },
          "+": { level: "error", message: '"+all" lets anyone send as this domain' },
        };
        checks.push(messages[match[1] || "+"]);
      }
    } else if (modifier) {
      if (modifier[1].toLowerCase() === "redirect") {
        redirect = true;
        lookups++;
      }
    } else checks.push({ level: "error", message: `"${term}" is not a valid SPF term` });
  });
  if (all < 0 && !redirect) checks.push({ level: "warning", message: 'There is no "all" at the end, so other senders get a neutral result' });
  if (all >= 0 && terms.slice(all + 1).some((term) => !term.includes("="))) checks.push({ level: "warning", message: 'Everything after "all" is ignored' });
  if (all >= 0 && redirect) checks.push({ level: "warning", message: '"redirect" is ignored when "all" is present' });
  checks.push({
    level: lookups > 10 ? "error" : "info",
    message: `${lookups} of 10 allowed DNS lookups are in this record. Included records also count`,
  });
  return checks;
};

export const checkDmarc = (record: string): MailCheck[] => {
  const source = cleanRecord(record);
  if (!/^v\s*=\s*DMARC1\s*(;|$)/.test(source)) return [{ level: "error", message: "A DMARC record starts with v=DMARC1" }];
  const values = tags(source);
  const checks: MailCheck[] = [];
  const policy = values.p?.toLowerCase();
  if (policy === "reject") checks.push({ level: "ok", message: "Failing messages are rejected" });
  else if (policy === "quarantine") checks.push({ level: "ok", message: "Failing messages go to spam" });
  else if (policy === "none") checks.push({ level: "warning", message: 'Policy "none" only reports and does not block anything' });
  else checks.push({ level: "error", message: policy ? `Policy "${policy}" is not valid` : 'The policy "p" is missing' });
  if (values.sp && !/^(none|quarantine|reject)$/i.test(values.sp)) checks.push({ level: "error", message: `Subdomain policy "${values.sp}" is not valid` });
  else if (values.sp?.toLowerCase() === "none" && policy !== "none") checks.push({ level: "warning", message: "Subdomains are not protected (sp=none)" });
  if (values.pct !== undefined) {
    if (!/^\d+$/.test(values.pct) || Number(values.pct) > 100) checks.push({ level: "error", message: '"pct" must be between 0 and 100' });
    else if (Number(values.pct) < 100) checks.push({ level: "warning", message: `The policy covers only ${values.pct}% of failing messages` });
  }
  for (const name of ["adkim", "aspf"]) {
    if (values[name] && !/^[rs]$/i.test(values[name])) checks.push({ level: "error", message: `"${name}" must be r or s` });
  }
  if (!values.rua) checks.push({ level: "warning", message: 'No "rua" address, so you receive no summary reports' });
  for (const address of [values.rua, values.ruf].filter(Boolean).flatMap((value) => value.split(","))) {
    if (!/^mailto:[^@\s]+@[^@\s]+$/i.test(address.trim())) checks.push({ level: "error", message: `"${address.trim()}" must look like mailto:name@example.com` });
  }
  return checks;
};

export const checkRecord = (record: string): MailCheck[] => (/^"?\s*v\s*=\s*DMARC/i.test(record.trim()) ? checkDmarc(record) : checkSpf(record));
