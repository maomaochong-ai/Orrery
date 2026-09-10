// ADR 0002 — 国际化零盲区守卫（G2 引用完整性 / G3 zh 值合规 / G4 直写文案门禁）。
// 运行：npm test（vitest）。G4 种子刷新：REFRESH_I18N_SEED=1 vitest run src/locales/i18n-hygiene.test.ts
import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { hasCjk, residualLatinTokens } from "./hygiene-allowlist";
import {
  ENGINE_PROMPT_KEYS,
  ENGINE_PROMPT_TEMPLATE_KEYS,
  ENGINE_PROMPT_TEMPLATE_LITERALS,
  INBOX_KIND_KEYS,
} from "./engine-prompts";
import {
  LEGACY_COMPACTED_REASON,
  LEGACY_SWITCH_MODE,
} from "./legacy-notices";

const CWD = (globalThis as { process?: { cwd(): string } }).process?.cwd() ?? "";
const SRC = join(CWD, "src");
const EN_PATH = join(SRC, "locales", "en.json");
const ZH_PATH = join(SRC, "locales", "zh.json");
const SEED_PATH = join(SRC, "locales", "reviewed-hardcoded.json");

/**
 * G4 棘轮上限（ADR 0002 决定 8 修订）：基线是「既有债务清单」，不是「已清零」证明。
 * 事后重刷基线会把当前未修的直写文案冻结为「已评审」，所以这里把豁免规模钉成硬上限：
 * 每次重刷后必须同步下调此数字，强迫后来者用一次有意识的编辑确认债务规模。
 * 上限只允许减小（修掉一条就减一条）；需要调大时必须回到 ADR 0002 说明理由。
 */
const MAX_REVIEWED_HARDCODED = 0;

const PLURAL_RE = /_(zero|one|two|few|many|other)$/;
const stripPlural = (k: string) => k.replace(PLURAL_RE, "");
const flatLeaves = (root: Record<string, unknown>): Array<[string, unknown]> => {
  const out: Array<[string, unknown]> = [];
  const walk = (node: Record<string, unknown>, prefix: string) => {
    for (const [k, v] of Object.entries(node)) {
      const p = prefix ? `${prefix}.${k}` : k;
      if (v !== null && typeof v === "object") walk(v as Record<string, unknown>, p);
      else out.push([p, v]);
    }
  };
  walk(root, "");
  return out;
};

interface Candidate {
  file: string;
  line: number;
  snippet: string;
}

/**
 * 样式字面量词表：由这些工具类拼成的字符串是排版，不是 UI copy。
 * G4 初版把 `"text-[12px] … shrink-0"` 这类类名当成了文案，24 条基线全是这种假阳性，
 * 棘轮上限被噪声吃满（见 ADR 0002 决定 8 修订）。
 */
const UTILITY_PREFIXES: ReadonlySet<string> = new Set([
  "text", "bg", "border", "rounded", "p", "px", "py", "pt", "pb", "pl", "pr", "m", "mx", "my",
  "mt", "mb", "ml", "mr", "gap", "w", "h", "min", "max", "font", "shadow", "ring", "outline",
  "opacity", "cursor", "overflow", "whitespace", "break", "transition", "duration", "ease", "delay",
  "transform", "scale", "rotate", "translate", "z", "inset", "top", "right", "bottom", "left", "space",
  "divide", "leading", "tracking", "fill", "stroke", "shrink", "grow", "basis", "order", "col", "row",
  "items", "justify", "content", "self", "place", "aspect", "object", "list", "decoration", "indent",
  "align", "float", "clear", "select", "resize", "appearance", "columns", "filter", "backdrop", "mix",
  "isolation", "sr", "not", "group", "peer", "pointer", "touch", "scroll", "snap", "grid", "flex",
]);
const BARE_UTILITIES: ReadonlySet<string> = new Set([
  "flex", "grid", "block", "hidden", "inline", "table", "contents", "truncate", "relative", "absolute",
  "fixed", "sticky", "static", "italic", "underline", "uppercase", "lowercase", "capitalize",
  "antialiased", "visible", "invisible", "border", "center", "wrap", "nowrap", "middle", "grow", "shrink",
]);

