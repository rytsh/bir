import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";
import * as YAML from "yaml";
import { composeToRun, runToCompose, shellQuote, splitShell } from "../src/lib/docker-compose.ts";

const compose = (command, external) => YAML.parse(runToCompose(command, external).output);

test("docker run becomes Compose", () => {
  const file = compose(`sudo docker run -dit --name=web -p 8080:80 -p127.0.0.1:53:53/udp -e A=1 -e "B=x y" -e C \\
    -v data:/data -v "$(pwd)":/app:ro --network back --network-alias api --restart unless-stopped --gpus all \\
    --memory 512m --cpus 1.5 --ulimit nofile=1:2 --health-cmd 'curl -f http://localhost || exit 1' --health-retries 3 nginx:1.27 nginx -g 'daemon off;'`);
  assert.deepEqual(file, {
    services: { web: {
      image: "nginx:1.27", stdin_open: true, tty: true, container_name: "web", ports: ["8080:80", "127.0.0.1:53:53/udp"],
      environment: { A: "1", B: "x y", C: null }, volumes: ["data:/data", "${PWD}:/app:ro"], restart: "unless-stopped",
      deploy: { resources: { reservations: { devices: [{ driver: "nvidia", count: "all", capabilities: ["gpu"] }] } } },
      mem_limit: "512m", cpus: 1.5, ulimits: { nofile: { soft: 1, hard: 2 } },
      healthcheck: { test: ["CMD-SHELL", "curl -f http://localhost || exit 1"], retries: 3 },
      networks: { back: { aliases: ["api"] } }, command: ["nginx", "-g", "daemon off;"],
    } },
    networks: { back: null }, volumes: { data: null },
  });
});

test("literal dollars are escaped and variables are kept", () => {
  assert.deepEqual(compose(`docker run -e 'P=a$b' -e "Q=$HOME" -e R=\\$x alpine`).services.alpine.environment, { P: "a$$b", Q: "$HOME", R: "$$x" });
});

test("several commands, name clashes, and external resources", () => {
  const file = compose("docker network create n\ndocker run redis\ndocker run --net n -v C:\\\\x:/y redis\ndocker run -v v:/v redis", true);
  assert.deepEqual(Object.keys(file.services), ["redis", "redis-2", "redis-3"]);
  assert.deepEqual(file.networks, { n: { external: true } });
  assert.deepEqual(file.volumes, { v: { external: true } });
});

test("bad docker input is explained", () => {
  assert.throws(() => runToCompose("docker run -p"), /needs a value/);
  assert.throws(() => runToCompose("docker run -d"), /No image/);
  assert.throws(() => runToCompose("docker run 'x"), /not closed/);
  assert.throws(() => runToCompose("ls"), /No docker run/);
  assert.match(runToCompose("docker run --bogus 1 alpine").warnings[0], /--bogus/);
});

test("shell quoting survives a real shell", () => {
  for (const value of ["", "a b", "it's", "$$x", "a`b", '"', "x;y&z", "\\"]) {
    assert.equal(execFileSync("sh", ["-c", `printf %s ${shellQuote(value)}`]).toString(), value.replaceAll("$$", "$"));
  }
  assert.equal(execFileSync("sh", ["-c", `V=1; printf %s ${shellQuote('a "${V}" $$V ${N:-d} `')}`]).toString(), 'a "1" $V d `');
});

test("Compose becomes docker run in dependency order", () => {
  const { output } = composeToRun(`
name: shop
services:
  api:
    build: { context: ./api, args: { V: 1 } }
    depends_on: [db]
    ports: ["80:80", { target: 90, published: 91, protocol: udp }]
    environment: ["A=b c"]
    entrypoint: ["sh", "-c"]
    command: ["echo $$HOME"]
  db:
    image: postgres:17
    volumes: [pg:/var/lib/postgresql/data, { type: bind, source: ./x, target: /x, read_only: true }]
volumes: { pg: {} }`);
  const commands = splitShell(output);
  assert.deepEqual(commands[0], ["docker", "network", "create", "shop_default"]);
  assert.deepEqual(commands[1].slice(0, 5), ["docker", "run", "-d", "--name", "db"]);
  assert.ok(commands[1].includes("type=bind,source=./x,target=/x,readonly"));
  assert.deepEqual(commands[2], ["docker", "build", "-t", "api", "--build-arg", "V=1", "./api"]);
  const api = commands[3].join(" ");
  assert.match(api, /-p 80:80 -p 91:90\/udp/);
  assert.match(api, /--entrypoint sh api -c echo .HOME$/);
});

test("run → Compose → run keeps the settings", () => {
  const first = runToCompose("docker run -d --name a --init --read-only -w /x -u 1:1 --cap-add NET_ADMIN --tmpfs /t --log-driver json-file --log-opt max-size=1m --stop-timeout 90 -l a.b=c busybox sleep '1 2'").output;
  const second = runToCompose(composeToRun(first).output).output;
  assert.deepEqual(YAML.parse(second), YAML.parse(first));
});
