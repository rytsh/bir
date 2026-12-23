export interface IgnoreTemplate {
  id: string;
  label: string;
  group: "Language" | "Framework" | "Tool" | "Editor" | "System";
  rules: string;
}

export interface IgnoreRule {
  line: number;
  text: string;
  negated: boolean;
  directoryOnly: boolean;
  regex: RegExp;
}

export interface IgnoreResult {
  ignored: boolean;
  /** The rule that decided the result, if any. */
  rule?: IgnoreRule;
  /** The parent folder that was matched instead of the path itself. */
  parent?: string;
}

const template = (id: string, label: string, group: IgnoreTemplate["group"], rules: string): IgnoreTemplate => ({ id, label, group, rules: rules.trim().split(/\s*\n\s*/).join("\n") });

export const TEMPLATES: IgnoreTemplate[] = [
  template("node", "Node.js", "Language", `node_modules/
    dist/
    build/
    coverage/
    .npm/
    .eslintcache
    .stylelintcache
    *.tsbuildinfo
    *.tgz
    .pnpm-store/
    .yarn/*
    !.yarn/patches
    !.yarn/plugins
    !.yarn/releases
    !.yarn/sdks
    !.yarn/versions
    .pnp.*
    npm-debug.log*
    yarn-debug.log*
    yarn-error.log*
    pnpm-debug.log*`),
  template("python", "Python", "Language", `__pycache__/
    *.py[cod]
    *$py.class
    *.so
    .venv/
    venv/
    env/
    build/
    dist/
    *.egg-info/
    .eggs/
    .pytest_cache/
    .mypy_cache/
    .ruff_cache/
    .tox/
    .nox/
    .coverage
    .coverage.*
    htmlcov/
    .ipynb_checkpoints/`),
  template("go", "Go", "Language", `*.exe
    *.exe~
    *.dll
    *.so
    *.dylib
    *.test
    *.out
    coverage.*
    go.work
    go.work.sum`),
  template("rust", "Rust", "Language", `target/
    **/*.rs.bk
    *.pdb
    **/mutants.out*/`),
  template("java", "Java", "Language", `*.class
    *.jar
    *.war
    *.ear
    *.nar
    hs_err_pid*
    replay_pid*
    .mtj.tmp/
    !gradle/wrapper/gradle-wrapper.jar
    !.mvn/wrapper/maven-wrapper.jar`),
  template("kotlin", "Kotlin", "Language", `*.class
    *.jar
    .kotlin/
    !gradle/wrapper/gradle-wrapper.jar`),
  template("dotnet", "C# / .NET", "Language", `[Bb]in/
    [Oo]bj/
    [Dd]ebug/
    [Rr]elease/
    *.user
    *.suo
    *.userosscache
    .vs/
    artifacts/
    TestResults/
    *.nupkg
    *.snupkg`),
  template("c", "C / C++", "Language", `*.o
    *.obj
    *.a
    *.lib
    *.so
    *.so.*
    *.dylib
    *.dll
    *.exe
    *.out
    *.gch
    *.pch
    *.d
    *.dSYM/`),
  template("php", "PHP", "Language", `/vendor/
    composer.phar
    .phpunit.result.cache
    .phpunit.cache/
    .php-cs-fixer.cache`),
  template("ruby", "Ruby", "Language", `*.gem
    *.rbc
    /.bundle/
    /vendor/bundle
    /coverage/
    /tmp/
    .byebug_history`),
  template("swift", "Swift / Xcode", "Language", `xcuserdata/
    DerivedData/
    .build/
    .swiftpm/
    *.xcuserstate
    *.hmap
    *.ipa
    *.dSYM.zip
    *.dSYM`),
  template("dart", "Dart / Flutter", "Language", `.dart_tool/
    .packages
    build/
    .flutter-plugins
    .flutter-plugins-dependencies
    .pub-cache/
    .pub/`),
  template("elixir", "Elixir", "Language", `/_build/
    /deps/
    /cover/
    /doc/
    .fetch
    erl_crash.dump
    *.ez
    *.beam`),
  template("lua", "Lua", "Language", `luac.out
    *.src.rock
    /lua_modules/
    /.luarocks/`),
  template("nextjs", "Next.js", "Framework", `/.next/
    /out/
    next-env.d.ts
    .vercel`),
  template("nuxt", "Nuxt", "Framework", `.nuxt/
    .output/
    .data/
    .nitro/
    .cache/`),
  template("astro", "Astro", "Framework", `.astro/
    dist/`),
  template("sveltekit", "SvelteKit", "Framework", `.svelte-kit/
    /build/
    vite.config.js.timestamp-*
    vite.config.ts.timestamp-*`),
  template("angular", "Angular", "Framework", `/.angular/cache
    /dist/
    /out-tsc/
    /tmp/
    .sass-cache/`),
  template("django", "Django", "Framework", `*.log
    local_settings.py
    db.sqlite3
    db.sqlite3-journal
    /media/
    /staticfiles/`),
  template("laravel", "Laravel", "Framework", `/vendor/
    /node_modules/
    /public/build/
    /public/hot
    /public/storage
    /storage/*.key
    /storage/pail/
    .env.backup
    .env.production
    Homestead.json
    Homestead.yaml`),
  template("rails", "Ruby on Rails", "Framework", `/log/*
    /tmp/*
    !/log/.keep
    !/tmp/.keep
    /storage/*
    !/storage/.keep
    /public/assets
    /config/master.key
    /config/credentials/*.key`),
  template("android", "Android", "Framework", `.gradle/
    build/
    local.properties
    *.apk
    *.aab
    *.ap_
    *.dex
    .cxx/
    .externalNativeBuild/
    captures/
    *.jks
    *.keystore
    google-services.json`),
  template("unity", "Unity", "Framework", `/[Ll]ibrary/
    /[Tt]emp/
    /[Oo]bj/
    /[Bb]uild/
    /[Bb]uilds/
    /[Ll]ogs/
    /[Uu]ser[Ss]ettings/
    /[Mm]emoryCaptures/
    *.csproj
    *.sln
    *.pidb
    *.booproj
    sysinfo.txt
    crashlytics-build.properties`),
  template("godot", "Godot", "Framework", `.godot/
    .import/
    export.cfg
    export_credentials.cfg
    *.translation
    .mono/
    data_*/`),
  template("env", "Secrets (.env)", "Tool", `.env
    .env.*
    !.env.example
    *.pem
    *.key`),
  template("logs", "Logs and temporary files", "Tool", `logs/
    *.log
    *.tmp
    *.temp
    *.bak
    *.pid`),
  template("terraform", "Terraform", "Tool", `**/.terraform/*
    *.tfstate
    *.tfstate.*
    crash.log
    crash.*.log
    *.tfvars
    *.tfvars.json
    override.tf
    override.tf.json
    *_override.tf
    *_override.tf.json
    .terraformrc
    terraform.rc`),
  template("gradle", "Gradle", "Tool", `.gradle/
    build/
    !gradle/wrapper/gradle-wrapper.jar
    .gradletasknamecache`),
  template("maven", "Maven", "Tool", `target/
    pom.xml.tag
    pom.xml.releaseBackup
    pom.xml.versionsBackup
    release.properties
    dependency-reduced-pom.xml
    .mvn/timing.properties
    !.mvn/wrapper/maven-wrapper.jar`),
  template("cmake", "CMake", "Tool", `CMakeCache.txt
    CMakeFiles/
    CMakeUserPresets.json
    cmake_install.cmake
    install_manifest.txt
    compile_commands.json
    CTestTestfile.cmake
    _deps/
    cmake-build-*/`),
  template("vscode", "VS Code", "Editor", `.vscode/*
    !.vscode/settings.json
    !.vscode/tasks.json
    !.vscode/launch.json
    !.vscode/extensions.json
    .history/
    *.vsix`),
  template("jetbrains", "JetBrains", "Editor", `.idea/
    *.iml
    *.iws
    out/`),
  template("vim", "Vim", "Editor", `[._]*.s[a-v][a-z]
    [._]*.sw[a-p]
    Session.vim
    Sessionx.vim
    .netrwhist
    *~`),
  template("emacs", "Emacs", "Editor", `*~
    \\#*\\#
    .\\#*
    *.elc
    auto-save-list
    .dir-locals-2.el`),
  template("macos", "macOS", "System", `.DS_Store
    .AppleDouble
    .LSOverride
    ._*
    .Spotlight-V100
    .Trashes`),
  template("windows", "Windows", "System", `Thumbs.db
    Thumbs.db:encryptable
    ehthumbs.db
    [Dd]esktop.ini
    $RECYCLE.BIN/
    *.lnk`),
  template("linux", "Linux", "System", `*~
    .fuse_hidden*
    .directory
    .Trash-*
    .nfs*`),
];

