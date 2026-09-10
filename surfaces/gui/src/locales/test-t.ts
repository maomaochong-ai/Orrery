// A translator for unit tests.
//
// The copy helpers in `humanize.ts` take the translator as their first argument instead of
// reading module-level state: a module-level `getFixedT` would freeze the language at import
// time and keep rendering it after a switch (ADR 0002). Tests therefore hand one in, and this
// is where it comes from — the same instance `src/test-setup.ts` initializes for rendering
// tests, so a component test and a helper test resolve the identical catalog.
import i18n from "i18next";
import type { TFunction } from "i18next";

/** The catalog translator for unit tests (English unless a test switches the instance). */
export function testT(): TFunction {
  return i18n.t.bind(i18n) as unknown as TFunction;
}
