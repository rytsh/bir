<script lang="ts">
  import CopyButton from "../ui/CopyButton.svelte";
  import ToolWorkbench from "../ui/ToolWorkbench.svelte";
  import { checkSaml, decodeSaml, formatXml, type SamlMessage } from "../../lib/saml.ts";
  import { errorMessage } from "../../lib/workbench.ts";

  const SAMPLE = `<samlp:Response xmlns:samlp="urn:oasis:names:tc:SAML:2.0:protocol" xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion" ID="_8e8dc5f6" Version="2.0" IssueInstant="2026-01-15T09:00:00Z" Destination="https://app.example.com/saml/acs" InResponseTo="_4fee3b04"><saml:Issuer>https://idp.example.com/metadata</saml:Issuer><samlp:Status><samlp:StatusCode Value="urn:oasis:names:tc:SAML:2.0:status:Success"/></samlp:Status><saml:Assertion ID="_d71a3a8e" Version="2.0" IssueInstant="2026-01-15T09:00:00Z"><saml:Issuer>https://idp.example.com/metadata</saml:Issuer><saml:Subject><saml:NameID Format="urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress">alice@example.com</saml:NameID><saml:SubjectConfirmation Method="urn:oasis:names:tc:SAML:2.0:cm:bearer"><saml:SubjectConfirmationData NotOnOrAfter="2026-01-15T09:05:00Z" Recipient="https://app.example.com/saml/acs" InResponseTo="_4fee3b04"/></saml:SubjectConfirmation></saml:Subject><saml:Conditions NotBefore="2026-01-15T08:59:30Z" NotOnOrAfter="2026-01-15T09:05:00Z"><saml:AudienceRestriction><saml:Audience>https://app.example.com/saml/metadata</saml:Audience></saml:AudienceRestriction></saml:Conditions><saml:AuthnStatement AuthnInstant="2026-01-15T08:58:12Z" SessionIndex="_be9967ab"><saml:AuthnContext><saml:AuthnContextClassRef>urn:oasis:names:tc:SAML:2.0:ac:classes:PasswordProtectedTransport</saml:AuthnContextClassRef></saml:AuthnContext></saml:AuthnStatement><saml:AttributeStatement><saml:Attribute Name="displayName"><saml:AttributeValue>Alice Example</saml:AttributeValue></saml:Attribute><saml:Attribute Name="groups"><saml:AttributeValue>admins</saml:AttributeValue><saml:AttributeValue>developers</saml:AttributeValue></saml:Attribute></saml:AttributeStatement></saml:Assertion></samlp:Response>`;
  const LEVELS = { ok: "OK", warning: "Warning", error: "Problem", info: "Info" };

  let input = $state<string>("");

  const result = $derived.by((): { message: SamlMessage | null; error: string } => {
    if (!input.trim()) return { message: null, error: "" };
    try {
      return { message: decodeSaml(input), error: "" };
    } catch (issue) {
      return { message: null, error: errorMessage(issue) };
    }
  });
  const message = $derived(result.message);
  const checks = $derived(message ? checkSaml(message) : []);
  const xml = $derived(message ? formatXml(message.xml) : "");

  const time = (value: string): string => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
  };
  const pem = (certificate: string): string => `-----BEGIN CERTIFICATE-----\n${certificate.match(/.{1,64}/g)?.join("\n") ?? ""}\n-----END CERTIFICATE-----\n`;
</script>

