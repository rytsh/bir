export interface PlanNode {
  id: number;
  type: string;
  target: string;
  label: string;
  startupCost: number | null;
  totalCost: number | null;
  planRows: number | null;
  actualTime: number | null;
  actualRows: number | null;
  loops: number | null;
  neverExecuted: boolean;
  details: [string, string][];
  children: PlanNode[];
  /** Milliseconds over all loops, corrected for parallel workers. */
  time: number | null;
  selfTime: number | null;
  warnings: string[];
}

export interface QueryPlan {
  root: PlanNode;
  analyzed: boolean;
  planningTime: number | null;
  executionTime: number | null;
}

type JsonPlan = Record<string, unknown>;

const number = (value: unknown): number | null => {
  if (value === undefined || value === null || value === "") return null;
  const result = Number(value);
  return Number.isFinite(result) ? result : null;
};

const emptyNode = (id: number): PlanNode => ({
  id, type: "", target: "", label: "", startupCost: null, totalCost: null, planRows: null, actualTime: null, actualRows: null,
  loops: null, neverExecuted: false, details: [], children: [], time: null, selfTime: null, warnings: [],
});

const CORE_KEYS = new Set([
  "Node Type", "Plans", "Relation Name", "Alias", "Schema", "Index Name", "CTE Name", "Function Name", "Subplan Name", "Parent Relationship", "Startup Cost",
  "Total Cost", "Plan Rows", "Plan Width", "Actual Startup Time", "Actual Total Time", "Actual Rows", "Actual Loops",
  "Parallel Aware", "Async Capable", "Join Type", "Strategy", "Partial Mode", "Operation", "Workers", "Scan Direction", "Disabled",
]);

const jsonType = (plan: JsonPlan): string => {
  let type = String(plan["Node Type"] ?? "Unknown");
  const strategy = plan.Strategy;
  if (type === "Aggregate" && strategy === "Hashed") type = "HashAggregate";
  else if (type === "Aggregate" && strategy === "Sorted") type = "GroupAggregate";
  else if (type === "Aggregate" && strategy === "Mixed") type = "MixedAggregate";
  if (type === "ModifyTable" && plan.Operation) type = String(plan.Operation);
  if (plan["Partial Mode"] && plan["Partial Mode"] !== "Simple") type = `${plan["Partial Mode"]} ${type}`;
  if (plan["Join Type"] && plan["Join Type"] !== "Inner") type = type === "Nested Loop" ? `${type} ${plan["Join Type"]} Join` : type.replace(/ Join$/, ` ${plan["Join Type"]} Join`);
  if (plan["Parallel Aware"] === true) type = `Parallel ${type}`;
  return type;
};

const parseJson = (source: string): QueryPlan => {
  const parsed = JSON.parse(source) as JsonPlan | JsonPlan[];
  const top = Array.isArray(parsed) ? parsed[0] : parsed;
  const plan = (top?.Plan ?? top) as JsonPlan | undefined;
  if (!plan?.["Node Type"]) throw new Error("This JSON is not a PostgreSQL plan");
  let id = 0;
  const convert = (item: JsonPlan): PlanNode => {
    const relation = String(item["Relation Name"] ?? item["CTE Name"] ?? item["Function Name"] ?? "");
    const alias = String(item.Alias ?? "");
    const loops = number(item["Actual Loops"]);
    const node: PlanNode = {
      ...emptyNode(id++),
      type: jsonType(item),
      target: [item["Index Name"], relation && alias && alias !== relation ? `${relation} ${alias}` : relation || alias].filter(Boolean).join(" on "),
      label: String(item["Subplan Name"] ?? ""),
      startupCost: number(item["Startup Cost"]),
      totalCost: number(item["Total Cost"]),
      planRows: number(item["Plan Rows"]),
      actualTime: loops === 0 ? null : number(item["Actual Total Time"]),
      actualRows: loops === 0 ? null : number(item["Actual Rows"]),
      loops,
      neverExecuted: loops === 0,
      details: Object.entries(item)
        .filter(([key, value]) => !CORE_KEYS.has(key) && value !== null && value !== 0)
        .map(([key, value]) => [key, Array.isArray(value) ? value.map((part) => (typeof part === "object" ? JSON.stringify(part) : String(part))).join(", ") : typeof value === "object" ? JSON.stringify(value) : String(value)]),
    };
    node.children = ((item.Plans as JsonPlan[] | undefined) ?? []).map(convert);
    return node;
  };
  return { root: convert(plan), analyzed: false, planningTime: number(top?.["Planning Time"]), executionTime: number(top?.["Execution Time"]) };
};

