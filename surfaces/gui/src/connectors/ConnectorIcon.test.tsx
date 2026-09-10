import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { ConnectorBadge, ConnectorIcon, isDarkMark, isLightMark } from "./ConnectorIcon";

afterEach(cleanup);

describe("ConnectorIcon", () => {
  it("renders the official colour glyph and applies the brand color for a known logo id", () => {
    const { container } = render(
      <ConnectorIcon connector={{ logo: "slack", brand_color: "#611f69" }} />,
    );
    const el = container.querySelector("[data-logo]") as HTMLElement;
    expect(el).not.toBeNull();
    expect(el.getAttribute("data-logo")).toBe("slack");
    // Colour-faithful official mark: the `logos` tier, not the tintable mask tiers.
    expect(el.querySelector(".connector-glyph")?.className).toContain("icon-[logos--slack-icon]");
    // Brand color comes from the prop, set inline as the --brand custom property.
    expect(el.style.getPropertyValue("--brand")).toBe("#611f69");
  });

  it("falls back to the plug glyph for an unknown id while keeping the provided color", () => {
    const { container } = render(
      <ConnectorIcon connector={{ logo: "does-not-exist", brand_color: "#123456" }} />,
    );
    const el = container.querySelector("[data-logo]") as HTMLElement;
    expect(el.getAttribute("data-logo")).toBe("fallback");
    expect(el.querySelector(".connector-glyph")?.className).toContain("solar--plug-circle");
    expect(el.style.getPropertyValue("--brand")).toBe("#123456");
  });

  it("uses the neutral fallback color when none is provided", () => {
    const { container } = render(<ConnectorIcon connector={{ logo: "" }} />);
    const el = container.querySelector("[data-logo]") as HTMLElement;
    expect(el.getAttribute("data-logo")).toBe("fallback");
    expect(el.style.getPropertyValue("--brand")).toBe("#6b7280");
  });

  it("flags near-black marks so dark-mode CSS can compensate", () => {
    // GitHub / Notion near-black → flagged; HubSpot orange → not.
    expect(isDarkMark("#1f2328")).toBe(true);
    expect(isDarkMark("#ff7a59")).toBe(false);
    expect(isDarkMark("not-a-color")).toBe(false);
    const dark = render(
      <ConnectorIcon connector={{ logo: "github", brand_color: "#1f2328" }} />,
    );
    expect(
      (dark.container.querySelector(".connector-icon") as HTMLElement).getAttribute("data-dark-mark"),
    ).toBe("true");
    const bright = render(
      <ConnectorIcon connector={{ logo: "hubspot", brand_color: "#ff7a59" }} />,
    );
    expect(
      (bright.container.querySelector(".connector-icon") as HTMLElement).hasAttribute("data-dark-mark"),
    ).toBe(false);
  });

  it("classifies marks against the 3:1 line on each ground, not against a guessed cutoff", () => {
    // Regression: the first implementation weighted raw sRGB channels, which reads Box #0061d5
    // as 0.33 (band) instead of 0.13 (too dark for the panel — 2.92:1). Real luminance puts it
    // with Datadog on the compensating side, where the ~3:1 boundary falls.
    expect(isDarkMark("#0061d5")).toBe(true);
    expect(isDarkMark("#632ca6")).toBe(true);
    // Just above the line: Amplitude #1e61f0 (0.1512) clears 3:1 on the panel unaided.
    expect(isDarkMark("#1e61f0")).toBe(false);
    expect(isDarkMark("#5e6ad2")).toBe(false);
  });

  it("flags bright marks so light-mode CSS can compensate", () => {
    // The light panel is white, so the marks that need help are the luminous ones — and the
    // badge plate (12% brand over white) is just as bright, hence the same set.
    expect(isLightMark("#fbbf24")).toBe(true);
    expect(isLightMark("#00c4cc")).toBe(true);
    expect(isLightMark("#ff7a59")).toBe(true);
    expect(isLightMark("#0ea5e9")).toBe(true);
    // Below the line: Asana #f06a6a (0.2987) reads at 3.02:1, and the neutral fallback is mid-grey.
    expect(isLightMark("#f06a6a")).toBe(false);
    expect(isLightMark("#6b7280")).toBe(false);
    expect(isLightMark("#1f2328")).toBe(false);
    expect(isLightMark("not-a-color")).toBe(false);
  });

  it("carries the bright mark flag on the element the CSS selects", () => {
    const { container } = render(
      <ConnectorIcon connector={{ logo: "apollo", brand_color: "#fbbf24" }} />,
    );
    const el = container.querySelector(".connector-icon") as HTMLElement;
    expect(el.getAttribute("data-light-mark")).toBe("true");
    expect(el.hasAttribute("data-dark-mark")).toBe(false);
  });
});

describe("ConnectorBadge", () => {
  it("renders a brand-tinted badge with the monochrome mark for a known id", () => {
    const { container } = render(
      <ConnectorBadge connector={{ logo: "github", brand_color: "#1f2328" }} />,
    );
    const badge = container.querySelector(".connector-badge") as HTMLElement;
    expect(badge).not.toBeNull();
    expect(badge.getAttribute("data-logo")).toBe("github");
    expect(badge.style.getPropertyValue("--brand")).toBe("#1f2328");
    // GitHub's official mark is near-black ink, so it takes the mask tier to stay legible.
    expect(badge.querySelector(".connector-glyph")?.className).toContain("simple-icons--github");
  });

  it("keeps the flag on the nested icon, which is what the dark-mode plate rule selects", () => {
    // styles.css reaches the plate through `.connector-badge:has(> .connector-icon[data-dark-mark])`,
    // so the flag has to survive on the child, not just on the badge.
    const { container } = render(
      <ConnectorBadge connector={{ logo: "notion", brand_color: "#1f2328" }} />,
    );
    const nested = container.querySelector(".connector-badge > .connector-icon") as HTMLElement;
    expect(nested.getAttribute("data-dark-mark")).toBe("true");
  });
});