/** Joins templates and leaves out rules that an earlier template already has. */
export function buildGitignore(ids: string[], custom: string = ""): string {
  const seen = new Set<string>();
  const sections: string[] = [];
  for (const id of ids) {
    const item = TEMPLATES.find((entry) => entry.id === id);
    if (!item) continue;
    // A later "!" rule only works after the rule it changes, so those are always kept
    const rules = item.rules.split("\n").filter((rule) => rule.startsWith("!") || !seen.has(rule));
    rules.forEach((rule) => seen.add(rule));
    if (rules.length) sections.push(`# ${item.label}\n${rules.join("\n")}`);
  }
  if (custom.trim()) sections.push(`# Custom\n${custom.trim()}`);
  return sections.length ? `${sections.join("\n\n")}\n` : "";
}

/** Git matches bytes, so "?" does not match a letter such as "é". */
const toByteString = (text: string): string => Array.from(new TextEncoder().encode(text), (byte) => String.fromCharCode(byte)).join("");

const POSIX_CLASSES: Record<string, string> = { alpha: "A-Za-z", digit: "0-9", alnum: "A-Za-z0-9", upper: "A-Z", lower: "a-z", space: "\\s", punct: "!-\\/:-@\\[-`{-~", xdigit: "A-Fa-f0-9", word: "\\w" };
const escapeRegex = (char: string): string => char.replace(/[\\^$.*+?()[\]{}|/-]/g, "\\$&");

