import * as YAML from "yaml";

export interface ConversionResult {
  output: string;
  warnings: string[];
}

type Dict = Record<string, unknown>;

/** Marks a dollar sign that the shell would not expand, so Compose must not either. */
const LITERAL_DOLLAR = "\uE000";

// ---------------------------------------------------------------------------
// Shell splitting
// ---------------------------------------------------------------------------

/** Splits shell text into commands of words. Variables stay unexpanded. */
export function splitShell(source: string): string[][] {
  // Bash, PowerShell, and cmd line continuations
  const text = source.replace(/\r\n?/g, "\n").replace(/[\\`^][ \t]*\n/g, " ");
  const commands: string[][] = [];
  let words: string[] = [];
  let word = "";
  let started = false;

  const endWord = (): void => {
    if (started) words.push(word);
    word = "";
    started = false;
  };
  const endCommand = (): void => {
    endWord();
    if (words.length) commands.push(words);
    words = [];
  };
  const readSubstitution = (index: number): number => {
    let depth = 0;
    let end = index + 1;
    for (; end < text.length; end++) {
      if (text[end] === "(") depth++;
      else if (text[end] === ")" && --depth === 0) break;
    }
    if (end >= text.length) throw new Error("A $( is missing its closing parenthesis.");
    word += text.slice(index, end + 1);
    return end;
  };

  for (let index = 0; index < text.length; index++) {
    const char = text[index]!;
    if (char === "'") {
      const end = text.indexOf("'", index + 1);
      if (end < 0) throw new Error("A single quote is not closed.");
      word += text.slice(index + 1, end).replaceAll("$", LITERAL_DOLLAR);
      started = true;
      index = end;
    } else if (char === '"') {
      started = true;
      for (index++; ; index++) {
        const inner = text[index];
        if (inner === undefined) throw new Error("A double quote is not closed.");
        if (inner === '"') break;
        if (inner === "\\" && '"\\$`'.includes(text[index + 1] ?? " ")) {
          const next = text[++index]!;
          word += next === "$" ? LITERAL_DOLLAR : next;
        } else if (inner === "$" && text[index + 1] === "(") index = readSubstitution(index);
        else word += inner;
      }
    } else if (char === "\\" && index + 1 < text.length) {
      const next = text[++index]!;
      word += next === "$" ? LITERAL_DOLLAR : next;
      started = true;
    } else if (char === "$" && text[index + 1] === "(") {
      started = true;
      index = readSubstitution(index);
    } else if (char === "\n" || char === ";" || char === "|" || char === "&") {
      endCommand();
    } else if (/\s/.test(char)) endWord();
    else if (char === "#" && !started) {
      while (index + 1 < text.length && text[index + 1] !== "\n") index++;
    } else {
      word += char;
      started = true;
    }
  }
  endCommand();
  return commands;
}

// ---------------------------------------------------------------------------
// docker run → Compose
// ---------------------------------------------------------------------------

const SHORT_FLAGS: Record<string, string> = {
  a: "attach", c: "cpu-shares", d: "detach", e: "env", h: "hostname", i: "interactive", l: "label",
  m: "memory", p: "publish", P: "publish-all", q: "quiet", t: "tty", u: "user", v: "volume", w: "workdir",
};

const BOOLEAN_FLAGS = new Set([
  "detach", "interactive", "tty", "rm", "privileged", "read-only", "init", "publish-all", "no-healthcheck",
  "oom-kill-disable", "quiet", "sig-proxy", "disable-content-trust", "help", "replace",
]);

/** Flags that map to one scalar key. */
const SCALAR_KEYS: Record<string, string> = {
  name: "container_name", hostname: "hostname", domainname: "domainname", user: "user", workdir: "working_dir",
  restart: "restart", platform: "platform", pull: "pull_policy", runtime: "runtime", ipc: "ipc", pid: "pid", uts: "uts",
  userns: "userns_mode", cgroupns: "cgroup", "cgroup-parent": "cgroup_parent", isolation: "isolation",
  memory: "mem_limit", "memory-reservation": "mem_reservation", "memory-swap": "memswap_limit", "shm-size": "shm_size",
  "stop-signal": "stop_signal", "mac-address": "mac_address", "cpuset-cpus": "cpuset",
};

