<script lang="ts">
  import CodeMirror from "svelte-codemirror-editor";
  import { EditorView } from "@codemirror/view";
  import { json } from "@codemirror/lang-json";
  import {
    createDarkModeObserver,
    getInitialDarkMode,
    createTheme,
    editorHeightExtension,
  } from "../../lib/codemirror.js";
  import * as jose from "jose";
  import { checkClaims, decodeJwtParts, verifyJwt, type JwtCheck, type SecretEncoding } from "../../lib/jwt.ts";

  type Algorithm = "HS256" | "HS384" | "HS512" | "RS256" | "RS384" | "RS512" | "ES256" | "ES384" | "ES512";

  let tokenInput = $state("");
  let secret = $state("");
  let algorithm = $state<Algorithm>("HS256");
  let error = $state("");
  let copiedToken = $state(false);
  let isDark = $state(getInitialDarkMode());
  let isSigningEnabled = $state(false);

  let headerValue = $state("");
  let payloadValue = $state("");
  let verifyKey = $state("");
  let secretEncoding = $state<SecretEncoding>("text");
  let tokenAlgorithm = $state("");
  let claimChecks = $state<JwtCheck[]>([]);
  let verification = $state<JwtCheck | null>(null);

  const LEVEL_CLASS: Record<JwtCheck["level"], string> = {
    ok: "text-green-600",
    warning: "text-yellow-600",
    error: "text-red-600",
    info: "text-(--color-text-muted)",
  };

  let mounted = $state(false);
  let signTimeout: ReturnType<typeof setTimeout> | null = null;
  
  // Track the source of changes to prevent loops
  let lastTokenFromSign = "";

  const algorithmOptions: Algorithm[] = ["HS256", "HS384", "HS512", "RS256", "RS384", "RS512", "ES256", "ES384", "ES512"];

  const isSymmetricAlgorithm = (alg: Algorithm): boolean => {
    return alg.startsWith("HS");
  };

  // Import private key from PKCS8 PEM or JWK format
  const importPrivateKey = async (key: string, alg: Algorithm) => {
    const trimmedKey = key.trim();
    
    // Check if JWK (JSON format)
    if (trimmedKey.startsWith("{")) {
      try {
        const jwk = JSON.parse(trimmedKey) as jose.JWK;
        if (!jwk.kty) {
          throw new Error("Invalid JWK: missing 'kty' field");
        }
        return await jose.importJWK(jwk, alg);
      } catch (e) {
        if (e instanceof SyntaxError) {
          throw new Error("Invalid JSON format for JWK");
        }
        throw e;
      }
    }
    
    // Check if PKCS8 PEM
    if (trimmedKey.includes("-----BEGIN PRIVATE KEY-----")) {
      return await jose.importPKCS8(trimmedKey, alg);
    }
    
    throw new Error("Unsupported key format. Use PKCS8 PEM or JWK.");
  };

  const decodeToken = () => {
    error = "";

    const token = tokenInput.trim();
    if (!token) {
      headerValue = "";
      payloadValue = "";
      return;
    }

    try {
      const { header, payload } = decodeJwtParts(token);

      headerValue = JSON.stringify(header, null, 2);
      payloadValue = JSON.stringify(payload, null, 2);

      // Update algorithm from header
      if (algorithmOptions.includes(header.alg as Algorithm)) {
        algorithm = header.alg as Algorithm;
      }
    } catch (e) {
      error = e instanceof Error ? e.message : "Failed to decode JWT";
      headerValue = "";
      payloadValue = "";
    }
  };

  const signToken = async () => {
    if (!isSigningEnabled) return;

    if (!payloadValue.trim()) {
      tokenInput = "";
      lastTokenFromSign = "";
      return;
    }

    if (!secret.trim()) {
      error = "Secret/Private key is required for signing";
      return;
    }

    error = "";

    try {
      const payload = JSON.parse(payloadValue);
      let header: jose.JWTHeaderParameters = { alg: algorithm, typ: "JWT" };
      
      if (headerValue.trim()) {
        try {
          const parsedHeader = JSON.parse(headerValue);
          header = { ...header, ...parsedHeader, alg: algorithm };
        } catch {
          // Use default header if parsing fails
        }
      }

      let signedToken: string;

      if (isSymmetricAlgorithm(algorithm)) {
        // HMAC algorithms use a secret
        const secretKey = new TextEncoder().encode(secret);
        signedToken = await new jose.SignJWT(payload)
          .setProtectedHeader(header)
          .sign(secretKey);
      } else {
        // RSA/EC algorithms use a private key (PKCS8 or JWK)
        const privateKey = await importPrivateKey(secret, algorithm);
        signedToken = await new jose.SignJWT(payload)
          .setProtectedHeader(header)
          .sign(privateKey);
      }

      lastTokenFromSign = signedToken;
      tokenInput = signedToken;
    } catch (e) {
      if (e instanceof SyntaxError) {
        error = "Invalid JSON in payload";
      } else {
        error = e instanceof Error ? e.message : "Failed to sign JWT";
      }
    }
  };

  // Debounced sign function
  const debouncedSignToken = () => {
    if (signTimeout) {
      clearTimeout(signTimeout);
    }
    signTimeout = setTimeout(() => {
      signToken();
    }, 300);
  };

  // Extensions for header editor - toggle between editable and read-only
  let headerExtensions = $derived([
    ...createTheme(isDark),
    editorHeightExtension,
    EditorView.lineWrapping,
    json(),
    ...(isSigningEnabled ? [] : [
      EditorView.editable.of(false),
      EditorView.contentAttributes.of({ "aria-readonly": "true" }),
    ]),
  ]);

  // Extensions for payload editor - toggle between editable and read-only
  let payloadExtensions = $derived([
    ...createTheme(isDark),
    editorHeightExtension,
    EditorView.lineWrapping,
    json(),
    ...(isSigningEnabled ? [] : [
      EditorView.editable.of(false),
      EditorView.contentAttributes.of({ "aria-readonly": "true" }),
    ]),
  ]);

  $effect(() => {
    isDark = getInitialDarkMode();

    const cleanup = createDarkModeObserver((newIsDark) => {
      if (newIsDark !== isDark) isDark = newIsDark;
    });

    mounted = true;

    return () => {
      cleanup();
      if (signTimeout) clearTimeout(signTimeout);
    };
  });

  // Decode when token input changes from external source (not from signing)
  $effect(() => {
    tokenInput;
    if (mounted && tokenInput !== lastTokenFromSign) {
      lastTokenFromSign = "";
      decodeToken();
    }
  });

  // Verify the token against the key
  $effect(() => {
    const token = tokenInput;
    const key = verifyKey;
    const encoding = secretEncoding;
    let active = true;
    verification = null;
    try {
      const { header, payload } = decodeJwtParts(token);
      tokenAlgorithm = String(header.alg ?? "");
      claimChecks = checkClaims(payload);
    } catch {
      tokenAlgorithm = "";
      claimChecks = [];
      return;
    }
    if (key.trim() || tokenAlgorithm.toLowerCase() === "none") {
      verifyJwt(token, key, encoding)
        .then((valid): JwtCheck => valid ? { level: "ok", message: "The signature is valid" } : { level: "error", message: "The signature does not match this key" })
        .catch((e: unknown): JwtCheck => ({ level: "error", message: e instanceof Error ? e.message : "The signature could not be checked" }))
        .then((check) => {
          if (active) verification = check;
        });
    }
    return () => {
      active = false;
    };
  });

  // Re-sign when algorithm or secret changes (debounced)
  $effect(() => {
    algorithm;
    secret;
    if (mounted && isSigningEnabled) {
      debouncedSignToken();
    }
  });

  // Re-sign when header/payload changes in signing mode
  $effect(() => {
    headerValue;
    payloadValue;
    if (mounted && isSigningEnabled) {
      debouncedSignToken();
    }
  });

  const handleCopyToken = () => {
    if (tokenInput) {
      navigator.clipboard.writeText(tokenInput);
      copiedToken = true;
      setTimeout(() => { copiedToken = false; }, 2000);
    }
  };

  const handlePaste = () => {
    navigator.clipboard.readText().then((text) => {
      lastTokenFromSign = ""; // Reset so it decodes
      tokenInput = text;
    });
  };

  const handleClear = () => {
    lastTokenFromSign = "";
    tokenInput = "";
    secret = "";
    verifyKey = "";
    error = "";
    headerValue = "";
    payloadValue = "";
  };

  const handleSampleToken = () => {
    lastTokenFromSign = ""; // Reset so it decodes
    tokenInput = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c";
  };