const COST = /\s+\(cost=([\d.]+)\.\.([\d.]+) rows=(\d+) width=\d+\)/;
const ACTUAL = /\s+\(actual (?:time=([\d.]+)\.\.([\d.]+) )?rows=([\d.]+) loops=(\d+)\)/;
const NEVER = /\s+\(never executed\)/;

const cleanText = (source: string): string[] => {
  const rows = source.replaceAll("\t", "        ").split(/\r?\n/).filter((line) => line.trim() && !/^\s*(QUERY PLAN|[-+]{3,}|\(\d+ rows?\))\s*$/i.test(line));
  const boxed = rows.length > 0 && rows.every((line) => /^\s*[|│].*[|│]\s*$/.test(line));
  const quoted = rows.length > 0 && rows.every((line) => /^\s*".*"\s*$/.test(line));
  return rows
    .map((line) => (boxed ? line.replace(/^\s*[|│] ?/, "").replace(/\s*[|│]\s*$/, "") : quoted ? line.trim().slice(1, -1).replaceAll('""', '"') : line).replace(/\s*\+?\s*$/, ""))
    .filter((line) => line.trim() && !/^\s*QUERY PLAN\s*$/i.test(line));
};

const parseText = (source: string): QueryPlan => {
  const stack: { indent: number; node: PlanNode }[] = [];
  const plan: { root: PlanNode | null; planningTime: number | null; executionTime: number | null } = { root: null, planningTime: null, executionTime: null };
  let id = 0;
  let label = "";
  let base = 0;
  let footer = false;
  for (const line of cleanText(source)) {
    const indent = line.length - line.trimStart().length;
    const text = line.trim();
    const arrow = text.startsWith("->");
    if (!plan.root) base = indent;
    else if (!arrow && indent <= base) footer = true;
    const time = /^(Planning|Execution) Time: ([\d.]+) ms|^Total runtime: ([\d.]+) ms/i.exec(text);
    if (time) {
      if (time[1]?.toLowerCase() === "planning") plan.planningTime = Number(time[2]);
      else plan.executionTime = Number(time[2] ?? time[3]);
      continue;
    }
    if (footer) continue;
    if (!plan.root || arrow || COST.test(text) || ACTUAL.test(text)) {
      if (!plan.root && !COST.test(text) && !ACTUAL.test(text)) throw new Error("This does not look like PostgreSQL EXPLAIN output");
      const cost = COST.exec(text);
      const actual = ACTUAL.exec(text);
      const name = text.replace(/^->\s*/, "").replace(COST, "").replace(ACTUAL, "").replace(NEVER, "").trim();
      const [, type, target = ""] = /^(.*?)(?: (?:using|on) (.*))?$/.exec(name) ?? [];
      const node: PlanNode = {
        ...emptyNode(id++),
        type,
        target,
        label,
        startupCost: number(cost?.[1]),
        totalCost: number(cost?.[2]),
        planRows: number(cost?.[3]),
        actualTime: number(actual?.[2]),
        actualRows: number(actual?.[3]),
        loops: number(actual?.[4]),
        neverExecuted: NEVER.test(text),
      };
      label = "";
      while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop();
      if (stack.length) stack[stack.length - 1].node.children.push(node);
      else if (plan.root) throw new Error("The indentation of the plan was lost. Copy it again or use FORMAT JSON");
      else plan.root = node;
      stack.push({ indent, node });
      continue;
    }
    if (/^(InitPlan|SubPlan|CTE)\s/.test(text) && !text.includes(": ")) {
      label = text;
      continue;
    }
    const split = text.indexOf(": ");
    const node = stack[stack.length - 1].node;
    if (split > 0) node.details.push([text.slice(0, split), text.slice(split + 2)]);
    else node.details.push(["Info", text]);
  }
  if (!plan.root) throw new Error("Paste the output of EXPLAIN");
  return { root: plan.root, analyzed: false, planningTime: plan.planningTime, executionTime: plan.executionTime };
};

export const flatten = (node: PlanNode): PlanNode[] => [node, ...node.children.flatMap(flatten)];

const detail = (node: PlanNode, name: string): string => node.details.find(([key]) => key === name)?.[1] ?? "";
const leadingNumber = (text: string): number => Number(/[\d.]+/.exec(text)?.[0] ?? 0);