const NUMBER_KEYS: Record<string, string> = {
  cpus: "cpus", "cpu-shares": "cpu_shares", "cpu-period": "cpu_period", "cpu-quota": "cpu_quota",
  "memory-swappiness": "mem_swappiness", "pids-limit": "pids_limit", "oom-score-adj": "oom_score_adj",
};

const LIST_KEYS: Record<string, string> = {
  publish: "ports", expose: "expose", "env-file": "env_file", "label-file": "label_file", "cap-add": "cap_add", "cap-drop": "cap_drop",
  device: "devices", dns: "dns", "dns-search": "dns_search", "dns-option": "dns_opt", "dns-opt": "dns_opt", "add-host": "extra_hosts",
  link: "links", "security-opt": "security_opt", "group-add": "group_add", tmpfs: "tmpfs", "device-cgroup-rule": "device_cgroup_rules",
};

const MAP_KEYS: Record<string, string> = { env: "environment", label: "labels", sysctl: "sysctls", "storage-opt": "storage_opt", annotation: "annotations" };

const HEALTH_KEYS: Record<string, string> = {
  "health-interval": "interval", "health-timeout": "timeout", "health-retries": "retries",
  "health-start-period": "start_period", "health-start-interval": "start_interval",
};

const OTHER_FLAGS = new Set(["volume", "mount", "network", "net", "network-alias", "net-alias", "ip", "ip6", "entrypoint", "gpus", "log-driver", "log-opt", "ulimit", "stop-timeout", "health-cmd", "volumes-from"]);
const IGNORED_FLAGS = new Set(["detach", "quiet", "sig-proxy", "disable-content-trust", "attach", "detach-keys", "help", "cidfile", "replace"]);

function push(target: Dict, key: string, value: unknown): void {
  ((target[key] ??= []) as unknown[]).push(value);
}

function assign(target: Dict, key: string, pair: string): void {
  const separator = pair.indexOf("=");
  const map = (target[key] ??= {}) as Dict;
  if (separator < 0) map[pair] = key === "environment" ? null : "";
  else map[pair.slice(0, separator)] = pair.slice(separator + 1);
}

const isPath = (source: string): boolean => /^(?:[./~$\\]|[A-Za-z]:[\\/])/.test(source);

function splitVolume(value: string): string[] {
  // Keep Windows drive letters and ${VAR:-default} together
  return value.match(/(?:^[A-Za-z]:(?=[\\/][^:]*:(?:[\\/]|[A-Za-z]:))|\$\{[^}]*\}|[^:])+/g) ?? [];
}

function parseOptions(value: string): Record<string, string> {
  return Object.fromEntries(value.split(",").map((part) => {
    const separator = part.indexOf("=");
    return separator < 0 ? [part.trim(), "true"] : [part.slice(0, separator).trim(), part.slice(separator + 1)];
  }));
}

function parseMount(value: string): Dict {
  const options = parseOptions(value);
  const type = options.type ?? "volume";
  const mount: Dict = { type };
  const source = options.source ?? options.src;
  if (source) mount.source = source;
  mount.target = options.target ?? options.destination ?? options.dst;
  if (!mount.target) throw new Error(`--mount ${value} has no target.`);
  const readOnly = options.readonly ?? options.ro;
  if (readOnly !== undefined && readOnly !== "false" && readOnly !== "0") mount.read_only = true;
  if (options["bind-propagation"]) mount.bind = { propagation: options["bind-propagation"] };
  if (options["volume-nocopy"]) mount.volume = { nocopy: options["volume-nocopy"] !== "false" };
  if (options["volume-subpath"]) mount.volume = { ...(mount.volume as Dict), subpath: options["volume-subpath"] };
  if (options["tmpfs-size"]) mount.tmpfs = { size: options["tmpfs-size"] };
  return mount;
}

function serviceName(service: Dict, image: string, used: Dict): string {
  const base = String(service.container_name ?? image.split("@")[0]!.split("/").pop()!.split(":")[0]!)
    .replaceAll(LITERAL_DOLLAR, "").replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^[^A-Za-z0-9]+|-+$/g, "") || "app";
  let name = base;
  for (let suffix = 2; Object.hasOwn(used, name); suffix++) name = `${base}-${suffix}`;
  return name;
}

interface ComposeFile {
  services: Dict;
  networks: Dict;
  volumes: Dict;
}

