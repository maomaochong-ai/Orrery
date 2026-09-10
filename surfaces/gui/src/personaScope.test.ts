// ADR 0002 — persona 显示层守卫（G7）。
//
// 背景：内置同事的 name / tagline / description 来自后端 manifest 的英文 front-matter，
// 那是内容而不是 UI copy，无法在原处翻译；显示层必须经 `personaNames.<id>` 目录解析
// （personaScope.ts）。历史上「目录里已经有译文、但渲染点忘了调用 helper」造成过中英
// 混杂（侧边栏按同事筛选、会话初始化菜单）。此测试把两个方向都钉住：
//   1. 目录覆盖：每个内置同事在 en + zh 都有名字、简介与详细介绍，且 zh 不是英文拷贝；
//   2. 渲染接线：helper 在 zh 下确实取到中文（而不是原样回退到英文），
//      第三方 / 用户自撰同事则原样透传（app-store 式豁免）。
import { afterEach, describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import i18n from "i18next";
import en from "./locales/en.json";
import zh from "./locales/zh.json";
import {
  fullPersonaName,
  personaDescription,
  personaDisplayName,
  personaTagline,
  shortPersonaName,
} from "./personaScope";

const CWD = (globalThis as { process?: { cwd(): string } }).process?.cwd() ?? "";

// vitest 从包根（surfaces/gui）运行，但别依赖这一点：向上找到仓库里
// coworker/personas/builtin 所在的那一层。
function findBuiltinDir(): string | null {
  let dir = CWD;
  for (let i = 0; i < 5; i += 1) {
    const candidate = join(dir, "coworker", "personas", "builtin");
    if (existsSync(candidate)) return candidate;
    const parent = join(dir, "..");
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

const BUILTIN_DIR = findBuiltinDir();

// manifest.md 的 YAML front-matter：只取顶层 `key: value`，足够本守卫使用。
function frontMatter(text: string): string {
  const parts = text.split(/^---$/m);
  return parts.length > 2 ? parts[1] : text;
}

function field(block: string, key: string): string | undefined {
  const m = block.match(new RegExp(`^${key}:\\s*(.+)$`, "m"));
  return m?.[1]?.trim().replace(/^["']|["']$/g, "");
}

function builtinIds(): string[] {
  if (!BUILTIN_DIR) return [];
  const ids: string[] = [];
  for (const entry of readdirSync(BUILTIN_DIR)) {
    const full = join(BUILTIN_DIR, entry);
    const manifest = statSync(full).isDirectory()
      ? join(full, "manifest.md")
      : entry.endsWith(".md")
        ? full
        : null;
    if (!manifest || !existsSync(manifest)) continue;
    const block = frontMatter(readFileSync(manifest, "utf8"));
    ids.push(field(block, "id") ?? entry.replace(/\.md$/, ""));
  }
  return ids.sort();
}

type NameParts = { short?: string; full?: string; tagline?: string; description?: string };
const EN_NAMES = (en as { personaNames?: Record<string, NameParts> }).personaNames ?? {};
const ZH_NAMES = (zh as { personaNames?: Record<string, NameParts> }).personaNames ?? {};

const hasCjk = (s: string) => /[\u4e00-\u9fff]/.test(s);
const nonEmpty = (s?: string) => typeof s === "string" && s.trim().length > 0;

// 测试体把默认 i18next 实例切到 zh（test-setup.ts 只装了 en 资源），跑完切回。
function useChinese(): void {
  if (!i18n.hasResourceBundle("zh", "translation")) {
    i18n.addResourceBundle("zh", "translation", zh as object, true, true);
  }
  i18n.changeLanguage("zh");
}

afterEach(() => {
  i18n.changeLanguage("en");
});

describe("persona display catalog (ADR 0002 G7)", () => {
  it("finds the builtin persona manifests", () => {
    expect(BUILTIN_DIR, "coworker/personas/builtin not found above vitest cwd").toBeTruthy();
    expect(builtinIds().length).toBeGreaterThan(0);
  });

  it("localizes every builtin persona's name, tagline and blurb in both languages", () => {
    const gaps: string[] = [];
    for (const id of builtinIds()) {
      const e = EN_NAMES[id];
      const z = ZH_NAMES[id];
      if (!e || !z) {
        gaps.push(`${id}: missing catalog entry in ${!e ? "en" : "zh"}`);
        continue;
      }
      for (const k of ["short", "full", "tagline", "description"] as const) {
        if (!nonEmpty(e[k])) gaps.push(`${id}: en.${k} empty`);
        if (!nonEmpty(z[k])) gaps.push(`${id}: zh.${k} empty (renders English)`);
        else if (e[k] === z[k]) gaps.push(`${id}: zh.${k} is an English copy`);
      }
    }
    expect(gaps, gaps.join("; ")).toEqual([]);
  });

  it("keeps en/zh symmetric for every catalog entry", () => {
    const gaps: string[] = [];
    for (const [id, e] of Object.entries(EN_NAMES)) {
      const z = ZH_NAMES[id];
      if (!z) {
        gaps.push(`${id}: no zh entry`);
        continue;
      }
      for (const k of ["short", "full", "tagline", "description"] as const) {
        if (nonEmpty(e[k]) && !nonEmpty(z[k])) gaps.push(`${id}: zh.${k} missing`);
        if (nonEmpty(z[k]) && !nonEmpty(e[k])) gaps.push(`${id}: en.${k} missing`);
        if (nonEmpty(e[k]) && e[k] === z[k]) gaps.push(`${id}: zh.${k} is an English copy`);
      }
    }
    // 中文是主语言：zh 里出现、en 里没有的孤儿条目同样是缺口（en 是租户回退语言）。
    for (const id of Object.keys(ZH_NAMES)) {
      if (!EN_NAMES[id]) gaps.push(`${id}: zh-only entry, en cannot fall back`);
    }
    expect(gaps, gaps.join("; ")).toEqual([]);
  });

  it("renders the Chinese catalog value when the UI language is zh", () => {
    useChinese();
    expect(shortPersonaName(undefined, "cowork")).toBe(ZH_NAMES.cowork.short);
    expect(fullPersonaName("Code Coworker", "code")).toBe(ZH_NAMES.code.full);
    expect(personaTagline({ id: "cowork", tagline: "Produce a deliverable" })).toBe(
      ZH_NAMES.cowork.tagline,
    );
    expect(personaDescription({ id: "ops", description: "A careful engineer." })).toBe(
      ZH_NAMES.ops.description,
    );
    // 目录值必须真的是中文，否则「有条目但仍是英文」会静默通过。
    expect(hasCjk(shortPersonaName(undefined, "cowork"))).toBe(true);
    expect(hasCjk(personaTagline({ id: "cloud-posture" }))).toBe(true);
    expect(shortPersonaName(undefined, "cowork")).not.toBe(EN_NAMES.cowork.short);
  });

  it("passes authored / third-party personas through verbatim", () => {
    const authored = {
      id: "acme-reviewer",
      name: "Acme Reviewer",
      tagline: "Checks contracts",
      description: "An authored blurb that must not be rewritten.",
    };
    expect(personaDisplayName(authored.name, authored.id)).toBe("Acme Reviewer");
    expect(shortPersonaName(authored.name, authored.id)).toBe("Acme Reviewer");
    expect(fullPersonaName(authored.name, authored.id)).toBe("Acme Reviewer Coworker");
    expect(personaTagline(authored)).toBe("Checks contracts");
    expect(personaDescription(authored)).toBe("An authored blurb that must not be rewritten.");
    // 完全没名字时不应渲染出 "undefined"。
    expect(personaDisplayName(undefined, undefined)).toBe("");
    expect(personaTagline(undefined)).toBe("");
    expect(personaDescription(undefined)).toBe("");
  });
});
