import { useTranslation } from "react-i18next";
import type { TodoItem } from "../types";
import { Icon } from "./Icon";

export function TodoPanel({ items }: { items: TodoItem[] }) {
  const { t } = useTranslation();
  if (!items || items.length === 0) return null;
  // One of three states, drawn with the interface's own icons: a ticked box (done), a clock
  // (in progress, i.e. waiting on something) and a plain box (not started). These used to be
  // the text glyphs ☑/◉/☐, which render in a fallback font at the wrong weight next to the
  // icons around them — and the unchecked box had no glyph at all in some of them.
  const box = (s: string) =>
    s === "done" ? (
      <Icon name="checkSquare" size={13} />
    ) : s === "in_progress" ? (
      <Icon name="clock" size={13} />
    ) : (
      <span className="tbox" />
    );
  return (
    <div className="todo">
      <h4>{t("todo.title")}</h4>
      {items.map((it, i) => (
        <div className="item" key={i}>
          <span className="box">{box(it.status)}</span>
          <span className={it.status === "done" ? "done" : it.status === "in_progress" ? "doing" : ""}>
            {it.content}
          </span>
        </div>
      ))}
    </div>
  );
}
