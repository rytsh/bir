export type IpVersion = 4 | 6;

export interface IpAddress {
  version: IpVersion;
  value: bigint;
}

export interface Cidr extends IpAddress {
  prefix: number;
}

export interface VlsmRequest {
  name: string;
  hosts: number;
}

export interface VlsmAllocation extends VlsmRequest {
  cidr: Cidr;
  usable: bigint;
}

export const bitsOf = (version: IpVersion): number => (version === 4 ? 32 : 128);

const parseIpv4 = (text: string): bigint | null => {
  const parts = text.split(".");
  if (parts.length !== 4) return null;
  let value = 0n;
  for (const part of parts) {
    if (!/^(0|[1-9]\d{0,2})$/.test(part) || Number(part) > 255) return null;
    value = (value << 8n) | BigInt(part);
  }
  return value;
};

const parseIpv6 = (text: string): bigint | null => {
  let source = text;
  const lastColon = source.lastIndexOf(":");
  if (source.includes(".")) {
    const tail = parseIpv4(source.slice(lastColon + 1));
    if (lastColon < 0 || tail === null) return null;
    source = `${source.slice(0, lastColon + 1)}${(tail >> 16n).toString(16)}:${(tail & 0xffffn).toString(16)}`;
  }
  const halves = source.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves[1] ? halves[1].split(":") : [];
  const missing = 8 - head.length - tail.length;
  if (halves.length === 1 ? missing !== 0 : missing < 1) return null;
  const groups = [...head, ...Array<string>(missing).fill("0"), ...tail];
  if (!groups.every((group) => /^[0-9a-f]{1,4}$/i.test(group))) return null;
  return groups.reduce((value, group) => (value << 16n) | BigInt(`0x${group}`), 0n);
};

export const parseIp = (text: string): IpAddress | null => {
  const source = text.trim();
  const version: IpVersion = source.includes(":") ? 6 : 4;
  const value = version === 6 ? parseIpv6(source) : parseIpv4(source);
  return value === null ? null : { version, value };
};

const ipv6Groups = (value: bigint): string[] =>
  Array.from({ length: 8 }, (_, index) => ((value >> BigInt(112 - index * 16)) & 0xffffn).toString(16));

export const expandIpv6 = (value: bigint): string => ipv6Groups(value).map((group) => group.padStart(4, "0")).join(":");

export const formatIp = ({ version, value }: IpAddress): string => {
  if (version === 4) return [24n, 16n, 8n, 0n].map((shift) => (value >> shift) & 255n).join(".");
  if (value >> 32n === 0xffffn) return `::ffff:${formatIp({ version: 4, value: value & 0xffffffffn })}`;
  const groups = ipv6Groups(value);
  let start = -1;
  let length = 1;
  for (let index = 0; index < 8; index++) {
    let end = index;
    while (end < 8 && groups[end] === "0") end++;
    if (end - index > length) {
      start = index;
      length = end - index;
    }
    if (end > index) index = end;
  }
  if (start < 0) return groups.join(":");
  return `${groups.slice(0, start).join(":")}::${groups.slice(start + length).join(":")}`;
};

export const formatCidr = (cidr: Cidr): string => `${formatIp(cidr)}/${cidr.prefix}`;

export const cidrSize = (cidr: Cidr): bigint => 1n << BigInt(bitsOf(cidr.version) - cidr.prefix);

export const networkOf = (cidr: Cidr): Cidr => ({ ...cidr, value: cidr.value - (cidr.value % cidrSize(cidr)) });

export const lastAddress = (cidr: Cidr): IpAddress => ({
  version: cidr.version,
  value: networkOf(cidr).value + cidrSize(cidr) - 1n,
});

export const usableHosts = (cidr: Cidr): bigint => {
  const size = cidrSize(cidr);
  return cidr.version === 6 || size <= 2n ? size : size - 2n;
};

export const parseCidr = (text: string): Cidr => {
  const [address, prefixText, ...rest] = text.trim().split("/");
  const ip = parseIp(address);
  if (!ip || rest.length) throw new Error(`"${text.trim()}" is not a valid IP address or CIDR`);
  const max = bitsOf(ip.version);
  if (prefixText === undefined) return { ...ip, prefix: max };
  if (!/^\d{1,3}$/.test(prefixText) || Number(prefixText) > max) {
    throw new Error(`"${text.trim()}" needs a prefix between 0 and ${max}`);
  }
  return { ...ip, prefix: Number(prefixText) };
};