/** Reads a [...] set. Returns null when it is not closed. */
function readSet(pattern: string, start: number): { source: string; end: number } | null {
  let index = start + 1;
  const negated = pattern[index] === "!" || pattern[index] === "^";
  if (negated) index++;
  let body = "";
  for (let first = true; index < pattern.length; first = false) {
    const char = pattern[index]!;
    if (char === "]" && !first) return { source: `(?!\\/)[${negated ? "^" : ""}${body}]`, end: index };
    const named = /^\[:(\w+):\]/.exec(pattern.slice(index));
    if (named && POSIX_CLASSES[named[1]!]) {
      body += POSIX_CLASSES[named[1]!];
      index += named[0].length;
      continue;
    }
    if (char === "\\" && index + 1 < pattern.length) {
      body += escapeRegex(pattern[index + 1]!);
      index += 2;
      continue;
    }
    const isRange = char === "-" && !first && pattern[index + 1] !== undefined && pattern[index + 1] !== "]";
    body += isRange ? "-" : escapeRegex(char);
    index++;
  }
  return null;
}

function globToRegex(pattern: string): string {
  let source = "";
  for (let index = 0; index < pattern.length; index++) {
    const char = pattern[index]!;
    if (char === "*") {
      let end = index;
      while (pattern[end + 1] === "*") end++;
      const before = index === 0 || pattern[index - 1] === "/";
      const after = pattern[end + 1];
      if (end > index && before && after === "/") {
        source += "(?:[^/]+\\/)*";
        index = end + 1;
      } else if (end > index && before && after === undefined) {
        source += ".+";
        index = end;
      } else {
        source += "[^/]*";
        index = end;
      }
    } else if (char === "?") source += "[^/]";
    else if (char === "[") {
      const set = readSet(pattern, index);
      if (!set) return "(?!)";
      source += set.source;
      index = set.end;
    } else if (char === "\\") {
      if (index + 1 >= pattern.length) return "(?!)";
      source += escapeRegex(pattern[++index]!);
    } else source += escapeRegex(char);
  }
  return source;
}

export function parseIgnore(source: string): IgnoreRule[] {
  const rules: IgnoreRule[] = [];
  for (const [index, raw] of source.replace(/^\uFEFF/, "").split(/\r?\n/).entries()) {
    // Trailing spaces are ignored unless they are escaped
    let pattern = /^(?:\\.|[^\\ ]|\\$| +(?! *$))*/.exec(raw)![0];
    if (!pattern || pattern.startsWith("#")) continue;
    const negated = pattern.startsWith("!");
    if (negated) pattern = pattern.slice(1);
    const directoryOnly = pattern.endsWith("/");
    if (directoryOnly) pattern = pattern.slice(0, -1);
    if (!pattern) continue;
    const anchored = pattern.includes("/");
    if (pattern.startsWith("/")) pattern = pattern.slice(1);
    let regex: RegExp;
    try {
      regex = new RegExp(`^${anchored ? "" : "(?:.*\\/)?"}${globToRegex(toByteString(pattern))}$`, "s");
    } catch {
      regex = /(?!)/;
    }
    rules.push({ line: index + 1, text: raw.trimEnd(), negated, directoryOnly, regex });
  }
  return rules;
}

/** Follows Git: a file cannot be included again when one of its folders is ignored. */
export function checkIgnore(rules: IgnoreRule[], input: string): IgnoreResult {
  const isDirectory = input.endsWith("/");
  const parts = input.replace(/^\.?\/+/, "").split("/").filter(Boolean);
  let last: IgnoreRule | undefined;
  for (let depth = 1; depth <= parts.length; depth++) {
    const path = parts.slice(0, depth).join("/");
    const directory = depth < parts.length || isDirectory;
    const rule = rules.findLast((item) => (!item.directoryOnly || directory) && item.regex.test(toByteString(path)));
    if (rule && !rule.negated) return { ignored: true, rule, ...(depth < parts.length ? { parent: `${path}/` } : {}) };
    if (depth === parts.length) last = rule;
  }
  return { ignored: false, ...(last ? { rule: last } : {}) };
}
