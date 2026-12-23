import { widestWord } from "@open-commerce/shared";
import type { CSSProperties } from "react";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";

/**
 * Título com texto da loja: a letra diminui até a maior palavra caber na
 * coluna. O tamanho vem de um utilitário que usa `sized`, em app.css.
 */
export function FitText({
  text,
  className,
  measured = true,
}: {
  text: string;
  className?: string;
  /** Falso quando a coluna acompanha o texto: quem usa informa `--column`. */
  measured?: boolean;
}) {
  const { theme } = useStore();
  return (
    <span className={cn("block", measured && "@container")}>
      <span
        className={cn("block wrap-break-word", className)}
        style={{ "--word": widestWord(text, theme) } as CSSProperties}
      >
        {text}
      </span>
    </span>
  );
}