const measure = (root: PlanNode): void => {
  const setTime = (node: PlanNode, processes: number): void => {
    if (node.actualTime !== null) node.time = node.actualTime * Math.max(1, (node.loops ?? 1) / processes);
    const launched = /^Gather/.test(node.type) ? leadingNumber(detail(node, "Workers Launched")) : 0;
    for (const child of node.children) setTime(child, launched ? launched + 1 : processes);
  };
  setTime(root, 1);
  const nodes = flatten(root);
  // A CTE is listed under the parent, but its time is spent in the scans that read it.
  const isCte = (node: PlanNode): boolean => node.label.startsWith("CTE ");
  for (const node of nodes) {
    if (node.time === null) continue;
    node.selfTime = node.time - node.children.reduce((sum, child) => sum + (isCte(child) ? 0 : child.time ?? 0), 0);
  }
  for (const cte of nodes.filter(isCte)) {
    const name = cte.label.slice(4);
    const scan = nodes
      .filter((node) => node.type.endsWith("CTE Scan") && node.target.split(" ")[0] === name)
      .sort((a, b) => (b.time ?? 0) - (a.time ?? 0))[0];
    if (scan?.selfTime != null) scan.selfTime -= cte.time ?? 0;
  }
  for (const node of nodes) if (node.selfTime !== null) node.selfTime = Math.max(0, node.selfTime);
};

const addWarnings = (root: PlanNode): void => {
  const total = root.time ?? 0;
  for (const node of flatten(root)) {
    const loops = node.loops ?? 1;
    if (total > 0 && node.selfTime !== null && node.selfTime / total >= 0.3) node.warnings.push(`Takes ${Math.round((node.selfTime / total) * 100)}% of the total time`);
    if (node.planRows !== null && node.actualRows !== null) {
      const planned = Math.max(1, node.planRows);
      const actual = Math.max(1, node.actualRows);
      const factor = Math.max(planned / actual, actual / planned);
      // LIMIT stops its children early, so fewer rows than planned is normal there.
      if (factor >= 10 && Math.max(planned, actual) * loops >= 100) {
        node.warnings.push(`Row estimate is ${Math.round(factor).toLocaleString("en")}× too ${planned > actual ? "high" : "low"}. ANALYZE on the table may help`);
      }
    }
    const removed = leadingNumber(detail(node, "Rows Removed by Filter"));
    if (/Seq Scan$/.test(node.type) && removed * loops >= 10_000 && removed > (node.actualRows ?? 0) * 10) {
      node.warnings.push(`Reads the whole table and drops ${Math.round(removed * loops).toLocaleString("en")} rows. An index on the filter may help`);
    }
    const sort = `${detail(node, "Sort Method")} ${detail(node, "Sort Space Type")}`;
    if (/external|Disk/.test(sort)) node.warnings.push("Sorts on disk. A higher work_mem may keep it in memory");
    const batches = Number(/Batches: (\d+)/.exec(node.details.map(([key, value]) => `${key}: ${value}`).join(" "))?.[1] ?? detail(node, "Hash Batches"));
    if (batches > 1) node.warnings.push(`Uses ${batches} batches on disk. A higher work_mem may help`);
    if (/lossy=[1-9]/.test(detail(node, "Heap Blocks")) || leadingNumber(detail(node, "Lossy Heap Blocks")) > 0) node.warnings.push("The bitmap did not fit in work_mem");
    const fetches = leadingNumber(detail(node, "Heap Fetches"));
    if (fetches >= 1_000 && fetches > ((node.actualRows ?? 0) * loops) / 10) node.warnings.push(`Reads the table ${fetches.toLocaleString("en")} times despite the index. VACUUM may help`);
    const planned = leadingNumber(detail(node, "Workers Planned"));
    if (planned && detail(node, "Workers Launched") && leadingNumber(detail(node, "Workers Launched")) < planned) node.warnings.push("Fewer parallel workers started than planned");
  }
};

export const parsePlan = (source: string): QueryPlan => {
  const text = source.trim();
  if (!text) throw new Error("Paste the output of EXPLAIN");
  // psql adds a header, a "+" at each line end and a row count around JSON.
  const json = /^\s*[[{][\s\S]*[\]}]/m.exec(text.replace(/\s*\+\s*$/gm, ""))?.[0];
  let plan: QueryPlan;
  if (json && /"Node Type"/.test(json)) {
    try {
      plan = parseJson(json);
    } catch (issue) {
      throw issue instanceof SyntaxError ? new Error("The JSON plan is incomplete or not valid") : issue;
    }
  } else plan = parseText(source);
  plan.analyzed = flatten(plan.root).some((node) => node.loops !== null);
  measure(plan.root);
  addWarnings(plan.root);
  return plan;
};