const utilityish = (tok: string): boolean => {
  const bare = tok
    .replace(/^[a-z0-9-]+:/i, "") // 变体前缀：hover: md: group-hover:
    .replace(/^!/, "")
    .replace(/\/(?:\d+|\[[^\]]*\])$/, ""); // 透明度：border-warnInk/15
  if (BARE_UTILITIES.has(bare)) return true;
  return UTILITY_PREFIXES.has(bare.replace(/^--/, "").split("-")[0]);
};

/** 字符串字面量是否是一串工具类（排版，而非文案）。 */
function isStyleLiteral(lit: string): boolean {
  const toks = lit.trim().split(/\s+/).filter(Boolean);
  if (toks.length < 2) return false;
  const n = toks.filter(utilityish).length;
  return n >= 2 && n * 2 >= toks.length;
}

/** 行内不属于「用户可见文案」的区间：样式字面量与类型断言。 */
function nonCopySpans(line: string): Array<[number, number]> {
  const spans: Array<[number, number]> = [];
  const STR = /(["'`])((?:\\.|(?!\1)[^\\])*)\1/g;
  for (const m of line.matchAll(STR)) {
    if (isStyleLiteral(m[2])) spans.push([m.index ?? 0, (m.index ?? 0) + m[0].length]);
  }
  const CASTS = [
    // as any / as number / …（这些关键字不会出现在英文文案的 as 后面）
    /[A-Za-z_$][\w$.]*(?:\[[^\]]*\])*\s+as\s+(?:const|any|unknown|number|string|boolean|object|never|void|symbol|bigint)\b/g,
    /\bas\s+readonly\b[^,;)\]}]*/g,
  ];
  for (const re of CASTS) {
    for (const m of line.matchAll(re)) spans.push([m.index ?? 0, (m.index ?? 0) + m[0].length]);
  }
  // `expr as Type`：只有后面紧跟代码标点/行尾才算断言，
  // 否则会把 "Save as PDF from the menu" 一类真实文案吞掉。
  const PASCAL = /[A-Za-z_$][\w$.]*(?:\[[^\]]*\])*\s+as\s+[A-Z][\w$]*(?:<[^>]*>)?(?:\[\])?/g;
  for (const m of line.matchAll(PASCAL)) {
    const after = line[(m.index ?? 0) + m[0].length] ?? "";
    if (after === "" || /[),\]};,&|?:]/.test(after)) {
      spans.push([m.index ?? 0, (m.index ?? 0) + m[0].length]);
    }
  }
  return spans;
}

/** 扫描一段源码，返回疑似直写英文 UI copy 的候选。 */
function scanSource(file: string, code: string): Candidate[] {
  const out: Candidate[] = [];
  cleanedLines(code).forEach((l, i) => {
    const spans = nonCopySpans(l);
    PROSE_RE.lastIndex = 0;
    for (const m of l.matchAll(PROSE_RE)) {
      const start = m.index ?? 0;
      // 词中片段（如 `(globalThis as any)` 里被切出的 `This as any`）不是文案起点。
      if (start > 0 && /[\w$]/.test(l[start - 1])) continue;
      if (spans.some(([a, b]) => start >= a && start < b)) continue;
      out.push({ file, line: i + 1, snippet: m[0].replace(/\s+/g, " ").slice(0, 120) });
    }
  });
  return out;
}

