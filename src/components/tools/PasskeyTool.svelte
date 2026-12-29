<script lang="ts">
  import { onMount } from "svelte";
  import CopyButton from "../ui/CopyButton.svelte";
  import ToolWorkbench from "../ui/ToolWorkbench.svelte";
  import { formatValue, toHex } from "../../lib/binary-decode.ts";
  import {
    checkPasskey,
    fromBase64Url,
    parseCredential,
    parsePasskeyText,
    toBase64Url,
    verifyAssertion,
    type PasskeyCheck,
    type PasskeyPublicKey,
    type PasskeyReport,
  } from "../../lib/webauthn.ts";
  import { errorMessage } from "../../lib/workbench.ts";

  interface SavedPasskey {
    id: string;
    name: string;
    created: number;
    transports: string[];
    publicKey: PasskeyPublicKey;
  }

  interface Inspection {
    report: PasskeyReport;
    checks: PasskeyCheck[];
    json: string;
  }

  type SignalingCredential = typeof PublicKeyCredential & {
    signalUnknownCredential?: (options: { rpId: string; credentialId: string }) => Promise<void>;
  };

  const STORAGE_KEY = "passkey-tester-keys";
  const LEVELS = { ok: "OK", warning: "Warning", error: "Problem", info: "Info" };
  const ALGORITHMS = [
    { id: -7, label: "ES256" },
    { id: -257, label: "RS256" },
    { id: -8, label: "EdDSA" },
  ];

  let mode = $state<"test" | "decode">("test");
  let supported = $state(true);
  let capabilities = $state<[string, boolean][]>([]);
  let saved = $state<SavedPasskey[]>([]);
  let rpId = $state("");

  let name = $state("test@example.com");
  let attachment = $state<"" | AuthenticatorAttachment>("");
  let residentKey = $state<ResidentKeyRequirement>("required");
  let verification = $state<UserVerificationRequirement>("preferred");
  let attestation = $state<AttestationConveyancePreference>("none");
  let algorithms = $state<number[]>([-7, -257]);

  let busy = $state(false);
  let error = $state("");
  let notice = $state("");
  let live = $state.raw<Inspection | null>(null);

  let input = $state("");
  let expectedRpId = $state("");
  let expectedChallenge = $state("");
  let keyInput = $state("");
  let decoded = $state.raw<Inspection | null>(null);
  let decodeError = $state("");

  const inspection = $derived(mode === "test" ? live : decoded);

  onMount(() => {
    rpId = location.hostname;
    supported = window.isSecureContext && "PublicKeyCredential" in window;
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
      if (Array.isArray(stored)) saved = stored.filter((item) => item?.id && item?.publicKey?.jwk);
    } catch {
      saved = [];
    }
    if (supported) void loadCapabilities();
  });

  async function loadCapabilities(): Promise<void> {
    const list: [string, boolean][] = [];
    const probe = async (label: string, check?: () => Promise<boolean>): Promise<void> => {
      if (check) list.push([label, await check().catch(() => false)]);
    };
    await probe("Fingerprint, face, or PIN on this device", PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable?.bind(PublicKeyCredential));
    await probe("Passkey suggestions in login fields", PublicKeyCredential.isConditionalMediationAvailable?.bind(PublicKeyCredential));
    capabilities = list;
  }

  function persist(keys: SavedPasskey[]): void {
    saved = keys;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(keys));
    } catch {
      notice = "The public key could not be saved, so this passkey can only be tested until you close the page.";
    }
  }

  const random = (size: number): Uint8Array<ArrayBuffer> => crypto.getRandomValues(new Uint8Array(size));

  function explain(issue: unknown): string {
    if (!(issue instanceof DOMException)) return errorMessage(issue);
    if (issue.name === "NotAllowedError") return "The request was cancelled, timed out, or no matching passkey was found.";
    if (issue.name === "InvalidStateError") return "This device already has a passkey from this tool. Sign in with it, or remove it first.";
    if (issue.name === "NotSupportedError") return "The authenticator supports none of the chosen algorithms or options.";
    if (issue.name === "SecurityError") return "The browser does not allow passkeys on this address.";
    return issue.message;
  }

  async function run(action: () => Promise<void>): Promise<void> {
    busy = true;
    error = "";
    notice = "";
    try {
      await action();
    } catch (issue) {
      error = explain(issue);
    } finally {
      busy = false;
    }
  }

  async function inspect(credential: PublicKeyCredential, challenge: string): Promise<Inspection> {
    const { response } = credential;
    const fields: Record<string, unknown> = { clientDataJSON: toBase64Url(response.clientDataJSON) };
    if (response instanceof AuthenticatorAttestationResponse) {
      fields.attestationObject = toBase64Url(response.attestationObject);
      fields.transports = response.getTransports?.() ?? [];
    } else if (response instanceof AuthenticatorAssertionResponse) {
      fields.authenticatorData = toBase64Url(response.authenticatorData);
      fields.signature = toBase64Url(response.signature);
      if (response.userHandle) fields.userHandle = toBase64Url(response.userHandle);
    }
    const json = {
      id: credential.id,
      rawId: toBase64Url(credential.rawId),
      type: credential.type,
      authenticatorAttachment: credential.authenticatorAttachment ?? undefined,
      response: fields,
      clientExtensionResults: credential.getClientExtensionResults(),
    };
    const report = parseCredential(json);
    return { report, checks: await checkPasskey(report, { rpId, challenge }), json: JSON.stringify(json, null, 2) };
  }

  const create = (): Promise<void> => run(async () => {
    const challenge = random(32);
    const credential = await navigator.credentials.create({
      publicKey: {
        rp: { id: rpId, name: "1.tools passkey test" },
        user: { id: random(16), name: name.trim() || "test", displayName: name.trim() || "test" },
        challenge,
        pubKeyCredParams: algorithms.map((alg) => ({ type: "public-key", alg })),
        excludeCredentials: saved.map((item) => ({ type: "public-key", id: fromBase64Url(item.id), transports: item.transports as AuthenticatorTransport[] })),
        authenticatorSelection: { ...(attachment ? { authenticatorAttachment: attachment } : {}), residentKey, requireResidentKey: residentKey === "required", userVerification: verification },
        attestation,
        extensions: { credProps: true },
        timeout: 120_000,
      },
    });
    if (!(credential instanceof PublicKeyCredential)) throw new Error("The browser returned no passkey.");
    live = await inspect(credential, toBase64Url(challenge));
    const publicKey = live.report.authenticator?.publicKey;
    if (publicKey) persist([...saved, { id: credential.id, name: name.trim() || "test", created: Date.now(), transports: live.report.transports, publicKey }]);
  });

  const signIn = (key?: SavedPasskey): Promise<void> => run(async () => {
    const challenge = random(32);
    const credential = await navigator.credentials.get({
      publicKey: {
        rpId,
        challenge,
        userVerification: verification,
        allowCredentials: key ? [{ type: "public-key", id: fromBase64Url(key.id), transports: key.transports as AuthenticatorTransport[] }] : [],
        timeout: 120_000,
      },
    });
    if (!(credential instanceof PublicKeyCredential)) throw new Error("The browser returned no passkey.");
    const next = await inspect(credential, toBase64Url(challenge));
    const known = saved.find((item) => item.id === credential.id);
    next.checks.unshift(await signatureCheck(next.report, known?.publicKey));
    live = next;
  });

  async function signatureCheck(report: PasskeyReport, key?: PasskeyPublicKey): Promise<PasskeyCheck> {
    if (!key) return { level: "warning", message: "The signature was not checked, because the public key is not known here." };
    try {
      const valid = await verifyAssertion(report, key);
      return valid ? { level: "ok", message: "The signature is valid." } : { level: "error", message: "The signature is not valid for this public key." };
    } catch (issue) {
      return { level: "warning", message: `The signature was not checked. ${errorMessage(issue)}` };
    }
  }

  async function remove(key: SavedPasskey): Promise<void> {
    persist(saved.filter((item) => item.id !== key.id));
    const signal = (PublicKeyCredential as SignalingCredential).signalUnknownCredential;
    let asked = false;
    try {
      if (signal) {
        await signal.call(PublicKeyCredential, { rpId, credentialId: key.id });
        asked = true;
      }
    } catch {
      asked = false;
    }
    notice = asked
      ? "Your password manager was asked to remove this passkey. If it is still listed there, delete it by hand."
      : `This page forgot the passkey. Also delete the ${rpId} passkey in your password manager or security key.`;
  }

  function readPublicKey(text: string): PasskeyPublicKey {
    const jwk = JSON.parse(text) as JsonWebKey;
    const names: Record<string, string> = { "P-256": "ES256", "P-384": "ES384", "P-521": "ES512", Ed25519: "EdDSA" };
    const algorithmName = jwk.alg ?? names[jwk.crv ?? ""] ?? "RS256";
    return { algorithm: 0, algorithmName, jwk: { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, n: jwk.n, e: jwk.e } };
  }

  $effect(() => {
    const source = input.trim();
    const expected = { rpId: expectedRpId, challenge: expectedChallenge.trim() };
    const keyText = keyInput.trim();
    let active = true;
    decodeError = "";
    if (!source) {
      decoded = null;
      return;
    }
    const decode = async (): Promise<Inspection> => {
      const report = parsePasskeyText(source);
      const checks = await checkPasskey(report, expected);
      if (keyText && report.signature) {
        let key: PasskeyPublicKey;
        try {
          key = readPublicKey(keyText);
        } catch {
          throw new Error("The public key is not a valid JWK.");
        }
        checks.unshift(await signatureCheck(report, key));
      }
      return { report, checks, json: "" };
    };
    decode().then(
      (value) => { if (active) decoded = value; },
      (issue: unknown) => {
        if (!active) return;
        decoded = null;
        decodeError = errorMessage(issue);
      },
    );
    return () => { active = false; };
  });

  const pem = (der: Uint8Array): string => `-----BEGIN CERTIFICATE-----\n${btoa(Array.from(der, (byte) => String.fromCharCode(byte)).join("")).match(/.{1,64}/g)?.join("\n") ?? ""}\n-----END CERTIFICATE-----\n`;
  const yesNo = (value: boolean): string => (value ? "Yes" : "No");

  function rows(report: PasskeyReport): [string, string][] {
    const { authenticator, clientData } = report;
    return [
      ["Credential ID", report.credentialId],
      ["Origin", clientData?.origin ?? ""],
      ["Challenge", clientData?.challenge ?? ""],
      ["RP ID hash", authenticator?.rpIdHash ?? ""],
      ["User present", authenticator ? yesNo(authenticator.flags.userPresent) : ""],
      ["User verified", authenticator ? yesNo(authenticator.flags.userVerified) : ""],
      ["Can be synced", authenticator ? yesNo(authenticator.flags.backupEligible) : ""],
      ["Backed up", authenticator ? yesNo(authenticator.flags.backedUp) : ""],
      ["Signature counter", authenticator ? String(authenticator.signCount) : ""],
      ["Authenticator (AAGUID)", authenticator?.aaguid ?? ""],
      ["Key algorithm", authenticator?.publicKey?.algorithmName ?? ""],
      ["Attestation", report.attestationFormat],
      ["Transports", report.transports.join(", ")],
      ["User handle", report.userHandle],
      ["Signature", report.signature ? toHex(report.signature) : ""],
      ["Extensions", authenticator?.extensions === undefined ? "" : formatValue(authenticator.extensions, true)],
    ].filter((row): row is [string, string] => Boolean(row[1]));
  }