{#snippet rows(items: [string, string][])}
  <dl class="wb-detail-grid">
    {#each items.filter(([, value]) => value) as [label, value], index (index)}<dt>{label}</dt><dd class="wb-mono">{value}</dd>{/each}
  </dl>
{/snippet}

<ToolWorkbench>
  <section class="wb-panel">
    <div class="wb-panel-heading">
      <label for="saml-input">SAML message</label><span class="wb-spacer"></span>
      <button onclick={() => (input = SAMPLE)}>Sample</button><button onclick={() => (input = "")} disabled={!input}>Clear</button>
    </div>
    <textarea id="saml-input" class="wb-code editor" bind:value={input} spellcheck="false" placeholder="Paste a SAMLResponse or SAMLRequest value, a redirect URL, or XML"></textarea>
  </section>
  {#if result.error}<p class="wb-error" role="alert">{result.error}</p>{/if}

  {#if message}
    {#if checks.length}
      <section class="wb-panel">
        <div class="wb-panel-heading">Checks</div>
        <table><tbody>{#each checks as check, index (index)}<tr><td class={check.level}>{LEVELS[check.level]}</td><td>{check.message}</td></tr>{/each}</tbody></table>
      </section>
    {/if}

    <section class="wb-panel">
      <div class="wb-panel-heading">{message.type}</div>
      <div class="wb-padded">{@render rows([
        ["Format", message.binding], ["Status", message.status], ["Issuer", message.issuer], ["Issued", message.issueInstant && time(message.issueInstant)], ["Destination", message.destination],
        ["ID", message.id], ["In response to", message.inResponseTo], ["RelayState", message.relayState],
        ...message.details.map(({ label, value }): [string, string] => [label, value]),
        ["Algorithms", message.signatureAlgorithms.join(", ")],
      ])}</div>
    </section>

    {#each message.assertions as assertion, index (index)}
      <section class="wb-panel">
        <div class="wb-panel-heading">Assertion{message.assertions.length > 1 ? ` ${index + 1}` : ""}<span class="wb-small wb-muted">{assertion.signed ? "Has a signature" : "No own signature"}</span></div>
        <div class="wb-padded">{@render rows([
          ["User (NameID)", assertion.nameId], ["NameID format", assertion.nameIdFormat], ["Issuer", assertion.issuer], ["Audience", assertion.audiences.join(", ")],
          ["Valid from", assertion.notBefore && time(assertion.notBefore)], ["Valid until", assertion.notOnOrAfter && time(assertion.notOnOrAfter)],
          ["Recipient", assertion.recipient], ["Logged in", assertion.authnInstant && time(assertion.authnInstant)], ["Login method", assertion.authnContext], ["Session", assertion.sessionIndex],
        ])}</div>
        {#if assertion.attributes.length}
          <div class="wb-scroll"><table>
            <thead><tr><th>Attribute</th><th>Value</th></tr></thead>
            <tbody>{#each assertion.attributes as attribute, position (position)}<tr><td class="wb-mono">{attribute.name}{#if attribute.friendlyName}<br /><span class="wb-small wb-muted">{attribute.friendlyName}</span>{/if}</td><td class="wb-mono">{#each attribute.values as value, item (item)}<div>{value}</div>{/each}</td></tr>{/each}</tbody>
          </table></div>
        {/if}
      </section>
    {/each}

    {#each message.certificates as certificate, index (certificate)}
      <section class="wb-panel">
        <div class="wb-panel-heading">Certificate{message.certificates.length > 1 ? ` ${index + 1}` : ""}<span class="wb-spacer"></span><CopyButton text={pem(certificate)} label="Copy PEM" /></div>
        <p class="wb-padded wb-small wb-muted">Paste it into the <a class="underline" href="/network/x509/">X.509 Decoder</a> to see its owner and expiry date.</p>
      </section>
    {/each}

    <section class="wb-panel">
      <div class="wb-panel-heading">XML<span class="wb-spacer"></span><CopyButton text={message.xml} label="Copy original" /></div>
      <pre class="wb-padded xml">{xml}</pre>
    </section>
  {/if}
  <p class="wb-small wb-muted">Decoding happens in your browser. A current SAML response can be used to log in, so treat it like a password.</p>
</ToolWorkbench>

<style>
  :global(.workbench) .editor { display: block; border: 0; min-height: 9rem; }
  .xml { margin: 0; max-height: 36rem; overflow: auto; white-space: pre; overflow-wrap: normal; }
  .ok { color: #16a34a; } .warning { color: #ca8a04; } .error { color: #dc2626; } .info { color: var(--color-text-muted); }
</style>