const IPV6_TYPES: [string, string][] = [
  ["::/128", "Unspecified"],
  ["::1/128", "Loopback"],
  ["::ffff:0:0/96", "IPv4-mapped"],
  ["64:ff9b::/96", "NAT64"],
  ["2001:db8::/32", "Documentation"],
  ["3fff::/20", "Documentation"],
  ["2001::/32", "Teredo"],
  ["2002::/16", "6to4"],
  ["fc00::/7", "Unique local (private)"],
  ["fe80::/10", "Link-local"],
  ["ff00::/8", "Multicast"],
  ["2000::/3", "Global unicast"],
];

export const contains = (outer: Cidr, inner: Cidr): boolean =>
  outer.version === inner.version &&
  outer.prefix <= inner.prefix &&
  networkOf(outer).value === networkOf({ ...inner, prefix: outer.prefix }).value;

export const ipv6Type = (value: bigint): string =>
  IPV6_TYPES.find(([range]) => contains(parseCidr(range), { version: 6, value, prefix: 128 }))?.[1] ?? "Reserved";

export const reverseZone = ({ version, value }: IpAddress): string =>
  version === 4
    ? `${formatIp({ version, value }).split(".").reverse().join(".")}.in-addr.arpa`
    : `${[...expandIpv6(value).replaceAll(":", "")].reverse().join(".")}.ip6.arpa`;

export const splitCidr = (cidr: Cidr, prefix: number, limit = 256): { total: bigint; subnets: Cidr[] } => {
  if (!Number.isInteger(prefix) || prefix < cidr.prefix || prefix > bitsOf(cidr.version)) {
    throw new Error(`The new prefix must be between ${cidr.prefix} and ${bitsOf(cidr.version)}`);
  }
  const total = 1n << BigInt(prefix - cidr.prefix);
  const first: Cidr = { ...networkOf(cidr), prefix };
  const size = cidrSize(first);
  const count = total > BigInt(limit) ? limit : Number(total);
  return { total, subnets: Array.from({ length: count }, (_, index) => ({ ...first, value: first.value + size * BigInt(index) })) };
};

export const allocateVlsm = (cidr: Cidr, requests: VlsmRequest[]): VlsmAllocation[] => {
  const network = networkOf(cidr);
  const end = network.value + cidrSize(network);
  let next = network.value;
  // Largest first keeps every block aligned without gaps.
  return requests
    .map((request) => {
      if (!Number.isSafeInteger(request.hosts) || request.hosts < 1) throw new Error(`"${request.name}" needs at least 1 host`);
      let prefix = bitsOf(cidr.version);
      while (prefix > 0 && usableHosts({ ...network, prefix }) < BigInt(request.hosts)) prefix--;
      return { ...request, prefix };
    })
    .sort((a, b) => a.prefix - b.prefix)
    .map(({ name, hosts, prefix }) => {
      const block: Cidr = { version: cidr.version, value: next, prefix };
      next += cidrSize(block);
      if (next > end) throw new Error(`${formatCidr(network)} is too small: "${name}" does not fit`);
      return { name, hosts, cidr: block, usable: usableHosts(block) };
    });
};

export const aggregateCidrs = (cidrs: Cidr[]): Cidr[] => {
  const sorted = cidrs
    .map(networkOf)
    .sort((a, b) => a.version - b.version || (a.value < b.value ? -1 : a.value > b.value ? 1 : a.prefix - b.prefix));
  const result: Cidr[] = [];
  for (const cidr of sorted) {
    if (result.length && contains(result[result.length - 1], cidr)) continue;
    result.push(cidr);
    while (result.length > 1) {
      const right = result[result.length - 1];
      const left = result[result.length - 2];
      if (left.version !== right.version || left.prefix !== right.prefix || left.prefix === 0) break;
      const parent = networkOf({ ...left, prefix: left.prefix - 1 });
      if (parent.value !== left.value || !contains(parent, right)) break;
      result.splice(-2, 2, parent);
    }
  }
  return result;
};
