import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { verifyWebhook } from "../src/lib/webhook.ts";

const base = { provider: "github", secret: "s3cret", body: '{"a":1}', signature: "", timestamp: "", id: "", hash: "SHA-256" };
const mac = (key, text, encoding = "hex") => createHmac("sha256", key).update(text).digest(encoding);
const now = 1_700_000_000_000;
const check = (input) => verifyWebhook({ ...base, ...input }, now);

test("published examples", async () => {
  assert.ok((await check({ secret: "It's a Secret to Everybody", body: "Hello, World!", signature: "sha256=757107ea0eb2509fc211221cce984b8a37570b6d7586c22c46f4379c8b043e17" })).valid);
  const slack = await check({
    provider: "slack", secret: "8f742231b10e8888abcd99yyyzzz85a5", timestamp: "1531420618",
    signature: "v0=a2114d57b48eac39b9ad189dd8316235a7b4a8d21a10bd27519666489c69b503",
    body: "token=xyzz0WbapA4vBCDEFasx0q6G&team_id=T1DC2JH3J&team_domain=testteamnow&channel_id=G8PSS9T3V&channel_name=foobar&user_id=U2CERLKJA&user_name=roadrunner&command=%2Fwebhook-collect&text=&response_url=https%3A%2F%2Fhooks.slack.com%2Fcommands%2FT1DC2JH3J%2F397700885554%2F96rGlfmibIGlgcZRskXaIFfN&trigger_id=398738663015.47445629121.803a0bc887a14d10d2c447fce8b6703c",
  });
  assert.ok(slack.valid);
  assert.match(slack.notes.join(), /old/);
  const svix = await check({ provider: "standard", secret: "whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw", id: "msg_p5jXN8AQM9LWM0D4loKWxJek", timestamp: "1614265330", body: '{"test": 2432232314}', signature: "v1,g0hM9SsE+OTPJTGt/tmIKtSyZlE3uFJELVlNIOLJ1OE=" });
  assert.ok(svix.valid);
});

test("Stripe accepts any of several signatures", async () => {
  const good = mac("whsec_x", `1700000000.${base.body}`);
  const result = await check({ provider: "stripe", secret: "whsec_x", signature: `Stripe-Signature: t=1700000000,v1=${"0".repeat(64)},v1=${good},v0=abc` });
  assert.ok(result.valid);
  assert.deepEqual(result.notes, []);
});

test("the cause of a mismatch is named", async () => {
  const signature = `sha256=${mac("s3cret", base.body)}`;
  for (const [input, note] of [[{ body: '{"a":1}\n' }, /line break/], [{ body: '{\n  "a": 1\n}' }, /formatted/], [{ secret: "s3cret\n" }, /secret has spaces/], [{ secret: "wrong" }, /No common cause/]]) {
    const result = await check({ signature, ...input });
    assert.equal(result.valid, false);
    assert.match(result.notes.join(), note);
  }
});

test("Shopify and custom signatures", async () => {
  assert.ok((await check({ provider: "shopify", signature: mac("s3cret", base.body, "base64") })).valid);
  assert.ok((await check({ provider: "custom", signature: mac("s3cret", base.body).toUpperCase() })).valid);
  assert.ok((await check({ provider: "custom", signature: mac("s3cret", base.body, "base64") })).valid);
  await assert.rejects(check({ provider: "stripe", signature: "abc" }));
});
