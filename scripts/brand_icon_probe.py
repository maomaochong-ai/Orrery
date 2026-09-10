#!/usr/bin/env python3
"""
Resolve every connector brand id to an Iconify glyph, and prove the choice is real.

This is the tool that answered "which collection, which icon name, is it square enough to sit in
a square slot?" for the brand-icon migration (ADR 0005 D4/D5). It reads the *installed*
`@iconify-json` collections rather than a hand-written table, so it cannot go stale in the way the
old registry did:

    python3 scripts/brand_icon_probe.py                 # table for every brand id in the app
    python3 scripts/brand_icon_probe.py --id slack      # just one, with every candidate listed
    python3 scripts/brand_icon_probe.py --check         # non-zero exit if a chosen glyph is missing

The distinction the script exists to make: an icon whose ink is much wider than it is tall is a
*wordmark lockup* (brand name printed next to the mark), not a mark. Those cannot fill a square
avatar without being shrunk to illegibility, so they are rejected — that is the SQUARE_HI gate.

Note the asymmetry, which is deliberate: only the wide side is gated. A tall mark (logos--figma,
~0.67:1) is a legitimate shape, and the wordmark risk only ever pulls the other way. The ceiling
is 1.70, fixed by measurement rather than taste — the widest real mark in the shipped table is
monday-icon at 1.64:1 and the nearest wordmark is box at 1.85:1, so 1.70 sits in that empty band.
The earlier 0.75-1.33 window was a plan-time guess that wrongly rejected monday-icon.

Ratio is read from the icon's declared `width`/`height`, falling back to the collection's own canvas
(256x256 for logos, 24x24 for simple-icons) — the ink box the collection states, not a guess.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
GUI = REPO / "surfaces/gui"
COLLECTIONS = GUI / "node_modules/@iconify-json"
BRAND_TABLE = GUI / "src/components/BrandMark.tsx"

# A square slot (avatar, list row, card corner) can host ink at or below this ratio. Above it the
# glyph is a wordmark lockup and is not a mark. No lower bound — see the asymmetry note above.
SQUARE_LO, SQUARE_HI = 0.0, 1.70


def load(collection: str) -> dict[str, dict]:
    """The glyph entries of an installed collection, keyed by icon name.

    The file's top level also holds `prefix`, `width`, `height` and `lastModified`; returning that
    instead of the `icons` sub-table makes every brand lookup miss silently, which reads exactly
    like "this collection has none of these brands".
    """
    path = COLLECTIONS / collection / "icons.json"
    if not path.exists():
        raise SystemExit(f"{collection} is not installed — run `npm i -D @iconify-json/{collection}`")
    return json.loads(path.read_text(encoding="utf8"))["icons"]


def defaults(collection: str) -> tuple[int, int]:
    """The collection's declared canvas, which an entry inherits when it overrides only one axis.

    Both sets differ here (logos is 256x256, simple-icons 24x24), so a hardcoded 24 silently
    mis-measures every logos entry — `figma` is 256x384, ratio 0.67, i.e. not square at all.
    """
    data = json.loads((COLLECTIONS / collection / "icons.json").read_text(encoding="utf8"))
    return int(data.get("width", 24)), int(data.get("height", 24))


def aliases(collection: str) -> dict[str, str]:
    path = COLLECTIONS / collection / "icons.json"
    data = json.loads(path.read_text(encoding="utf8"))
    return {k: v["parent"] for k, v in (data.get("aliases") or {}).items() if "parent" in v}


def ratio(icon: dict, default: tuple[int, int] = (24, 24)) -> float:
    w = icon.get("width", default[0])
    h = icon.get("height", default[1])
    return w / h if h else float("inf")


def is_monochrome(icon: dict) -> bool:
    """True when the artwork defers to the surrounding colour instead of carrying brand colours.

    That is exactly "the body contains no literal hex colour": `simple-icons` glyphs are
    `fill="currentColor"` (mono, tinted by CSS) while a brand-colour `logos` mark spells its palette
    out. Classifying by the actual body — not by which collection it came from — is what lets the
    tier table prefer a colour mark and still fall back to a mono one when that is all there is.
    """
    return not re.search(r"#[0-9A-Fa-f]{3,8}", icon.get("body", ""))


class Collections:
    """The three installed collections the app is allowed to draw from (ADR 0005 D9).

    `solar` is here because the brand table's neutral tier needs it: apollo, attio, clay, hunter,
    email, browser and mcp have no official mark to use, so they are served by a neutral solar
    glyph rather than a fabricated one. A probe that only looked at `logos` and `simple-icons`
    would report those seven as broken.
    """

    def __init__(self) -> None:
        self.logos = load("logos")
        self.simple = load("simple-icons")
        self.solar = load("solar")
        self.logos_aliases = aliases("logos")
        # Per-collection canvas, so an entry that overrides only one axis is measured correctly.
        self.dims = {c: defaults(c) for c in ("logos", "simple-icons", "solar")}

    def table(self, collection: str) -> dict[str, dict]:
        if collection == "logos":
            return self.logos
        return self.simple if collection == "simple-icons" else self.solar

    def get(self, collection: str, name: str) -> dict | None:
        table = self.table(collection)
        if name in table:
            return table[name]
        if collection == "logos":
            parent = self.logos_aliases.get(name)
            if parent and parent in table:
                return table[parent]
        return None

    def candidates(self, slug: str, collection: str) -> list[str]:
        """Names in `collection` that ARE this brand — exact and `-icon` / `-wordmark` only.

        Deliberately no prefix matching. That was here once and it fabricated brand identities:
        the slug `canva` prefix-matched `canvas`, so the probe cheerfully reported a Canva logo it
        had actually taken from an unrelated icon. Recommending the wrong company's mark is the
        exact failure ADR 0005 exists to prevent, and a wrong answer is worse than no answer —
        the caller can supply extra slugs explicitly when a brand really is filed elsewhere.
        """
        table = self.table(collection)
        names = list(table) + (list(self.logos_aliases) if collection == "logos" else [])
        exact = {slug, slug + "-icon", slug + "-wordmark"}
        seen, uniq = set(), []
        for name in names:
            if name in exact and name not in seen:
                seen.add(name)
                uniq.append(name)
        return uniq


# Brand id in the app -> the slug(s) the collections are likely to use. The app uses snake_case
# ids while both collections use kebab-case brand names, and a few brands are filed under the
# vendor rather than the product (Google Workspace apps, Apple/Google notes, …).
SLUGS: dict[str, list[str]] = {
    "asana": ["asana"],
    "box": ["box"],
    "clickup": ["clickup"],
    "confluence": ["confluence"],
    "datadog": ["datadog"],
    "discord": ["discord"],
    "dropbox": ["dropbox"],
    "figma": ["figma"],
    "github": ["github"],
    "gitlab": ["gitlab"],
    "gmail": ["google-gmail", "gmail"],
    "google_calendar": ["google-calendar", "googlecalendar"],
    "google_drive": ["google-drive", "googledrive"],
    "hubspot": ["hubspot"],
    "jira": ["jira", "atlassian-jira"],
    "linear": ["linear"],
    "mixpanel": ["mixpanel"],
    "notion": ["notion"],
    "pagerduty": ["pagerduty"],
    "posthog": ["posthog"],
    "quickbooks": ["quickbooks", "intuit-quickbooks"],
    "stripe": ["stripe"],
    "telegram": ["telegram"],
    "whatsapp": ["whatsapp"],
    "zendesk": ["zendesk"],
    "slack": ["slack"],
    "salesforce": ["salesforce"],
    "outlook": ["microsoft-outlook", "outlook"],
    "canva": ["canva"],
    "attio": ["attio"],
    "monday": ["monday", "monday-com"],
    "descript": ["descript"],
    "clay": ["clay", "clay-hq"],
    "close": ["close"],
    "docusign": ["docusign"],
    "amplitude": ["amplitude"],
    "apollo": ["apollo", "apollostack", "apollo-graphql"],
    "hunter": ["hunter", "hunter-io"],
}


def brand_ids() -> list[str]:
    """The brand ids the shipped table actually serves, in table order.

    Read from `BrandMark.tsx`, not from the connector registry: after the icon unification
    (ADR 0005) the table is the single source of truth, and `connectors/registry.tsx` no longer
    exists. Parsing the table keeps this tool honest about what the app serves — it cannot drift
    into suggesting a glyph for a brand the app has no slot for.
    """
    source = BRAND_TABLE.read_text(encoding="utf8")
    body = source.split("export const BRAND_MARKS", 1)[1].split("};\n", 1)[0]
    ids = re.findall(r"^\s*([a-z_]+):\s*\{", body, re.M)
    return ids


def shipped_glyphs() -> dict[str, tuple[str, str, str]]:
    """Read the shipped table: brand id -> (collection, name, tier).

    The table in `BrandMark.tsx` is the single source of truth for which glyph serves which brand
    (ADR 0005 D9). This script therefore reports what the table DOES rather than ranking its own
    guesses: an earlier version picked its own "best" glyph and disagreed with the shipped table
    on seven brands, which made it a competing authority rather than a check on one.
    """
    source = BRAND_TABLE.read_text(encoding="utf8")
    body = source.split("export const BRAND_MARKS", 1)[1].split("};\n", 1)[0]
    out: dict[str, tuple[str, str, str]] = {}
    for block in re.split(r"\n\s{2}(?=[a-z_]+:\s*\{)", body):
        ident = re.match(r"\s*([a-z_]+):\s*\{", block)
        glyph = re.search(r'glyph:\s*"icon-\[([a-z0-9-]+)--([a-z0-9-]+)\]"', block)
        tier = re.search(r'tier:\s*"(\w+)"', block)
        if ident and glyph and tier:
            out[ident.group(1)] = (glyph.group(1), glyph.group(2), tier.group(1))
    return out


def describe(collections: Collections, brand: str) -> dict:
    """The shipped glyph for a brand, plus every name the collections actually offer for it."""
    slugs = SLUGS.get(brand, [brand])
    shipped = shipped_glyphs().get(brand)
    found = []
    for collection in ("logos", "simple-icons", "solar"):
        for slug in slugs:
            for name in collections.candidates(slug, collection):
                icon = collections.get(collection, name)
                if not icon:
                    continue
                # `hidden: true` is deliberately NOT filtered: Iconify uses it to keep a record
                # out of browse/search listings, not to make it unrenderable. simple-icons--canva
                # is hidden and ships in the brand table, so treating hidden as unavailable made
                # the probe report a served brand as missing.
                r = ratio(icon, collections.dims[collection])
                found.append(
                    {
                        "collection": collection,
                        "name": name,
                        "ratio": r,
                        "mono": is_monochrome(icon),
                        "square": SQUARE_LO <= r <= SQUARE_HI,
                    }
                )
    found.sort(key=lambda c: (c["collection"] != "logos", -c["square"], len(c["name"])))

    # An installed record the table points at is the one fact worth failing on: everything else is
    # an observation about the collections.
    resolvable = True
    if shipped:
        collection, name, _tier = shipped
        resolvable = collections.get(collection, name) is not None
    return {
        "brand": brand,
        "candidates": found,
        "shipped": shipped,
        "resolvable": resolvable,
    }


def main() -> int:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument("--id", help="one brand id: the shipped glyph plus every installed candidate")
    parser.add_argument(
        "--check",
        action="store_true",
        help="exit non-zero only if a glyph the table names is missing from the collections",
    )
    args = parser.parse_args()

    collections = Collections()

    if args.id:
        result = describe(collections, args.id)
        shipped = result["shipped"]
        if shipped:
            collection, name, tier = shipped
            icon = collections.get(collection, name)
            where = f"{collection}--{name}"
            if icon:
                print(f"{args.id}  ships {where}  tier={tier}  ratio={ratio(icon, collections.dims[collection]):.2f}")
            else:
                print(f"{args.id}  ships {where}  tier={tier}  NOT INSTALLED")
        else:
            print(f"{args.id}  is not in the table")
        print("\ninstalled candidates (observation — the table above is what ships):")
        if not result["candidates"]:
            print("  none — this brand is served by the neutral fallback")
        for c in result["candidates"]:
            flags = ["square" if c["square"] else f"RATIO {c['ratio']:.2f}"]
            flags.append("colour" if not c["mono"] else "mono")
            print(f"  {c['collection']:13} {c['name']:34} {c['ratio']:5.2f}  {', '.join(flags)}")
        return 0

    # Whole-table mode: every shipped glyph, checked against the installed collections. This is
    # the same ground G10.7 covers, stated in detail so a failure is readable.
    broken, ok, wide = [], 0, []
    print(f"{'brand':16} {'shipped glyph':40} {'tier':>5} {'ratio':>6}")
    print("-" * 74)
    for brand, (collection, name, tier) in shipped_glyphs().items():
        icon = collections.get(collection, name)
        if not icon:
            broken.append(f"{brand} -> {collection}--{name} (tier {tier}) not installed")
            print(f"{brand:16} {collection + '--' + name:40} {tier:>5} {'':>6}  MISSING")
            continue
        r = ratio(icon, collections.dims[collection])
        ok += 1
        note = ""
        if r > SQUARE_HI:
            note = "  above the square gate — wordmark?"
            wide.append((brand, f"{collection}--{name}", r, tier))
        print(f"{brand:16} {collection + '--' + name:40} {tier:>5} {r:>6.2f}{note}")

    print()
    print(f"{ok} shipped glyphs resolve · {len(broken)} missing · {len(wide)} above the square gate")
    if wide:
        print("\nabove 1.70:1 (would be letterboxed into a square slot):")
        for brand, glyph, r, tier in wide:
            print(f"  {brand:16} {glyph:40} {r:.2f}  tier={tier}")
    if broken:
        print("\nthe table names glyphs the collections do not have:")
        for line in broken:
            print(f"  {line}")
    return 1 if (args.check and broken) else 0


if __name__ == "__main__":
    sys.exit(main())
