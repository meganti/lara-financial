import { useState, useEffect, useRef } from "react";
import { selectCategory, shift, titleMonth } from "../lib/domain";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
export function Categories({
  all,
  selected,
  set,
}: {
  all: string[];
  selected: string[];
  set: (list: string[]) => void;
}) {
  const [open, toggle] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    function away(e: PointerEvent) {
      if (!ref.current?.contains(e.target as Node)) toggle(false);
    }
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, []);
  return (
    <div
      className="picker"
      ref={ref}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          toggle(false);
          ref.current?.querySelector("button")?.focus();
        }
      }}
    >
      <button aria-expanded={open} onClick={() => toggle(!open)}>
        Categorias{" "}
        {selected.length === all.length ? "" : "(" + selected.length + ")"}{" "}
        <ChevronDown size={16} />
      </button>
      {open && (
        <div className="dropdown" role="group" aria-label="Filtrar categorias">
          <div className="row">
            <button className="link" onClick={() => set([...all])}>
              Marcar todas
            </button>
            <button className="link" onClick={() => set([])}>
              Desmarcar todas
            </button>
          </div>
          {all.map((s) => (
            <label key={s}>
              <input
                type="checkbox"
                checked={selected.includes(s)}
                onChange={() => set(selectCategory(selected, s))}
              />
              {s}
            </label>
          ))}
          <div className="row">
            <small aria-live="polite">
              {selected.length} de {all.length}
            </small>
            <button className="link" onClick={() => toggle(false)}>
              Concluir
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
export function Month({
  month,
  set,
  today,
}: {
  month: string;
  set: (m: string) => void;
  today: string;
}) {
  return (
    <div className="month">
      <button aria-label="Mês anterior" onClick={() => set(shift(month, -1))}>
        <ChevronLeft size={18} />
      </button>
      {titleMonth(month)}
      <button aria-label="Próximo mês" onClick={() => set(shift(month, 1))}>
        <ChevronRight size={18} />
      </button>
      <button className="link" onClick={() => set(today.slice(0, 7))}>
        Este mês
      </button>
    </div>
  );
}