</script>

<div class="h-full flex flex-col">
  <!-- Configuration -->
  <div class="mb-4 px-2 py-1 bg-(--color-bg-alt) border border-(--color-border)">
    <div class="flex flex-wrap items-center gap-3 lg:gap-4">
      <!-- Algorithm -->
      <div class="flex items-center gap-2">
        <label
          for="algorithm"
          class="text-xs tracking-wider text-(--color-text-light) font-medium"
        >
          Algorithm
        </label>
        <select
          id="algorithm"
          bind:value={algorithm}
          class="px-2 py-1.5 text-sm bg-(--color-bg) border border-(--color-border) text-(--color-text) focus:border-(--color-text-light) outline-none hover:cursor-pointer"
        >
          {#each algorithmOptions as alg}
            <option value={alg}>{alg}</option>
          {/each}
        </select>
      </div>

      <div class="hidden sm:block w-px h-6 bg-(--color-border)"></div>

      <!-- Enable Signing -->
      <label class="flex items-center gap-2 cursor-pointer">
        <input
          type="checkbox"
          bind:checked={isSigningEnabled}
          class="w-4 h-4 accent-(--color-text) hover:cursor-pointer"
        />
        <span class="text-sm text-(--color-text-muted)">Enable signing</span>
      </label>
    </div>

    <!-- Secret/Key Input -->
    {#if isSigningEnabled}
      <div class="mt-3 pt-3 border-t border-(--color-border)">
        <label
          for="secret"
          class="block text-xs tracking-wider text-(--color-text-light) font-medium mb-2"
        >
          {isSymmetricAlgorithm(algorithm) ? "Secret" : "Private Key (PKCS8 or JWK)"}
        </label>
        {#if isSymmetricAlgorithm(algorithm)}
          <input
            id="secret"
            type="text"
            bind:value={secret}
            placeholder="your-256-bit-secret"
            class="w-full px-3 py-2 bg-(--color-bg) border border-(--color-border) text-(--color-text) focus:border-(--color-text-light) outline-none font-mono text-sm"
          />
        {:else}
          <textarea
            id="secret"
            bind:value={secret}
            placeholder={'PKCS8: -----BEGIN PRIVATE KEY-----\nOr JWK: {"kty": "RSA", "n": "...", "d": "..."}'}
            rows="4"
            class="w-full px-3 py-2 bg-(--color-bg) border border-(--color-border) text-(--color-text) focus:border-(--color-text-light) outline-none font-mono text-sm resize-none"
          ></textarea>
        {/if}
      </div>
    {/if}
  </div>

  <!-- Error -->
  {#if error}
    <div class="mb-4 p-3 bg-(--color-error-bg) border border-(--color-error-border) text-(--color-error-text) text-sm">
      {error}
    </div>
  {/if}

  <!-- Token Input -->
  <div class="mb-4">
    <div class="flex justify-between items-center mb-2">
      <span class="text-xs tracking-wider text-(--color-text-light) font-medium">
        JWT Token
      </span>
      <div class="flex gap-3">
        <button
          onclick={handleSampleToken}
          class="text-xs text-(--color-text-muted) hover:text-(--color-text) transition-colors"
        >
          Sample
        </button>
        <button
          onclick={handlePaste}
          class="text-xs text-(--color-text-muted) hover:text-(--color-text) transition-colors"
        >
          Paste
        </button>
        <button
          onclick={handleCopyToken}
          class="text-xs text-(--color-text-muted) hover:text-(--color-text) transition-colors"
        >
          {copiedToken ? "Copied!" : "Copy"}
        </button>
        <button
          onclick={handleClear}
          class="text-xs text-(--color-text-muted) hover:text-(--color-text) transition-colors"
        >
          Clear
        </button>
      </div>
    </div>
    <textarea
      bind:value={tokenInput}
      placeholder="Paste your JWT token here..."
      rows="3"
      class="w-full px-3 py-2 bg-(--color-bg-alt) border border-(--color-border) text-(--color-text) focus:border-(--color-text-light) outline-none font-mono text-sm resize-none break-all"
    ></textarea>
  </div>

  <!-- Verification -->
  {#if tokenInput.trim() && !error}
    <div class="mb-4 p-3 bg-(--color-bg-alt) border border-(--color-border)">
      <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
        <label for="verify-key" class="text-xs tracking-wider text-(--color-text-light) font-medium">
          Verify signature ({tokenAlgorithm || "unknown algorithm"})
        </label>
        {#if tokenAlgorithm.startsWith("HS")}
          <select
            bind:value={secretEncoding}
            aria-label="Secret encoding"
            class="px-2 py-0.5 text-xs bg-(--color-bg) border border-(--color-border) text-(--color-text) outline-none"
          >
            <option value="text">Secret is text</option>
            <option value="base64">Secret is Base64</option>
            <option value="hex">Secret is hex</option>
          </select>
        {/if}
      </div>
      <textarea
        id="verify-key"
        bind:value={verifyKey}
        rows={tokenAlgorithm.startsWith("HS") ? 1 : 4}
        spellcheck="false"
        placeholder={tokenAlgorithm.startsWith("HS") ? "Secret" : "PEM public key, certificate, JWK, or JWKS"}
        class="w-full px-3 py-2 bg-(--color-bg) border border-(--color-border) text-(--color-text) focus:border-(--color-text-light) outline-none font-mono text-sm resize-y"
      ></textarea>
      <div class="mt-2 flex flex-col gap-1 text-sm" aria-live="polite">
        {#if verification}
          <p class={LEVEL_CLASS[verification.level]}>{verification.message}</p>
        {/if}
        {#each claimChecks as check (check.message)}
          <p class={LEVEL_CLASS[check.level]}>{check.message}</p>
        {/each}
      </div>
    </div>
  {/if}

  <!-- Decoded Output -->
  <div class="flex-1 flex flex-col lg:flex-row gap-4">
    <!-- Header -->
    <div class="flex-1 flex flex-col min-h-[150px]">
      <div class="flex justify-between items-center mb-2">
        <span class="text-xs tracking-wider text-(--color-text-light) font-medium">
          Header
        </span>
        {#if isSigningEnabled}
          <span class="text-xs text-(--color-text-muted)">Editable</span>
        {/if}
      </div>
      <div class="flex-1 border border-(--color-border) overflow-hidden">
        <CodeMirror
          bind:value={headerValue}
          placeholder={'{"alg": "HS256", "typ": "JWT"}'}
          extensions={headerExtensions}
        />
      </div>
    </div>

    <!-- Payload -->
    <div class="flex-[2] flex flex-col min-h-[200px]">
      <div class="flex justify-between items-center mb-2">
        <span class="text-xs tracking-wider text-(--color-text-light) font-medium">
          Payload
        </span>
        {#if isSigningEnabled}
          <span class="text-xs text-(--color-text-muted)">Editable</span>
        {/if}
      </div>
      <div class="flex-1 border border-(--color-border) overflow-hidden">
        <CodeMirror
          bind:value={payloadValue}
          placeholder={'{\n  "sub": "1234567890",\n  "name": "John Doe",\n  "iat": 1516239022\n}'}
          extensions={payloadExtensions}
        />
      </div>
    </div>
  </div>

  <!-- Info Section -->
  <div class="mt-4 p-3 bg-(--color-bg-alt) border border-(--color-border) text-sm text-(--color-text-muted)">
    <strong class="text-(--color-text)">About JWT:</strong>
    JSON Web Tokens (JWT) are an open standard (RFC 7519) for securely transmitting information between parties as a JSON object.
    Add a secret or public key to check the signature. Enable signing mode and provide a secret (for HS* algorithms) or private key in PKCS8 PEM or JWK format (for RS*/ES* algorithms) to edit the payload and generate a new signed token.
  </div>
</div>