function addRunCommand(words: string[], file: ComposeFile, external: boolean, warnings: Set<string>): void {
  const service: Dict = {};
  const networks: string[] = [];
  const networkOptions: Dict = {};
  let entrypoint: string | undefined;
  let index = 0;

  const addVolume = (name: string): void => {
    file.volumes[name] = external ? { external: true } : null;
  };

  const apply = (flag: string, value: string): void => {
    if (IGNORED_FLAGS.has(flag)) return;
    if (BOOLEAN_FLAGS.has(flag)) {
      if (value === "false") return;
      if (flag === "interactive") service.stdin_open = true;
      else if (flag === "no-healthcheck") service.healthcheck = { disable: true };
      else if (flag === "rm") warnings.add("--rm has no Compose setting. Use docker compose run --rm, or docker compose down to remove containers.");
      else if (flag === "publish-all") warnings.add("-P has no Compose setting. List the ports you need under ports.");
      else service[flag.replaceAll("-", "_")] = true;
    } else if (Object.hasOwn(SCALAR_KEYS, flag)) {
      service[SCALAR_KEYS[flag]!] = value;
    } else if (Object.hasOwn(NUMBER_KEYS, flag)) {
      service[NUMBER_KEYS[flag]!] = value !== "" && Number.isFinite(Number(value)) ? Number(value) : value;
    } else if (Object.hasOwn(LIST_KEYS, flag)) push(service, LIST_KEYS[flag]!, value);
    else if (Object.hasOwn(MAP_KEYS, flag)) assign(service, MAP_KEYS[flag]!, value);
    else if (Object.hasOwn(HEALTH_KEYS, flag)) {
      const health = (service.healthcheck ??= {}) as Dict;
      health[HEALTH_KEYS[flag]!] = flag === "health-retries" ? Number(value) : value;
    } else {
      switch (flag) {
        case "health-cmd":
          service.healthcheck = { test: ["CMD-SHELL", value], ...(service.healthcheck as Dict) };
          break;
        case "volume": {
          const [source, target] = splitVolume(value);
          push(service, "volumes", value);
          if (target && source && !isPath(source)) addVolume(source);
          break;
        }
        case "mount": {
          const mount = parseMount(value);
          push(service, "volumes", mount);
          if (mount.type === "volume" && typeof mount.source === "string") addVolume(mount.source);
          break;
        }
        case "volumes-from":
          push(service, "volumes_from", `container:${value}`);
          break;
        case "network":
        case "net": {
          if (value.includes("=")) {
            const options = parseOptions(value);
            if (options.name) networks.push(options.name);
            if (options.alias) push(networkOptions, "aliases", options.alias);
            if (options.ip) networkOptions.ipv4_address = options.ip;
          } else if (/^(host|none|bridge|default)$|^container:/.test(value)) {
            if (value !== "default") service.network_mode = value;
          } else networks.push(value);
          break;
        }
        case "network-alias":
        case "net-alias":
          push(networkOptions, "aliases", value);
          break;
        case "ip":
          networkOptions.ipv4_address = value;
          break;
        case "ip6":
          networkOptions.ipv6_address = value;
          break;
        case "entrypoint":
          entrypoint = value;
          break;
        case "stop-timeout":
          service.stop_grace_period = `${value}s`;
          break;
        case "gpus": {
          const options = value.includes("=") ? parseOptions(value.replace(/^"|"$/g, "")) : { count: value };
          const device: Dict = { driver: options.driver ?? "nvidia" };
          if (options.device) device.device_ids = options.device.split(";");
          else device.count = options.count === "all" || !options.count ? "all" : Number(options.count);
          device.capabilities = options.capabilities?.split(";") ?? ["gpu"];
          service.deploy = { resources: { reservations: { devices: [device] } } };
          break;
        }
        case "log-driver":
          service.logging = { driver: value, ...(service.logging as Dict) };
          break;
        case "log-opt":
          assign((service.logging ??= {}) as Dict, "options", value);
          break;
        case "ulimit": {
          const [name, limit = ""] = value.split("=");
          const [soft, hard] = limit.split(":").map(Number);
          const limits = (service.ulimits ??= {}) as Dict;
          limits[name!] = hard === undefined ? soft : { soft, hard };
          break;
        }
      }
    }
  };

  for (; index < words.length; index++) {
    const word = words[index]!;
    if (word === "--") {
      index++;
      break;
    }
    if (!word.startsWith("-") || word === "-") break;
    if (word.startsWith("--")) {
      const separator = word.indexOf("=");
      const flag = separator < 0 ? word.slice(2) : word.slice(2, separator);
      const known = BOOLEAN_FLAGS.has(flag) || IGNORED_FLAGS.has(flag) || OTHER_FLAGS.has(flag) || [SCALAR_KEYS, NUMBER_KEYS, LIST_KEYS, MAP_KEYS, HEALTH_KEYS].some((keys) => Object.hasOwn(keys, flag));
      if (separator >= 0) {
        if (known) apply(flag, word.slice(separator + 1));
        else warnings.add(`--${flag} was skipped: no Compose equivalent is known.`);
      } else if (BOOLEAN_FLAGS.has(flag)) apply(flag, "true");
      else {
        const value = words[++index];
        if (value === undefined) throw new Error(`--${flag} needs a value.`);
        if (known) apply(flag, value);
        else warnings.add(`--${flag} ${value} was skipped: no Compose equivalent is known.`);
      }
      continue;
    }
    for (let position = 1; position < word.length; position++) {
      const flag = SHORT_FLAGS[word[position]!];
      if (!flag) throw new Error(`Unknown option -${word[position]}.`);
      if (BOOLEAN_FLAGS.has(flag)) {
        apply(flag, "true");
        continue;
      }
      const attached = word.slice(position + 1).replace(/^=/, "");
      const value = attached || words[++index];
      if (value === undefined) throw new Error(`-${word[position]} needs a value.`);
      apply(flag, value);
      break;
    }
  }

  const image = words[index];
  if (!image) throw new Error("No image was found in the docker run command.");
  const command = words.slice(index + 1);

  if (networks.length) {
    service.networks = Object.keys(networkOptions).length
      ? Object.fromEntries(networks.map((name, position) => [name, position === 0 ? networkOptions : null]))
      : networks;
    for (const name of networks) file.networks[name] = external ? { external: true } : null;
  } else if (Object.keys(networkOptions).length) warnings.add("Network aliases and fixed IP addresses need a user-defined --network.");

  const name = serviceName(service, image, file.services);
  file.services[name] = {
    image,
    ...service,
    ...(entrypoint === undefined ? {} : { entrypoint: entrypoint === "" ? [] : [entrypoint] }),
    ...(command.length ? { command } : {}),
  };
}