/** 逐行去除注释与豁免属性，返回可做文案扫描的"干净行"。 */
function cleanedLines(code: string): string[] {
  const lines = code.split("\n");
  let inBlock = false;
  const out: string[] = [];
  for (const raw of lines) {
    let l = raw;
    if (inBlock) {
      const end = l.indexOf("*/");
      if (end >= 0) {
        inBlock = false;
        l = l.slice(end + 2);
      } else {
        out.push("");
        continue;
      }
    }
    const bs = l.indexOf("/*");
    if (bs >= 0) {
      const end = l.indexOf("*/", bs + 2);
      if (end >= 0) l = l.slice(0, bs) + l.slice(end + 2);
      else {
        inBlock = true;
        l = l.slice(0, bs);
      }
    }
    const dc = l.indexOf("//");
    if (dc >= 0) l = l.slice(0, dc);
    // 豁免属性（其值通常是类名/样式/标识，不是 UI copy）
    l = l.replace(/(?:className|style|data-\w+)\s*=\s*(?:"[^"]*"|'[^']*'|\{`[^`]*`\}|\{[^}]*\})/g, " ");
    l = l.replace(/aria-hidden\s*=\s*["'][^"']*["']/g, " ");
    if (/console\.\w+\(|throw new |new Error\(/.test(l)) l = "";
    // 导入行不含 UI copy（且 `X as Y` 重命名会被误读为类型断言）。
    if (/^\s*import\b/.test(l)) l = "";
    out.push(l);
  }
  return out;
}

/** 路径/URL/用户输入占位示例：双语应保持相同，非漏译（G3 豁免）。 */
const isPathOrUrl = (v: string) =>
  /^\/(?:[^\s/]+\/)*[^\s/]+$/.test(v) || /^https?:\/\//.test(v) || /^\.\.?\//.test(v) || v.startsWith("~/");

const PROSE_RE = /[A-Z][A-Za-z\-''’]*(?:[ \t]+[A-Za-z][A-Za-z\-''’]*){2,}/g;

/**
 * 内容槽键（ADR 0002 决定 6）：译文刻意保留英文示例正文（如仿真的 Slack 队友消息），
 * 属内容而非 UI copy，豁免 G3 规则 B。新增键需人工确认确属内容槽。
 */
const CONTENT_SLOT_KEYS: ReadonlySet<string> = new Set(["slack.hiw_top_countries"]);

function collectSources(): string[] {
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      const st = statSync(full);
      if (st.isDirectory()) {
        if (name === "locales" || name === "node_modules" || name === "__tests__") continue;
        walk(full);
      } else if (
        /\.tsx?$/.test(name) &&
        !/\.(test|spec)\.tsx?$/.test(name) &&
        !name.endsWith(".d.ts")
      ) {
        files.push(full);
      }
    }
  };
  walk(SRC);
  return files;
}

function hardcodedCandidates(): Candidate[] {
  const out: Candidate[] = [];
  for (const file of collectSources()) {
    out.push(...scanSource(relative(SRC, file), readFileSync(file, "utf8")));
  }
  return out.sort((a, b) => (a.file === b.file ? a.line - b.line : a.file.localeCompare(b.file)));
}

const candKey = (c: { file: string; snippet: string }) => `${c.file}\u0000${c.snippet}`;
const refreshEnv = () =>
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env
    ?.REFRESH_I18N_SEED;

/**
 * 键字面量普查（ADR 0002 决定 18）：只要一个字面量「长得像键」，且首段命中目录里已有的命名空间，
 * 就必须真的在目录里存在 —— 不关心它是 t() 的入参、数据属性的取值（textKey/labelKey/…），
 * 还是三元表达式里的某个分支。
 *
 * 为什么需要它：G2 原有的四条正则只认「调用形态」，于是漏掉两类真实引用 ——
 * ① 键由数据携带：`textKey: "app.notice.error_detail"`；
 * ② 键落在表达式里：`… : "app.notice.error_detail"`（曾真实造成「有引用、无词条」，
 *    test 断言它存在、界面却在回退 key）。
 *
 * 为什么不会误报：命名空间取自目录本身（不是手写清单，新增命名空间自动纳入），
 * 因此域名（console.aws.amazon.com）、Tailwind 类串（mb-2.5）、localStorage 键（ocw.flag.*）、
 * 文件名（common.js）的首段都不在其中。
 */
const FILE_EXT_RE = /\.(?:js|jsx|ts|tsx|json|md|css|html|svg|png|txt|py|sh|toml|ya?ml|lock)$/;
function keyLiteralRefs(code: string, namespaces: ReadonlySet<string>): string[] {
  const KEY_LITERAL_RE = /["'`]([a-z][a-z0-9_]*(?:\.[a-z0-9_]+)+)["'`]/g;
  const out: string[] = [];
  for (const m of code.matchAll(KEY_LITERAL_RE)) {
    const key = m[1];
    if (FILE_EXT_RE.test(key)) continue; // 文件名，不是键
    if (namespaces.has(key.split(".")[0])) out.push(key);
  }
  return out;
}

describe("i18n hygiene (ADR 0002)", () => {
  const enLeaves = flatLeaves(JSON.parse(readFileSync(EN_PATH, "utf8")) as Record<string, unknown>);
  const zhLeaves = flatLeaves(JSON.parse(readFileSync(ZH_PATH, "utf8")) as Record<string, unknown>);
  const enLeafSet = new Set(enLeaves.map(([k]) => k));
  const zhLeafSet = new Set(zhLeaves.map(([k]) => k));
  const enBase = new Set(enLeaves.map(([k]) => stripPlural(k)));
  const zhBase = new Set(zhLeaves.map(([k]) => stripPlural(k)));
  const zhByPath = new Map(zhLeaves as Array<[string, string]>);
  // 目录里实际用到的首段（app / settings / board …）—— 键字面量普查的锚点，取自目录而非手写。
  const catalogNamespaces = new Set(
    [...enLeafSet, ...zhLeafSet].map((k) => k.split(".")[0]),
  );

  it("G2: every static t()/Trans/getFixedT key referenced in code exists in BOTH catalogs", () => {
    const refKey = (key: string) => {
      const base = stripPlural(key);
      const inBothLeaves = enLeafSet.has(key) && zhLeafSet.has(key);
      const inBothBases = enBase.has(base) && zhBase.has(base);
      return inBothLeaves || inBothBases;
    };
    const T_CALL = /\bt\(\s*["']([A-Za-z0-9_.]+)["']/g;
    const TR_CALL = /\btr\(\s*["']([A-Za-z0-9_.]+)["']/g;
    const FIXED_CALL = /\bgetFixedT\([^)]*\)\s*\(\s*["']([A-Za-z0-9_.]+)["']/g;
    const I18NKEY = /\bi18nKey\s*=\s*["']([A-Za-z0-9_.]+)["']/g;
    const missing: string[] = [];
    const missingLiterals: string[] = [];
    for (const file of collectSources()) {
      const clean = cleanedLines(readFileSync(file, "utf8"));
      const text = clean.join("\n");
      const hits: string[] = [];
      for (const re of [T_CALL, TR_CALL, FIXED_CALL, I18NKEY]) {
        re.lastIndex = 0;
        for (const m of text.matchAll(re)) hits.push(m[1]);
      }
      for (const key of new Set(hits)) {
        if (!refKey(key)) missing.push(`${relative(SRC, file)}: ${key}`);
      }
      // 决定 18：不猜「谁在引用键」，凡是命名空间锚定的字面量都必须有词条。
      for (const key of new Set(keyLiteralRefs(text, catalogNamespaces))) {
        if (!refKey(key)) missingLiterals.push(`${relative(SRC, file)}: ${key}`);
      }
    }
    expect(missing, `引用不存在的键（原始 key / 回退 en 的直接原因）：\n${missing.join("\n")}`).toEqual([]);
    expect(
      missingLiterals,
      `数据属性/表达式里的键字面量不存在于目录（ADR 0002 决定 18）：\n${missingLiterals.join("\n")}`,
    ).toEqual([]);
  });

  it("G2·检测器：数据属性与三元分支里的键同样被普查（命名空间锚定）", () => {
    // 只有「调用形态」的正则看不见这两类引用 —— 用合成源码把新旧两种形态都钉住。
    const refs = keyLiteralRefs(
      [
        'textKey: "app.notice.error_detail",',
        '        : "app.notice.error_detail",',
        '"app.notice.error_detaill"', // 拼错一个字母也必须被抓到
      ].join("\n"),
      catalogNamespaces,
    );
    expect(new Set(refs)).toEqual(
      new Set(["app.notice.error_detail", "app.notice.error_detaill"]),
    );
    // 反向：与命名空间同名的非键字面量不该被卷进来（否则就是 G4 那条被噪声吃满的老路）。
    const noise = keyLiteralRefs(
      [
        'const url = "console.aws.amazon.com";',
        'const cls = "mb-2.5 mt-1";',
        'const flag = "ocw.flag.personas";',
        'const file = "common.js";',
      ].join("\n"),
      catalogNamespaces,
    );
    expect(noise).toEqual([]);
  });

  it("G4·检测器：只报文案，不报类名与类型断言", () => {
    // 光看「基线为空」不能证明网还在 —— 这里用合成源码把两边的行为都钉住。
    const prose = scanSource("x.tsx", [
      'const a = "Save as PDF from the menu";',
      'const b = "Read the file and continue";',
      '  className={`flex ${x}`}',
      'const c = t("k", "Updated the plan for you");',
    ].join("\n"));
    expect(prose.map((c) => c.snippet)).toEqual([
      "Save as PDF from the menu",
      "Read the file and continue",
      "Updated the plan for you",
    ]);

    const code = scanSource("y.ts", [
      'const PILL = "text-[12.5px] font-medium px-3 rounded-full bg-accent shrink-0";',
      "const h = (globalThis as any).__HTTP__;",
      "ref={addRef as any}",
      "total: formatTokens(contextWindow as number),",
      "type ProviderField as ProviderFieldT,",
      "const ok = !!v && (SUPPORTED_LANGS as readonly string[]).includes(v);",
      'import { setLanguage as setI18nLanguage } from "../i18n";',
    ].join("\n"));
    expect(code.map((c) => c.snippet)).toEqual([]);
  });

  it("G4·locales 白名单：文案目录下的非目录源文件必须是已登记的表", () => {
    // collectSources() 跳过整个 `locales/`（那里是目录与守卫自身的表，不是界面代码）。豁免必须
    // 是封闭集合，否则任何人都能把文案藏进这个目录绕过 G4 —— 那正是 ADR 0002 要消灭的盲区。
    // 新增文件前先问一句：它是文案，还是关于文案的表？是文案就写进 en.json/zh.json 并用 t() 取。
    const REGISTERED: Record<string, string> = {
      "hygiene-allowlist.ts": "品牌词与排版词表（G3/G4 的判定依据）",
      "legacy-notices.ts": "历史 notice 的冻结英文句识别表（决定 19/修订 D）",
      "engine-prompts.ts": "引擎自拟英文提示的识别表（决定 20/修订 E）",
      "test-t.ts": "单元测试用的翻译器实例",
    };
    const found = readdirSync(join(SRC, "locales"))
      .filter((n) => n.endsWith(".ts") && !/\.(test|spec)\.ts$/.test(n) && !n.endsWith(".d.ts"))
      .sort();
    const unregistered = found.filter((n) => !(n in REGISTERED));
    expect(
      unregistered,
      `locales/ 下出现了 ${unregistered.length} 个未登记的源文件：\n` +
        unregistered.map((n) => `  ${n}`).join("\n") +
        "\n它们不在 G4 的扫描范围内。若其中是界面文案，请写进 en.json/zh.json 并用 t() 引用；" +
        "确属「关于文案的表」时，再登记到本测试并说明用途。",
    ).toEqual([]);
    expect(found).toEqual(Object.keys(REGISTERED).sort());
  });

  it("G8：引擎自拟提示的识别表必须与引擎原文、双语目录同时对得上", () => {
    // 这一类文案的特殊风险不是「写错了」，而是「之后悄悄地对不上了」：引擎是 Python、渲染在
    // TS，两边只能靠字符串约会。引擎改了措辞、或目录里漏了一条词条，界面上就会退回英文或直接
    // 显示键名，而没有任何测试会红。所以这里把三份东西钉在一起：
    //   识别表 ↔ 引擎源码原文（逐字节） ／ 识别表 ↔ en+zh 目录（都存在）
    const COWORKER = join(CWD, "..", "..", "coworker");
    const pyFiles: string[] = [];
    const walkPy = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const full = join(dir, name);
        if (statSync(full).isDirectory()) {
          if (name === "__pycache__" || name === "node_modules") continue;
          walkPy(full);
        } else if (name.endsWith(".py")) pyFiles.push(full);
      }
    };
    walkPy(COWORKER);
    // Python 把相邻的字符串字面量拼起来（`"a " "b"` → "a b"），所以引擎可以把一句话折成两行。
    // 识别表存的是**运行时**的整句，因此比较前先把源码里的这种拼接缝去掉；否则换行会被误报成漂移。
    const engine = pyFiles.map((f) => readFileSync(f, "utf8")).join("\n").replace(/"\s*"/g, "");

    const drifted = [...Object.keys(ENGINE_PROMPT_KEYS), ...ENGINE_PROMPT_TEMPLATE_LITERALS].filter(
      (原文) => !engine.includes(原文),
    );
    expect(
      drifted,
      `以下 ${drifted.length} 条识别表原文在 coworker/ 下已找不到（引擎改过措辞？）：\n` +
        drifted.map((s) => `  "${s}"`).join("\n") +
        "\n改引擎措辞时，请同步更新 src/locales/engine-prompts.ts 与 en/zh 目录；" +
        "否则该提示会在中文界面下退回英文。",
    ).toEqual([]);

    const flat = (p: string) => new Set(flatLeaves(JSON.parse(readFileSync(p, "utf8"))).map(([k]) => k));
    const enKeys = flat(EN_PATH);
    const zhKeys = flat(ZH_PATH);
    const referenced = [
      ...Object.values(ENGINE_PROMPT_KEYS),
      ...ENGINE_PROMPT_TEMPLATE_KEYS,
      ...Object.values(INBOX_KIND_KEYS),
    ];
    const orphan = referenced.filter((k) => !enKeys.has(k) || !zhKeys.has(k));
    expect(
      orphan,
      `识别表引用了 ${orphan.length} 个 en/zh 不全的词条：\n` + orphan.map((k) => `  ${k}`).join("\n"),
    ).toEqual([]);

    // 反向：kind 词表只能描述 InboxItem.kind 里真实存在的取值，否则那行永远命中不到。
    const api = readFileSync(join(SRC, "api.ts"), "utf8");
    const unknownKinds = Object.keys(INBOX_KIND_KEYS).filter((k) => !api.includes(`"${k}"`));
    expect(unknownKinds, `kind 词表里有 api.ts 中不存在的取值：${unknownKinds.join(", ")}`).toEqual([]);

    // 历史表（legacy-notices.ts）另一回事：它们是**旧版本写进磁盘的字节**，不能对着当前源码校对
    // （那几行已经不写了），也不能跟着文案一起改。它们的风险是「被人好心翻译/改措辞」——一旦改动，
    // 旧记录就再也认不出来，而且不会报错。所以这里把它们**冻住**：只允许增加，不允许修改或删除。
    const frozen: Record<string, string[]> = {
      compacted: [
        "Context compacted — earlier turns were summarized",
        "Context trimmed — oldest turns dropped (summary unavailable)",
      ],
      modes: [
        "Discuss is on.",
        "Plan is on.",
        "Ask for approval is on.",
        "Bypass approvals is on.",
        "Auto-approve is on.",
      ],
    };
    expect(
      Object.keys(LEGACY_COMPACTED_REASON),
      "历史压缩标记的字节变了（旧记录会认不出来）——只应新增，不应修改或删除",
    ).toEqual(frozen.compacted);
    expect(
      Object.keys(LEGACY_SWITCH_MODE),
      "历史权限模式标记的字节变了（旧记录会认不出来）——只应新增，不应修改或删除",
    ).toEqual(frozen.modes);

  });

  it("G3: zh values must not be untranslated copies of en, nor English prose", () => {
    const identicalHits: Array<[string, string]> = [];
    for (const [k, ev] of enLeaves) {
      if (typeof ev !== "string") continue;
      const zv = zhByPath.get(k);
      if (typeof zv !== "string" || zv !== ev) continue;
      const enWords = (ev.match(/[A-Za-z]+/g) ?? []).length;
      if (enWords < 3) continue;
      if (hasCjk(ev)) continue;
      if (isPathOrUrl(ev)) continue; // 输入占位示例（路径/URL）双语同值属预期
      const residual = residualLatinTokens(ev);
      if (residual.length === 0) continue; // 纯插值模板/品牌/单位 → 豁免
      identicalHits.push([k, ev]);
    }
    const proseHits: Array<[string, string]> = [];
    const identicalKeys = new Set(identicalHits.map(([k]) => k));
    for (const [k, zv] of zhLeaves) {
      if (typeof zv !== "string") continue;
      if (identicalKeys.has(k)) continue;
      if (isPathOrUrl(zv) || CONTENT_SLOT_KEYS.has(k)) continue;
      if (hasCjk(zv)) continue; // 中文句 + 品牌词 = 合规（品牌已被剥离）
      const residual = residualLatinTokens(zv);
      if (residual.length >= 4) proseHits.push([k, zv]);
    }
    const fmt = (hits: Array<[string, string]>) =>
      hits.map(([k, v]) => `  ${k} = "${v}"`).join("\n");
    expect(identicalHits, `zh 值与 en 雷同且非豁免（疑似漏译/拷贝）：\n${fmt(identicalHits)}`).toEqual([]);
    expect(proseHits, `zh 值读起来仍是整句英文（≥4 个实义拉丁词）：\n${fmt(proseHits)}`).toEqual([]);
  });

  it("G4: no NEW hardcoded user-facing English prose outside the reviewed snapshot", () => {
    const candidates = hardcodedCandidates();
    if (refreshEnv() === "1") {
      const entries = candidates.map((c) => ({ file: c.file, line: c.line, snippet: c.snippet }));
      writeFileSync(
        SEED_PATH,
        JSON.stringify({ version: 1, refreshedAt: new Date().toISOString(), entries }, null, 2) + "\n",
        "utf8",
      );
      console.log(`[i18n-hygiene] seeded ${entries.length} reviewed candidates into ${SEED_PATH}`);
      return;
    }
    const seed = existsSync(SEED_PATH)
      ? (JSON.parse(readFileSync(SEED_PATH, "utf8")) as { entries: Candidate[] })
      : { entries: [] as Candidate[] };
    const candKeys = new Set(candidates.map(candKey));
    const seedKeys = new Set(seed.entries.map(candKey));
    const fresh = candidates.filter((c) => !seedKeys.has(candKey(c)));
    expect(
      fresh,
      `发现 ${fresh.length} 处未评审的直写英文 UI copy（应键化，或确属品牌/数据后在 locales/reviewed-hardcoded.json 登记）：\n` +
        fresh
          .slice(0, 30)
          .map((c) => `  ${c.file}:${c.line}  "${c.snippet}"`)
          .join("\n"),
    ).toEqual([]);

    // 基线不得包含「已经不存在」的条目：那种条目会让棘轮永久性虚高，并掩盖已经修掉的旧债。
    const stales = seed.entries.filter((c) => !candKeys.has(candKey(c)));
    expect(
      stales,
      `基线里有 ${stales.length} 条已不存在的旧条码（请 REFRESH_I18N_SEED=1 重刷并下调 MAX_REVIEWED_HARDCODED）：\n` +
        stales.map((c) => `  ${c.file}:${c.line}  "${c.snippet}"`).join("\n"),
    ).toEqual([]);

    // 棘轮：豁免规模只能维持或缩小。新增直写文案必须被修掉，而不是靠重刷基线消化。
    expect(
      seed.entries.length,
      `已评审直写文案 ${seed.entries.length} 条，超出棘轮上限 ${MAX_REVIEWED_HARDCODED}。\n` +
        `请先修掉新增项；确属品牌/数据需登记时，才在 ADR 0002 说明理由后调高上限。`,
    ).toBeLessThanOrEqual(MAX_REVIEWED_HARDCODED);
  });

  it("G5: dates and numbers follow the app language, not the OS locale", () => {
    // 裸 toLocale* 会按操作系统区域格式化；应用语言为中文而系统为英文时，
    // 同一界面会出现中英混排的日期（ADR 0002 决定 7）。必须显式传 intlLocale()。
    const BARE = /\.toLocale(?:String|DateString|TimeString)\s*\(\s*(?!intlLocale\s*\()/g;
    const hits: string[] = [];
    for (const file of collectSources()) {
      cleanedLines(readFileSync(file, "utf8")).forEach((l, i) => {
        BARE.lastIndex = 0;
        if (BARE.test(l)) hits.push(`  ${relative(SRC, file)}:${i + 1}  ${l.trim().slice(0, 120)}`);
      });
    }
    expect(
      hits,
      `日期/数字未跟随应用语言（应传 intlLocale()，见 ADR 0002 决定 7）：\n${hits.join("\n")}`,
    ).toEqual([]);
  });

  it("G6: the copy scan covers plain .ts modules, not only .tsx components", () => {
    // humanize.ts 类盲区：纯逻辑 .ts 模块同样会渲染用户可见文案，必须与组件同等扫描。
    const files = collectSources().map((f) => relative(SRC, f));
    expect(files).toContain("humanize.ts");
    expect(files).toContain("components/Transcript.tsx");
    expect(files.some((f) => f.endsWith(".d.ts"))).toBe(false);
    expect(files.some((f) => /\.(test|spec)\.tsx?$/.test(f))).toBe(false);
  });
});
