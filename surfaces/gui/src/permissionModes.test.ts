// ADR 0002（修订 F，编号 7）—— 权限模式命名的守卫（G9）。
//
// 背景（owner 报 2026-09-11）：中文界面里模式胶囊显示 `bypass-approvals`。不是缺译文，而是
// 渲染层拿一张只认旧别名 `auto` 的小表去查——服务端改用规范值后查不中，就把标识符原样漏到
// 界面上。这类缺陷的特征是**「服务端认识、界面不认识」**，所以断言必须锚在服务端那份枚举上，
// 而不是再抄一份名单到测试里（抄一份就等于又造了一个会漂移的真相来源）。
//
// 本测试因此做四件事：
//   1. 读 `coworker/permissions.py` 的 Mode 枚举 → 每个值在这里都必须有名字，缺一个就失败；
//   2. 每个名字键在 en + zh 都存在、非空，且 zh 不是英文（否则「有名但仍是英文」静默通过）；
//   3. 旧拼写 `auto` 仍能解析（旧会话/旧配置里存的是它）；
//   4. `modeLabel()` 永不回退成标识符 —— 这正是用户看到的那串东西。
import { afterEach, describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import i18n from "i18next";
import en from "./locales/en.json";
import zh from "./locales/zh.json";
import { MODE_DESCRIPTION_KEY, MODE_LABEL_KEY, modeLabel, normalizeMode } from "./permissionModes";

const CWD = (globalThis as { process?: { cwd(): string } }).process?.cwd() ?? "";

function findUp(rel: string): string | null {
  let dir = CWD;
  for (let i = 0; i < 5; i += 1) {
    const candidate = join(dir, rel);
    if (existsSync(candidate)) return candidate;
    const parent = join(dir, "..");
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

/** 服务端 Mode 枚举的取值。`_missing_` 里额外接受的旧拼写也算——它是线上真实存在的取值。 */
function serverModeValues(): string[] {
  const path = findUp(join("coworker", "permissions.py"));
  if (!path) return [];
  const src = readFileSync(path, "utf8");
  const block = src.match(/class Mode\(str, Enum\):([\s\S]*?)\n    @classmethod/);
  const body = block?.[1] ?? "";
  const values = [...body.matchAll(/=\s*\(?\s*"([^"]+)"/g)].map((m) => m[1]);
  const legacy = [...body.matchAll(/value == "([^"]+)"/g)].map((m) => m[1]);
  return [...new Set([...values, ...legacy])].sort();
}

type Bundle = Record<string, unknown>;
const EN = en as unknown as Bundle;
const ZH = zh as unknown as Bundle;

/** 按键路径取值（`composer.mode.discuss`）。 */
function at(bundle: Bundle, key: string): string | undefined {
  let node: unknown = bundle;
  for (const part of key.split(".")) {
    if (!node || typeof node !== "object") return undefined;
    node = (node as Bundle)[part];
  }
  return typeof node === "string" ? node : undefined;
}

const hasCjk = (s: string) => /[\u4e00-\u9fff]/.test(s);

function useChinese(): void {
  if (!i18n.hasResourceBundle("zh", "translation")) {
    i18n.addResourceBundle("zh", "translation", zh as object, true, true);
  }
  i18n.changeLanguage("zh");
}

function useEnglish(): void {
  i18n.changeLanguage("en");
}

afterEach(useEnglish);

describe("permission mode names (ADR 0002 G9)", () => {
  it("reads the server's Mode enum", () => {
    const parsed = serverModeValues();
    // 关键取值必须被解析出来：正则一旦失效，后续「无未命名 mode」会退化成空断言。
    expect(parsed).toEqual(
      expect.arrayContaining(["discuss", "plan", "interactive", "bypass-approvals", "auto-approve", "custom"]),
    );
  });

  it("names every mode the server can report — no id may reach the UI", () => {
    const missing = serverModeValues().filter((v) => !MODE_LABEL_KEY[v]);
    expect(missing, `unnamed modes: ${missing.join(", ")}`).toEqual([]);
  });

  it("keeps a label and a description for every named mode in en + zh", () => {
    const gaps: string[] = [];
    for (const mode of Object.keys(MODE_LABEL_KEY)) {
      for (const [lang, bundle] of [
        ["en", EN],
        ["zh", ZH],
      ] as const) {
        const label = at(bundle, MODE_LABEL_KEY[mode]);
        if (!label?.trim()) gaps.push(`${mode}: ${lang} label missing (${MODE_LABEL_KEY[mode]})`);
        const desc = at(bundle, MODE_DESCRIPTION_KEY[mode]);
        if (!desc?.trim()) gaps.push(`${mode}: ${lang} description missing`);
        if (lang === "zh" && label && !hasCjk(label)) gaps.push(`${mode}: zh label is not Chinese`);
      }
    }
    expect(gaps, gaps.join("; ")).toEqual([]);
  });

  it("resolves a label for every server mode instead of leaking the identifier", () => {
    for (const lang of ["en", "zh"] as const) {
      if (lang === "zh") useChinese();
      else useEnglish();
      for (const mode of serverModeValues()) {
        const label = modeLabel(mode);
        expect(label, `${mode} leaked its identifier (${lang})`).not.toBe(mode);
        expect(label.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it("names a mode the same way the picker offers it", () => {
    useChinese();
    // 旧会话/旧配置里存的是 `auto`；换个拼写不能换个名字。
    expect(modeLabel("auto")).toBe(modeLabel("bypass-approvals"));
    expect(modeLabel("auto")).toBe("绕过审批");
    useEnglish();
    expect(modeLabel("auto")).toBe("Bypass approvals");
    expect(modeLabel("bypass-approvals")).toBe("Bypass approvals");
    // 隐藏的模式也有名字（入口不给 ≠ 名字可以缺）。
    expect(modeLabel("plan")).toBe("Plan first");
    expect(modeLabel("custom")).toBe("Custom");
    useChinese();
    expect(modeLabel("plan")).toBe("先出计划");
    expect(modeLabel("custom")).toBe("自定义");
  });

  it("normalizes the legacy spelling and passes unknown values through", () => {
    expect(normalizeMode("auto")).toBe("bypass-approvals");
    expect(normalizeMode("discuss")).toBe("discuss");
    expect(normalizeMode(undefined)).toBe("");
    expect(normalizeMode(null)).toBe("");
    // 未知值不是「模式」，没有名字可取——回退原值，但绝不崩。
    expect(modeLabel("from-the-future")).toBe("from-the-future");
  });
});