function finishStrings(value: unknown, warnings: Set<string>): unknown {
  if (typeof value === "string") {
    const text = value.replace(/\$\(pwd\)/gi, "${PWD}");
    if (text.includes("$(")) warnings.add("Compose cannot run shell commands such as $(...). Replace them with a value or a variable.");
    return text.replaceAll(LITERAL_DOLLAR, "$$$$");
  }
  if (Array.isArray(value)) return value.map((item) => finishStrings(item, warnings));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [finishStrings(key, warnings), finishStrings(item, warnings)]));
  }
  return value;
}

/** `external` reuses volumes and networks that already exist instead of creating new ones. */
export function runToCompose(source: string, external: boolean = false): ConversionResult {
  const warnings = new Set<string>();
  const file: ComposeFile = { services: {}, networks: {}, volumes: {} };

  for (const words of splitShell(source)) {
    let start = 0;
    while (words[start] === "$" || words[start] === "sudo" || /^[A-Za-z_]\w*=/.test(words[start] ?? "")) start++;
    const program = words[start]?.split("/").pop();
    if (program !== "docker" && program !== "podman" && program !== "nerdctl") {
      warnings.add(`Skipped: ${words.join(" ").replaceAll(LITERAL_DOLLAR, "$").slice(0, 60)}`);
      continue;
    }
    const rest = words.slice(start + 1);
    if (rest[0] === "container") rest.shift();
    if (rest[0] === "run" || rest[0] === "create") addRunCommand(rest.slice(1), file, external, warnings);
    else if ((rest[0] === "network" || rest[0] === "volume") && rest[1] === "create") continue;
    else warnings.add(`Skipped: docker ${rest.slice(0, 2).join(" ")}`);
  }
  if (!Object.keys(file.services).length) throw new Error("No docker run command was found.");
  if (!external && Object.keys(file.volumes).length) {
    warnings.add("Compose adds the project name to volume names, so it creates new, empty volumes. To keep existing data, turn on “Use existing volumes and networks”.");
  }

  const document = new YAML.Document(finishStrings({
    services: file.services,
    ...(Object.keys(file.networks).length ? { networks: file.networks } : {}),
    ...(Object.keys(file.volumes).length ? { volumes: file.volumes } : {}),
  }, warnings), { version: "1.1" });
  YAML.visit(document, {
    Pair(_, pair) {
      const key = YAML.isScalar(pair.key) ? pair.key.value : "";
      if (key === "ports" && YAML.isSeq(pair.value)) {
        for (const item of pair.value.items) if (YAML.isScalar(item)) item.type = "QUOTE_DOUBLE";
      }
      if ((key === "command" || key === "entrypoint" || key === "test") && YAML.isSeq(pair.value)) pair.value.flow = true;
    },
  });
  return { output: document.toString({ lineWidth: 0, nullStr: "" }).replace(/[ \t]+$/gm, ""), warnings: [...warnings] };
}

