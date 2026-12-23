export interface ServiceSettings {
  name: string;
  description: string;
  type: "simple" | "exec" | "notify" | "forking" | "oneshot";
  execStart: string;
  execStartPre: string;
  execReload: string;
  workingDirectory: string;
  user: string;
  group: string;
  environment: string;
  environmentFile: string;
  restart: "no" | "on-failure" | "always" | "on-abnormal";
  restartSec: string;
  waitForNetwork: boolean;
  after: string;
  requires: string;
  memoryMax: string;
  cpuQuota: string;
  tasksMax: string;
  hardening: boolean;
  writablePaths: string;
  timer: boolean;
  schedule: "calendar" | "interval";
  onCalendar: string;
  onBootSec: string;
  onUnitActiveSec: string;
  randomizedDelay: string;
  persistent: boolean;
  userUnit: boolean;
}

export interface UnitFile {
  name: string;
  content: string;
}

export interface UnitIssue {
  line: number;
  level: "error" | "warning";
  message: string;
}

export const defaultService = (): ServiceSettings => ({
  name: "myapp", description: "My application", type: "exec", execStart: "/usr/local/bin/myapp --port 8080", execStartPre: "", execReload: "",
  workingDirectory: "", user: "myapp", group: "", environment: "NODE_ENV=production", environmentFile: "", restart: "on-failure", restartSec: "5s",
  waitForNetwork: true, after: "", requires: "", memoryMax: "", cpuQuota: "", tasksMax: "", hardening: true, writablePaths: "",
  timer: false, schedule: "calendar", onCalendar: "daily", onBootSec: "5min", onUnitActiveSec: "1h", randomizedDelay: "", persistent: true, userUnit: false,
});

export const CALENDAR_PRESETS: { value: string; label: string }[] = [
  { value: "hourly", label: "Every hour" },
  { value: "daily", label: "Every day at midnight" },
  { value: "*-*-* 03:00:00", label: "Every day at 03:00" },
  { value: "Mon..Fri 09:00", label: "Weekdays at 09:00" },
  { value: "weekly", label: "Every Monday at midnight" },
  { value: "monthly", label: "First day of the month" },
  { value: "*:0/15", label: "Every 15 minutes" },
];

export const unitName = (name: string): string => name.trim().replace(/\.(service|timer)$/, "").replace(/[^\w:.@\\-]+/g, "-") || "myapp";

