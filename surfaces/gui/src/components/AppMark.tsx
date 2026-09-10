// The product mark, as React. Separate from `Icon` on purpose.
//
// `components/Icon.tsx` answers "which interface icon?" and its whole value comes from
// being a thin, swappable lookup into a published icon set — nothing in it may be
// bespoke. The mark is the opposite: it is ours, it is the same shape as the packaged app
// icon, and it must never be "upgraded" along with the icon set. Mixing the two is how
// the mark ends up redrawn in somebody's icon refactor.
//
// Colour comes from `currentColor` (so `.mark` / `.boot-mark` keep working untouched);
// size comes from the `size` prop. Geometry lives in `brand/mark.ts`.

import { MARK_PATH, MARK_VIEWBOX } from "../brand/mark";

export function AppMark({
  size = 16,
  className,
  label,
}: {
  size?: number;
  className?: string;
  /**
   * Accessible name. Omit it (the default) when the mark sits beside the product's name
   * in text — then it is decorative and must stay out of the accessibility tree. Pass a
   * localised name only when the mark stands alone as the sole label.
   */
  label?: string;
}) {
  return (
    <svg
      viewBox={MARK_VIEWBOX}
      width={size}
      height={size}
      className={className}
      fill="currentColor"
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    >
      <path d={MARK_PATH} />
    </svg>
  );
}
