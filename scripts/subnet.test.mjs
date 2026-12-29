import assert from "node:assert/strict";
import test from "node:test";
import { aggregateCidrs, allocateVlsm, expandIpv6, formatCidr, formatIp, ipv6Type, lastAddress, networkOf, parseCidr, parseIp, reverseZone, splitCidr, usableHosts } from "../src/lib/subnet.ts";

test("IPv6 addresses are parsed and shortened (RFC 5952)", () => {
  for (const [input, output] of [["2001:DB8:0:0:1:0:0:1", "2001:db8::1:0:0:1"], ["::", "::"], ["::1", "::1"], ["1::", "1::"], ["1:0:2:3:4:5:6:7", "1:0:2:3:4:5:6:7"], ["::ffff:192.0.2.1", "::ffff:192.0.2.1"], ["fe80:0:0:0:0:0:0:1", "fe80::1"]]) assert.equal(formatIp(parseIp(input)), output);
  for (const bad of ["1::2::3", ":::", "1:2:3", "12345::", "1:2:3:4:5:6:7:8:9", "1:2:3:4:5:6:7::8:9", "256.1.1.1", "01.1.1.1", "::1.2.3"]) assert.equal(parseIp(bad), null, bad);
  assert.equal(expandIpv6(parseIp("2001:db8::1").value), "2001:0db8:0000:0000:0000:0000:0000:0001");
});

test("network, range, type, and reverse name", () => {
  const cidr = parseCidr("2001:db8:acad:1::5/48");
  assert.equal(formatCidr(networkOf(cidr)), "2001:db8:acad::/48");
  assert.equal(formatIp(lastAddress(cidr)), "2001:db8:acad:ffff:ffff:ffff:ffff:ffff");
  assert.equal(ipv6Type(parseIp("fd00::1").value), "Unique local (private)");
  assert.equal(ipv6Type(parseIp("2a00::1").value), "Global unicast");
  assert.equal(reverseZone(parseIp("192.0.2.5")), "5.2.0.192.in-addr.arpa");
  assert.throws(() => parseCidr("10.0.0.0/33"));
});

test("split and VLSM", () => {
  const { total, subnets } = splitCidr(parseCidr("10.0.0.7/22"), 24);
  assert.equal(total, 4n);
  assert.deepEqual(subnets.map(formatCidr), ["10.0.0.0/24", "10.0.1.0/24", "10.0.2.0/24", "10.0.3.0/24"]);
  assert.equal(splitCidr(parseCidr("2001:db8::/32"), 64).subnets.length, 256);
  const plan = allocateVlsm(parseCidr("192.168.0.0/24"), [{ name: "link", hosts: 2 }, { name: "a", hosts: 100 }, { name: "b", hosts: 50 }]);
  assert.deepEqual(plan.map((item) => `${item.name} ${formatCidr(item.cidr)}`), ["a 192.168.0.0/25", "b 192.168.0.128/26", "link 192.168.0.192/31"]);
  assert.throws(() => allocateVlsm(parseCidr("10.0.0.0/30"), [{ name: "a", hosts: 5 }]), /does not fit|too small/);
  assert.equal(usableHosts(parseCidr("10.0.0.0/24")), 254n);
});

test("ranges are merged", () => {
  const merge = (...items) => aggregateCidrs(items.map(parseCidr)).map(formatCidr);
  assert.deepEqual(merge("10.0.1.0/24", "10.0.0.0/24", "10.0.2.0/23"), ["10.0.0.0/22"]);
  assert.deepEqual(merge("10.0.1.0/24", "10.0.2.0/24"), ["10.0.1.0/24", "10.0.2.0/24"]);
  assert.deepEqual(merge("10.0.0.0/8", "10.1.2.3", "::/1", "8000::/1"), ["10.0.0.0/8", "::/0"]);
});