// ---------------------------------------------------------------------------
// Compose → docker run
// ---------------------------------------------------------------------------

/** Quotes for a POSIX shell while keeping Compose variables expandable. */
export function shellQuote(value: string): string {
  const variables = /\$(?:\$|\{[^}]*\}|[A-Za-z_]\w*)/g;
  const hasVariables = [...value.matchAll(variables)].some(([match]) => match !== "$$");
  if (hasVariables) {
    let result = "";
    let last = 0;
    const escape = (text: string): string => text.replace(/[\\"`$]/g, "\\$&");
    for (const match of value.matchAll(variables)) {
      result += escape(value.slice(last, match.index)) + (match[0] === "$$" ? "\\$" : match[0]);
      last = match.index + match[0].length;
    }
    return `"${result}${escape(value.slice(last))}"`;
  }
  const literal = value.replaceAll("$$", "$");
  return /^[\w@%+=:,./-]+$/.test(literal) ? literal : `'${literal.replaceAll("'", "'\\''")}'`;
}

const asList = (value: unknown): unknown[] => (value === undefined || value === null ? [] : Array.isArray(value) ? value : [value]);

const isDict = (value: unknown): value is Dict => typeof value === "object" && value !== null && !Array.isArray(value);

function pairs(value: unknown): string[] {
  if (isDict(value)) return Object.entries(value).map(([key, item]) => (item === null ? key : `${key}=${item}`));
  return asList(value).map(String);
}

function toWords(value: unknown): string[] {
  if (value === undefined || value === null) return [];
  if (Array.isArray(value)) return value.map(String);
  return (splitShell(String(value))[0] ?? []).map((word) => word.replaceAll(LITERAL_DOLLAR, "$$$$"));
}

function portToString(port: unknown): string {
  if (!isDict(port)) return String(port);
  const host = port.host_ip ? `${port.host_ip}:` : "";
  const protocol = port.protocol && port.protocol !== "tcp" ? `/${port.protocol}` : "";
  return `${host}${port.published ?? (host ? "" : null) ?? ""}${port.published || host ? ":" : ""}${port.target}${protocol}`;
}

function orderServices(services: Record<string, Dict>): string[] {
  const order: string[] = [];
  const visiting = new Set<string>();
  const visit = (name: string): void => {
    if (order.includes(name) || visiting.has(name) || !services[name]) return;
    visiting.add(name);
    const dependencies = services[name]!.depends_on;
    for (const dependency of isDict(dependencies) ? Object.keys(dependencies) : asList(dependencies)) visit(String(dependency));
    order.push(name);
  };
  Object.keys(services).forEach(visit);
  return order;
}

const invert = (map: Record<string, string>): Record<string, string> => Object.fromEntries(Object.entries(map).map(([flag, key]) => [key, flag]));

const HANDLED_KEYS = new Set([
  "image", "build", "command", "entrypoint", "container_name", "stdin_open", "tty", "privileged", "read_only", "init", "oom_kill_disable",
  "volumes", "volumes_from", "networks", "network_mode", "healthcheck", "logging", "ulimits", "deploy", "gpus", "stop_grace_period", "depends_on", "extra_hosts", "ports",
]);

export function composeToRun(source: string): ConversionResult {
  const warnings = new Set<string>();
  const file: unknown = YAML.parse(source, { merge: true });
  if (!isDict(file) || !isDict(file.services) || !Object.keys(file.services).length) {
    throw new Error("No services were found. Paste a Compose file with a services section.");
  }
  const services = Object.fromEntries(Object.entries(file.services).map(([name, value]) => [name, isDict(value) ? value : {}]));
  const topNetworks = isDict(file.networks) ? file.networks : {};
  const names = orderServices(services);
  const blocks: string[] = [];
  const networks = new Map<string, boolean>();
  const defaultNetwork = `${typeof file.name === "string" ? file.name : "app"}_default`;

  const scalarFlags = invert({ ...SCALAR_KEYS, ...NUMBER_KEYS });
  const listFlags = invert(LIST_KEYS);
  const mapFlags = invert(MAP_KEYS);

  for (const name of names) {
    const service = services[name]!;
    const flags: string[][] = [["-d"], ["--name", String(service.container_name ?? name)]];
    const add = (flag: string, value: unknown): void => void flags.push([`--${flag}`, String(value)]);

    let image = service.image === undefined ? "" : String(service.image);
    if (service.build) {
      const build = isDict(service.build) ? service.build : { context: service.build };
      image ||= name;
      const parts = ["docker build", `-t ${shellQuote(image)}`];
      if (build.dockerfile) parts.push(`-f ${shellQuote(`${String(build.context ?? ".").replace(/\/$/, "")}/${build.dockerfile}`)}`);
      if (build.target) parts.push(`--target ${shellQuote(String(build.target))}`);
      for (const argument of pairs(build.args)) parts.push(`--build-arg ${shellQuote(argument)}`);
      blocks.push([...parts, shellQuote(String(build.context ?? "."))].join(" "));
    }
    if (!image) throw new Error(`Service ${name} has no image or build.`);

    for (const [key, value] of Object.entries(service)) {
      if (value === null || value === undefined || key === "container_name") continue;
      if (Object.hasOwn(scalarFlags, key)) add(scalarFlags[key]!, value);
      else if (Object.hasOwn(mapFlags, key)) pairs(value).forEach((pair) => add(mapFlags[key]!, pair));
      else if (Object.hasOwn(listFlags, key) && !HANDLED_KEYS.has(key)) {
        asList(value).forEach((item) => add(listFlags[key]!, isDict(item) ? item.path ?? item.source : item));
      } else if (!HANDLED_KEYS.has(key) && !key.startsWith("x-")) warnings.add(`${name}: ${key} has no docker run option and was skipped.`);
    }
    if (service.stdin_open) flags.push(["-i"]);
    if (service.tty) flags.push(["-t"]);
    for (const key of ["privileged", "read_only", "init", "oom_kill_disable"]) if (service[key] === true) flags.push([`--${key.replaceAll("_", "-")}`]);
    asList(service.ports).forEach((port) => flags.push(["-p", portToString(port)]));
    if (isDict(service.extra_hosts)) Object.entries(service.extra_hosts).forEach(([host, ip]) => add("add-host", `${host}:${ip}`));
    else asList(service.extra_hosts).forEach((host) => add("add-host", host));

    for (const volume of asList(service.volumes)) {
      if (!isDict(volume)) {
        flags.push(["-v", String(volume)]);
        continue;
      }
      const options = [`type=${volume.type ?? "volume"}`];
      if (volume.source) options.push(`source=${volume.source}`);
      options.push(`target=${volume.target}`);
      if (volume.read_only) options.push("readonly");
      if (isDict(volume.bind) && volume.bind.propagation) options.push(`bind-propagation=${volume.bind.propagation}`);
      if (isDict(volume.volume) && volume.volume.nocopy) options.push("volume-nocopy");
      if (isDict(volume.tmpfs) && volume.tmpfs.size) options.push(`tmpfs-size=${volume.tmpfs.size}`);
      add("mount", options.join(","));
    }
    asList(service.volumes_from).forEach((value) => add("volumes-from", String(value).replace(/^container:/, "")));

    if (service.network_mode) {
      const mode = String(service.network_mode);
      const target = mode.startsWith("service:") ? mode.slice(8) : "";
      add("network", target ? `container:${services[target]?.container_name ?? target}` : mode);
    } else {
      const own = isDict(service.networks) ? service.networks : Object.fromEntries(asList(service.networks).map((network) => [String(network), null]));
      const entries = Object.entries(own);
      if (!entries.length && names.length > 1) entries.push(["default", null]);
      for (const [key, options] of entries) {
        const definition = isDict(topNetworks[key]) ? topNetworks[key] : {};
        const network = String(definition.name ?? (key === "default" ? defaultNetwork : key));
        networks.set(network, Boolean(definition.external));
        const settings = [`name=${network}`, `alias=${name}`];
        if (isDict(options)) {
          asList(options.aliases).forEach((alias) => settings.push(`alias=${alias}`));
          if (options.ipv4_address) settings.push(`ip=${options.ipv4_address}`);
          if (options.ipv6_address) settings.push(`ip6=${options.ipv6_address}`);
        }
        if (entries.length > 1) add("network", settings.join(","));
        else {
          add("network", network);
          for (const setting of settings.slice(1)) {
            const [option, value] = setting.split("=");
            add(option === "alias" ? "network-alias" : option!, value);
          }
        }
      }
      if (entries.length > 1) warnings.add("Connecting to several networks in one docker run needs Docker 25 or newer.");
    }

    if (isDict(service.healthcheck)) {
      const health = service.healthcheck;
      if (health.disable) flags.push(["--no-healthcheck"]);
      const test = asList(health.test).map(String);
      if (test[0] === "NONE") flags.push(["--no-healthcheck"]);
      else if (test[0] === "CMD") add("health-cmd", test.slice(1).map(shellQuote).join(" "));
      else if (test.length) add("health-cmd", test[0] === "CMD-SHELL" ? test[1] : test[0]);
      for (const [flag, key] of Object.entries(HEALTH_KEYS)) if (health[key] !== undefined) add(flag, health[key]);
    }
    if (isDict(service.logging)) {
      if (service.logging.driver) add("log-driver", service.logging.driver);
      pairs(service.logging.options).forEach((option) => add("log-opt", option));
    }
    if (isDict(service.ulimits)) {
      for (const [limit, value] of Object.entries(service.ulimits)) add("ulimit", `${limit}=${isDict(value) ? `${value.soft}:${value.hard}` : value}`);
    }
    if (service.stop_grace_period) {
      const match = /^(?:(\d+)m)?(?:(\d+)s)?$/.exec(String(service.stop_grace_period));
      if (match) add("stop-timeout", Number(match[1] ?? 0) * 60 + Number(match[2] ?? 0));
      else warnings.add(`${name}: stop_grace_period ${service.stop_grace_period} was skipped.`);
    }
    if (service.gpus) add("gpus", typeof service.gpus === "string" ? service.gpus : "all");
    if (isDict(service.deploy)) {
      const resources = isDict(service.deploy.resources) ? service.deploy.resources : {};
      const limits = isDict(resources.limits) ? resources.limits : {};
      const reservations = isDict(resources.reservations) ? resources.reservations : {};
      if (limits.cpus) add("cpus", limits.cpus);
      if (limits.memory) add("memory", limits.memory);
      if (limits.pids) add("pids-limit", limits.pids);
      if (reservations.memory) add("memory-reservation", reservations.memory);
      const device = asList(reservations.devices)[0];
      if (isDict(device)) add("gpus", Array.isArray(device.device_ids) ? `"device=${device.device_ids.join(",")}"` : device.count ?? "all");
      if (Object.keys(service.deploy).some((key) => key !== "resources")) warnings.add(`${name}: only deploy.resources is converted.`);
    }
    if (isDict(service.depends_on) && Object.values(service.depends_on).some((value) => isDict(value) && value.condition && value.condition !== "service_started")) {
      warnings.add(`${name}: docker run does not wait for depends_on conditions. Start order is kept, but health is not checked.`);
    }

    const entrypoint = toWords(service.entrypoint);
    if (service.entrypoint !== undefined && service.entrypoint !== null) add("entrypoint", entrypoint[0] ?? "");
    const lines = flags.map((parts) => parts.map((part, position) => (position === 0 ? part : shellQuote(part))).join(" "));
    const command = [image, ...entrypoint.slice(1), ...toWords(service.command)].map(shellQuote).join(" ");
    blocks.push(["docker run", ...lines, command].join(" \\\n  ").replace("docker run \\\n  -d", "docker run -d"));
  }

  const creates = [...networks].filter(([, isExternal]) => !isExternal).map(([network]) => `docker network create ${shellQuote(network)}`);
  return { output: [...(creates.length ? [creates.join("\n")] : []), ...blocks].join("\n\n") + "\n", warnings: [...warnings] };
}