</script>

<ToolWorkbench>
  <div class="wb-tabs" role="group" aria-label="Mode">
    <button class="wb-plain" aria-pressed={mode === "test"} onclick={() => (mode = "test")}>Create and test</button>
    <button class="wb-plain" aria-pressed={mode === "decode"} onclick={() => (mode = "decode")}>Decode a response</button>
  </div>

  {#if mode === "test"}
    {#if !supported}<p class="wb-error">This browser or connection does not support passkeys. Open the page over HTTPS in a current browser. You can still decode responses.</p>{/if}
    <section class="wb-panel">
      <div class="wb-panel-heading">Options</div>
      <div class="wb-padded options">
        <label class="wb-field">User name<input bind:value={name} autocomplete="off" /></label>
        <label class="wb-field">Where to store it<select bind:value={attachment}><option value="">Let the user choose</option><option value="platform">This device</option><option value="cross-platform">Security key or phone</option></select></label>
        <label class="wb-field">User verification<select bind:value={verification}><option>preferred</option><option>required</option><option>discouraged</option></select></label>
        <label class="wb-field">Discoverable (residentKey)<select bind:value={residentKey}><option>required</option><option>preferred</option><option>discouraged</option></select></label>
        <label class="wb-field">Attestation<select bind:value={attestation}><option>none</option><option>indirect</option><option>direct</option></select></label>
        <fieldset>
          <legend>Algorithms</legend>
          {#each ALGORITHMS as item (item.id)}<label class="wb-check"><input type="checkbox" value={item.id} bind:group={algorithms} /> {item.label}</label>{/each}
        </fieldset>
      </div>
    </section>
    <div class="wb-toolbar">
      <button class="primary" onclick={create} disabled={busy || !supported || !algorithms.length}>Create passkey</button>
      <button onclick={() => signIn()} disabled={busy || !supported}>Sign in with any passkey</button>
      {#each capabilities as [label, available] (label)}<span class="wb-small wb-muted">{label}: {available ? "available" : "not available"}</span>{/each}
    </div>
    <div aria-live="polite">
      {#if error}<p class="wb-error">{error}</p>{/if}
      {#if notice}<p class="wb-note">{notice}</p>{/if}
    </div>
    {#if saved.length}
      <section class="wb-panel">
        <div class="wb-panel-heading">Passkeys made here</div>
        <div class="wb-scroll"><table><tbody>
          {#each saved as key (key.id)}
            <tr>
              <td>{key.name}</td><td class="wb-muted">{new Date(key.created).toLocaleString()}</td><td>{key.publicKey.algorithmName}</td>
              <td><div class="wb-toolbar"><button onclick={() => signIn(key)} disabled={busy}>Sign in</button><button onclick={() => remove(key)} disabled={busy}>Remove</button></div></td>
            </tr>
          {/each}
        </tbody></table></div>
      </section>
    {/if}
  {:else}
    <section class="wb-panel">
      <div class="wb-panel-heading"><label for="passkey-input">Passkey response</label><span class="wb-spacer"></span><button onclick={() => (input = live?.json ?? "")} disabled={!live}>Use last test</button><button onclick={() => (input = "")} disabled={!input}>Clear</button></div>
      <textarea id="passkey-input" class="wb-code editor" bind:value={input} spellcheck="false" placeholder="Paste the JSON your site sends, or one attestationObject, authenticatorData, or clientDataJSON value"></textarea>
    </section>
    <div class="options">
      <label class="wb-field">Expected RP ID (optional)<input bind:value={expectedRpId} placeholder="example.com" spellcheck="false" /></label>
      <label class="wb-field">Expected challenge, Base64URL (optional)<input class="wb-mono" bind:value={expectedChallenge} spellcheck="false" /></label>
    </div>
    <label class="wb-field">Public key as JWK, to check a sign-in signature (optional)<textarea class="wb-mono" rows="3" bind:value={keyInput} spellcheck="false" placeholder={'{"kty":"EC","crv":"P-256","x":"…","y":"…"}'}></textarea></label>
    {#if decodeError}<p class="wb-error" role="alert">{decodeError}</p>{/if}
  {/if}

  {#if inspection}
    {@const { report, checks, json } = inspection}
    {#if checks.length}
      <section class="wb-panel">
        <div class="wb-panel-heading">Checks</div>
        <table><tbody>{#each checks as check, index (index)}<tr><td class={check.level}>{LEVELS[check.level]}</td><td>{check.message}</td></tr>{/each}</tbody></table>
      </section>
    {/if}
    <section class="wb-panel">
      <div class="wb-panel-heading">{report.kind === "registration" ? "Registration" : "Sign-in"}<span class="wb-spacer"></span>{#if json}<CopyButton text={json} label="Copy JSON" />{/if}</div>
      <div class="wb-padded"><dl class="wb-detail-grid">{#each rows(report) as [label, value] (label)}<dt>{label}</dt><dd class="wb-mono">{value}</dd>{/each}</dl></div>
    </section>
    {#if report.authenticator?.publicKey}
      {@const jwk = JSON.stringify(report.authenticator.publicKey.jwk, null, 2)}
      <section class="wb-panel"><div class="wb-panel-heading">Public key<span class="wb-spacer"></span><CopyButton text={jwk} label="Copy JWK" /></div><pre class="wb-padded">{jwk}</pre></section>
    {/if}
    {#each report.attestationCertificates as certificate, index (index)}
      <section class="wb-panel"><div class="wb-panel-heading">Attestation certificate {index + 1}<span class="wb-spacer"></span><CopyButton text={pem(certificate)} label="Copy PEM" /></div><p class="wb-padded wb-small wb-muted">Paste it into the <a class="underline" href="/network/x509/">X.509 Decoder</a> to see its details. The certificate chain is not verified here.</p></section>
    {/each}
  {/if}
  <p class="wb-small wb-muted">Test passkeys belong to {rpId || "this site"} and are stored in your password manager or security key. This page keeps only their public keys, in this browser. Nothing is sent to a server.</p>
</ToolWorkbench>

<style>
  :global(.workbench) .editor { display: block; border: 0; min-height: 9rem; }
  .options { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 13rem), 1fr)); gap: 1rem; }
  fieldset { display: flex; flex-wrap: wrap; gap: .4rem 1rem; border: 0; margin: 0; padding: 0; }
  legend { margin-bottom: .4rem; padding: 0; color: var(--color-text-muted); font-size: .8rem; }
  .ok { color: #16a34a; } .warning { color: #ca8a04; } .error { color: #dc2626; } .info { color: var(--color-text-muted); }
</style>