const quoteEnvironment = (assignment: string): string =>
  /[\s"'\\]/.test(assignment) ? `"${assignment.replace(/[\\"]/g, "\\$&")}"` : assignment;

export function generateUnits(settings: ServiceSettings): UnitFile[] {
  const name = unitName(settings.name);
  const line = (key: string, value: string): string[] => (value.trim() ? [`${key}=${value.trim().replace(/\s*\n\s*/g, " ")}`] : []);
  const after = [...(settings.waitForNetwork && !settings.userUnit ? ["network-online.target"] : []), ...settings.after.split(/\s+/).filter(Boolean)];
  for (const unit of settings.requires.split(/\s+/).filter(Boolean)) if (!after.includes(unit)) after.push(unit);
  const isJob = settings.timer;
  const type = isJob ? "oneshot" : settings.type;

  const unit = [
    "[Unit]",
    ...line("Description", settings.description),
    ...line("After", after.join(" ")),
    ...(settings.waitForNetwork && !settings.userUnit ? ["Wants=network-online.target"] : []),
    ...line("Requires", settings.requires),
  ];
  const service = [
    "[Service]",
    `Type=${type}`,
    ...(settings.userUnit ? [] : [...line("User", settings.user), ...line("Group", settings.group)]),
    ...line("WorkingDirectory", settings.workingDirectory),
    ...settings.environment.split("\n").map((item) => item.trim()).filter((item) => item && !item.startsWith("#")).map((item) => `Environment=${quoteEnvironment(item).replaceAll("%", "%%")}`),
    ...line("EnvironmentFile", settings.environmentFile),
    ...settings.execStartPre.split("\n").flatMap((command) => line("ExecStartPre", command)),
    ...line("ExecStart", settings.execStart),
    ...line("ExecReload", settings.execReload),
    ...(settings.restart === "no" || (type === "oneshot" && settings.restart === "always") ? [] : [`Restart=${settings.restart}`, ...line("RestartSec", settings.restartSec)]),
    ...line("MemoryMax", settings.memoryMax),
    ...line("CPUQuota", settings.cpuQuota),
    ...line("TasksMax", settings.tasksMax),
  ];
  if (settings.hardening) {
    service.push("", "# Hardening", "NoNewPrivileges=true", "PrivateTmp=true", "ProtectSystem=strict");
    if (!settings.userUnit) service.push("ProtectHome=true", "PrivateDevices=true", "ProtectKernelTunables=true", "ProtectKernelModules=true", "ProtectControlGroups=true");
    service.push("RestrictSUIDSGID=true", ...line("ReadWritePaths", settings.writablePaths));
  }
  const install = isJob ? [] : ["", "[Install]", `WantedBy=${settings.userUnit ? "default.target" : "multi-user.target"}`];
  const files: UnitFile[] = [{ name: `${name}.service`, content: [...unit, "", ...service, ...install].join("\n") + "\n" }];

  if (isJob) {
    files.push({ name: `${name}.timer`, content: [
      "[Unit]",
      `Description=Timer for ${settings.description.trim() || name}`,
      "",
      "[Timer]",
      ...(settings.schedule === "calendar"
        ? [...line("OnCalendar", settings.onCalendar), ...(settings.persistent ? ["Persistent=true"] : [])]
        : [...line("OnBootSec", settings.onBootSec), ...line("OnUnitActiveSec", settings.onUnitActiveSec)]),
      ...line("RandomizedDelaySec", settings.randomizedDelay),
      "",
      "[Install]",
      "WantedBy=timers.target",
    ].join("\n") + "\n" });
  }
  return files;
}

export function installCommands(settings: ServiceSettings): string {
  const name = unitName(settings.name);
  const active = settings.timer ? `${name}.timer` : `${name}.service`;
  const files = [`${name}.service`, ...(settings.timer ? [`${name}.timer`] : [])].join(" ");
  if (settings.userUnit) {
    return [`mkdir -p ~/.config/systemd/user`, `cp ${files} ~/.config/systemd/user/`, "systemctl --user daemon-reload", `systemctl --user enable --now ${active}`, `journalctl --user -u ${name}.service -f`].join("\n");
  }
  const user = settings.user.trim();
  return [
    ...(user && user !== "root" ? [`id ${user} >/dev/null 2>&1 || sudo useradd --system --shell /usr/sbin/nologin ${user}`] : []),
    `sudo cp ${files} /etc/systemd/system/`, "sudo systemctl daemon-reload", `sudo systemctl enable --now ${active}`,
    settings.timer ? `systemctl list-timers ${active}` : `systemctl status ${active}`, `journalctl -u ${name}.service -f`,
  ].join("\n");
}

// ---------------------------------------------------------------------------
// Checks
// ---------------------------------------------------------------------------

const UNIT_KEYS = "Description Documentation Wants Requires Requisite BindsTo PartOf Upholds Conflicts Before After OnFailure OnSuccess PropagatesReloadTo ReloadPropagatedFrom PropagatesStopTo StopPropagatedFrom JoinsNamespaceOf RequiresMountsFor WantsMountsFor OnFailureJobMode OnSuccessJobMode IgnoreOnIsolate StopWhenUnneeded RefuseManualStart RefuseManualStop AllowIsolate DefaultDependencies SurviveFinalKillSignal CollectMode FailureAction SuccessAction FailureActionExitStatus SuccessActionExitStatus JobTimeoutSec JobRunningTimeoutSec JobTimeoutAction JobTimeoutRebootArgument StartLimitIntervalSec StartLimitBurst StartLimitAction RebootArgument SourcePath";
const INSTALL_KEYS = "Alias WantedBy RequiredBy UpheldBy Also DefaultInstance";
const TIMER_KEYS = "OnActiveSec OnBootSec OnStartupSec OnUnitActiveSec OnUnitInactiveSec OnCalendar AccuracySec RandomizedDelaySec RandomizedOffsetSec FixedRandomDelay DeferReactivation OnClockChange OnTimezoneChange Unit Persistent WakeSystem RemainAfterElapse";
const SERVICE_KEYS = "Type ExitType RemainAfterExit GuessMainPID PIDFile BusName ExecStart ExecStartPre ExecStartPost ExecCondition ExecReload ExecReloadPost ExecStop ExecStopPost RestartSec RestartSteps RestartMaxDelaySec TimeoutStartSec TimeoutStopSec TimeoutAbortSec TimeoutSec TimeoutStartFailureMode TimeoutStopFailureMode RuntimeMaxSec RuntimeRandomizedExtraSec WatchdogSec Restart RestartMode SuccessExitStatus RestartPreventExitStatus RestartForceExitStatus RootDirectoryStartOnly NonBlocking NotifyAccess Sockets FileDescriptorStoreMax FileDescriptorStorePreserve USBFunctionDescriptors USBFunctionStrings OOMPolicy OpenFile ReloadSignal "
  + "WorkingDirectory RootDirectory RootImage RootImageOptions RootEphemeral RootHash RootHashSignature RootVerity RootImagePolicy MountImagePolicy ExtensionImagePolicy MountAPIVFS ProtectProc ProcSubset BindPaths BindReadOnlyPaths MountImages ExtensionImages ExtensionDirectories BindLogSockets User Group DynamicUser SupplementaryGroups SetLoginEnvironment PAMName CapabilityBoundingSet AmbientCapabilities NoNewPrivileges SecureBits SELinuxContext AppArmorProfile SmackProcessLabel UMask CoredumpFilter KeyringMode OOMScoreAdjust TimerSlackNSec Personality IgnoreSIGPIPE Nice CPUSchedulingPolicy CPUSchedulingPriority CPUSchedulingResetOnFork CPUAffinity NUMAPolicy NUMAMask IOSchedulingClass IOSchedulingPriority "
  + "ProtectSystem ProtectHome RuntimeDirectory StateDirectory CacheDirectory LogsDirectory ConfigurationDirectory RuntimeDirectoryMode StateDirectoryMode CacheDirectoryMode LogsDirectoryMode ConfigurationDirectoryMode RuntimeDirectoryPreserve StateDirectoryQuota StateDirectoryAccounting CacheDirectoryQuota CacheDirectoryAccounting LogsDirectoryQuota LogsDirectoryAccounting TimeoutCleanSec ReadWritePaths ReadOnlyPaths InaccessiblePaths ExecPaths NoExecPaths TemporaryFileSystem PrivateTmp PrivateDevices PrivateNetwork NetworkNamespacePath PrivateIPC IPCNamespacePath PrivatePIDs MemoryKSM PrivateUsers ProtectHostname ProtectClock ProtectKernelTunables ProtectKernelModules ProtectKernelLogs ProtectControlGroups RestrictAddressFamilies RestrictFileSystems RestrictNamespaces LockPersonality MemoryDenyWriteExecute RestrictRealtime RestrictSUIDSGID RemoveIPC PrivateMounts MountFlags SystemCallFilter SystemCallErrorNumber SystemCallArchitectures SystemCallLog "
  + "Environment EnvironmentFile PassEnvironment UnsetEnvironment StandardInput StandardOutput StandardError StandardInputText StandardInputData LogLevelMax LogExtraFields LogRateLimitIntervalSec LogRateLimitBurst LogFilterPatterns LogNamespace SyslogIdentifier SyslogFacility SyslogLevel SyslogLevelPrefix TTYPath TTYReset TTYVHangup TTYRows TTYColumns TTYVTDisallocate LoadCredential LoadCredentialEncrypted ImportCredential SetCredential SetCredentialEncrypted UtmpIdentifier UtmpMode "
  + "KillMode KillSignal RestartKillSignal SendSIGHUP SendSIGKILL FinalKillSignal WatchdogSignal Slice Delegate DelegateSubgroup DisableControllers CPUAccounting CPUWeight StartupCPUWeight CPUQuota CPUQuotaPeriodSec AllowedCPUs StartupAllowedCPUs AllowedMemoryNodes StartupAllowedMemoryNodes MemoryAccounting MemoryMin MemoryLow StartupMemoryLow DefaultMemoryMin DefaultMemoryLow MemoryHigh StartupMemoryHigh MemoryMax StartupMemoryMax MemorySwapMax StartupMemorySwapMax MemoryZSwapMax StartupMemoryZSwapMax MemoryZSwapWriteback TasksAccounting TasksMax IOAccounting IOWeight StartupIOWeight IODeviceWeight IOReadBandwidthMax IOWriteBandwidthMax IOReadIOPSMax IOWriteIOPSMax IODeviceLatencyTargetSec IPAccounting IPAddressAllow IPAddressDeny SocketBindAllow SocketBindDeny RestrictNetworkInterfaces NFTSet IPIngressFilterPath IPEgressFilterPath BPFProgram DeviceAllow DevicePolicy ManagedOOMSwap ManagedOOMMemoryPressure ManagedOOMMemoryPressureLimit ManagedOOMMemoryPressureDurationSec ManagedOOMPreference MemoryPressureWatch MemoryPressureThresholdSec CoredumpReceive";

const SECTION_KEYS: Record<string, Set<string>> = {
  Unit: new Set(UNIT_KEYS.split(" ")),
  Install: new Set(INSTALL_KEYS.split(" ")),
  Timer: new Set(TIMER_KEYS.split(" ")),
  Service: new Set(SERVICE_KEYS.split(" ")),
};

const REMOVED_KEYS: Record<string, string> = {
  MemoryLimit: "MemoryMax", CPUShares: "CPUWeight", StartupCPUShares: "StartupCPUWeight", BlockIOWeight: "IOWeight", BlockIOAccounting: "IOAccounting",
  BlockIOReadBandwidth: "IOReadBandwidthMax", BlockIOWriteBandwidth: "IOWriteBandwidthMax", StartLimitInterval: "StartLimitIntervalSec in [Unit]", PermissionsStartOnly: "the + prefix on Exec lines",
  ReadWriteDirectories: "ReadWritePaths", ReadOnlyDirectories: "ReadOnlyPaths", InaccessibleDirectories: "InaccessiblePaths",
};

const CHOICES: Record<string, string[]> = {
  Type: ["simple", "exec", "forking", "oneshot", "dbus", "notify", "notify-reload", "idle"],
  Restart: ["no", "on-success", "on-failure", "on-abnormal", "on-watchdog", "on-abort", "always"],
  KillMode: ["control-group", "mixed", "process", "none"],
  ProtectSystem: ["true", "false", "yes", "no", "on", "off", "1", "0", "full", "strict"],
};

const TIME_UNITS = "(?:usec|us|μs|µs|msec|ms|seconds?|secs?|s|minutes?|mins?|m|hours?|hrs?|hr|h|days?|d|weeks?|w|months?|M|years?|y)";
const TIME_SPAN = new RegExp(`^(?:\\d+(?:\\.\\d+)?\\s*${TIME_UNITS}?\\s*)+$`);

const WEEKDAYS = "(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*";
const COMPONENT = "(?:\\*|\\d+(?:\\.\\d+)?(?:\\.\\.\\d+(?:\\.\\d+)?)?)(?:/\\d+(?:\\.\\d+)?)?";
const FIELD = `${COMPONENT}(?:,${COMPONENT})*`;
const CALENDAR = new RegExp(`^(?:${WEEKDAYS}(?:(?:\\.\\.|-|,)${WEEKDAYS})*,?(?:\\s+|$))?(?:(?:${FIELD}-)?${FIELD}[-~]${FIELD}(?:\\s+|T|$))?(?:${FIELD}:${FIELD}(?::${FIELD})?)?(?:\\s*(?:UTC|[A-Z][A-Za-z_]+(?:/[A-Za-z_+-]+\\d*)+))?$`, "i");
const CALENDAR_WORDS = new Set(["minutely", "hourly", "daily", "weekly", "monthly", "quarterly", "semiannually", "yearly", "annually"]);

export function isCalendar(value: string): boolean {
  const text = value.trim();
  if (!text) return false;
  if (CALENDAR_WORDS.has(text.split(/\s+/)[0]!.toLowerCase()) || /^@\d+$/.test(text)) return true;
  if (!CALENDAR.test(text)) return false;
  const time = /(?:^|[\sT])(\d+):(\d+)(?::(\d+))?/.exec(text);
  return !time || (Number(time[1]) < 24 && Number(time[2]) < 60 && Number(time[3] ?? 0) < 60);
}

export function checkUnit(source: string): UnitIssue[] {
  const issues: UnitIssue[] = [];
  const report = (line: number, level: UnitIssue["level"], message: string): void => void issues.push({ line, level, message });
  const values = new Map<string, { value: string; line: number }[]>();
  const sections = new Map<string, number>();
  let section = "";
  const lines = source.replace(/\r\n?/g, "\n").split("\n");

  for (let index = 0; index < lines.length; index++) {
    const start = index + 1;
    let line = lines[index]!.trim();
    if (!line || /^[#;]/.test(line)) continue;
    while (line.endsWith("\\") && index + 1 < lines.length) {
      const next = lines[++index]!.trim();
      if (!/^[#;]/.test(next)) line = `${line.slice(0, -1).trimEnd()} ${next}`;
      else line = `${line}`;
    }
    const header = /^\[([^\]]+)\]$/.exec(line);
    if (header) {
      section = header[1]!;
      if (!sections.has(section)) sections.set(section, start);
      if (!SECTION_KEYS[section] && !section.startsWith("X-") && !["Socket", "Path", "Mount", "Automount", "Swap", "Slice", "Scope", "Container", "Pod", "Volume", "Network", "Kube", "Image", "Build"].includes(section)) report(start, "error", `Unknown section [${section}].`);
      continue;
    }
    const separator = line.indexOf("=");
    if (separator < 1) {
      report(start, "error", "Expected Key=Value.");
      continue;
    }
    if (!section) {
      report(start, "error", "This setting is outside a section.");
      continue;
    }
    const key = line.slice(0, separator).trim();
    const value = line.slice(separator + 1).trim();
    const id = `${section}.${key}`;
    // An empty assignment resets the list
    if (value) values.set(id, [...(values.get(id) ?? []), { value, line: start }]);
    else values.delete(id);

    const known = SECTION_KEYS[section];
    if (known && !known.has(key) && !key.startsWith("X-") && !/^(Condition|Assert)[A-Z]/.test(key) && !(section === "Service" && /^Limit[A-Z]+$/.test(key))) {
      const other = Object.keys(SECTION_KEYS).find((name) => SECTION_KEYS[name]!.has(key));
      const close = [...known].find((name) => name.toLowerCase() === key.toLowerCase());
      if (REMOVED_KEYS[key]) report(start, "warning", `${key} is outdated. Use ${REMOVED_KEYS[key]}.`);
      else report(start, "error", other ? `${key} belongs in [${other}], not [${section}].` : close ? `Unknown setting ${key}. Did you mean ${close}? Names are case-sensitive.` : `Unknown setting ${key} in [${section}].`);
      continue;
    }
    if (!value) continue;
    if (CHOICES[key] && !CHOICES[key].includes(value)) report(start, "error", `${key}=${value} is not valid. Use ${CHOICES[key].join(", ")}.`);
    if (/^Exec/.test(key)) {
      const command = value.replace(/^[-@:+!|]+/, "").trim();
      const program = command.split(/\s+/)[0] ?? "";
      if (!/^["'/%$]/.test(program)) report(start, "warning", `${key} should use a full path instead of ${program}. A relative name only works in a few standard directories.`);
      if (/(^|\s)(&&|\|\||\||>>?|<|&)(\s|$)/.test(command) && !/(^|\/)(ba|da|z|k)?sh\s/.test(command)) report(start, "warning", `${key} does not run in a shell, so pipes, redirects, and && do not work. Use /bin/sh -c '…'.`);
      if (/^~|\s~\//.test(command)) report(start, "warning", "~ is not expanded. Use a full path, or %h for the home directory.");
    }
    if (/Sec$/.test(key) && !["CPUQuotaPeriodSec"].includes(key) && !TIME_SPAN.test(value) && value !== "infinity") report(start, "error", `${key}=${value} is not a valid time. Examples: 30s, 5min, 1h 30min.`);
    if (key === "OnCalendar" && !isCalendar(value)) report(start, "error", `OnCalendar=${value} is not valid. Examples: daily, Mon..Fri 09:00, *-*-01 03:00:00.${/^[\d*/,-]+(\s+[\d*/,-]+){4}$/.test(value) ? " This looks like cron syntax." : ""}`);
    if (key === "WorkingDirectory" && !/^-?[/%~]/.test(value)) report(start, "error", "WorkingDirectory needs a full path.");
    if (key === "KillMode" && value === "none") report(start, "warning", "KillMode=none leaves processes running after the service stops.");
    if (key === "Environment" && /(password|secret|token|api_?key)[A-Z_]*=\S/i.test(value)) report(start, "warning", "Any user can read this value with systemctl show. Use LoadCredential or an EnvironmentFile that only root can read.");
    if (/[^\\]\s+#/.test(value) && !/["']/.test(value)) report(start, "warning", "Comments are only allowed on their own line. This text becomes part of the value.");
  }

  const get = (id: string): { value: string; line: number } | undefined => values.get(id)?.at(-1);
  const type = get("Service.Type")?.value ?? "simple";
  if (sections.has("Service")) {
    const starts = values.get("Service.ExecStart") ?? [];
    const serviceLine = sections.get("Service")!;
    if (!starts.length && !(type === "oneshot" && values.has("Service.ExecStop"))) report(serviceLine, "error", "[Service] needs ExecStart.");
    if (starts.length > 1 && type !== "oneshot") report(starts[1]!.line, "error", "Only Type=oneshot can have more than one ExecStart.");
    const restart = get("Service.Restart");
    if (type === "oneshot" && restart && ["always", "on-success"].includes(restart.value)) report(restart.line, "error", `Type=oneshot cannot use Restart=${restart.value}.`);
    if (type === "forking" && !values.has("Service.PIDFile")) report(get("Service.Type")!.line, "warning", "Type=forking works best with PIDFile. If the program can run in the foreground, use Type=exec.");
    const background = starts.find(({ value }) => /\s(-d|--daemon|--daemonize)(\s|$)/.test(value));
    if (background && type !== "forking" && type !== "oneshot") report(background.line, "warning", "This command may go to the background. systemd would then think it has stopped. Run it in the foreground.");
    if (!values.has("Service.User") && !values.has("Service.DynamicUser") && get("Install.WantedBy")?.value !== "default.target") report(serviceLine, "warning", "No User is set, so a system service runs as root.");
  }
  if (sections.has("Timer")) {
    if (![...values.keys()].some((id) => /^Timer\.On(Active|Boot|Startup|UnitActive|UnitInactive)Sec$|^Timer\.OnCalendar$/.test(id))) report(sections.get("Timer")!, "error", "[Timer] needs OnCalendar or another On…Sec setting.");
    const active = get("Timer.OnUnitActiveSec") ?? get("Timer.OnUnitInactiveSec");
    if (active && !["OnBootSec", "OnStartupSec", "OnActiveSec", "OnCalendar"].some((key) => values.has(`Timer.${key}`))) report(active.line, "warning", "The timer never starts the first time. Add OnBootSec or OnActiveSec.");
    const persistent = get("Timer.Persistent");
    if (persistent && !values.has("Timer.OnCalendar")) report(persistent.line, "warning", "Persistent only works with OnCalendar.");
    const wanted = get("Install.WantedBy");
    if (wanted && wanted.value !== "timers.target") report(wanted.line, "warning", "Timers normally use WantedBy=timers.target.");
  }
  const after = (values.get("Unit.After") ?? []).flatMap(({ value }) => value.split(/\s+/));
  const wants = ["Wants", "Requires"].flatMap((key) => values.get(`Unit.${key}`) ?? []).flatMap(({ value }) => value.split(/\s+/));
  if (after.includes("network-online.target") && !wants.includes("network-online.target")) report(values.get("Unit.After")![0]!.line, "warning", "After=network-online.target also needs Wants=network-online.target.");
  for (const { value, line } of values.get("Unit.Requires") ?? []) {
    for (const unit of value.split(/\s+/)) if (!after.includes(unit)) report(line, "warning", `Requires=${unit} does not set the start order. Add After=${unit}.`);
  }
  if (!sections.size && source.trim()) report(1, "error", "No sections were found. A unit file starts with [Unit].");
  return issues.sort((a, b) => a.line - b.line);
}
