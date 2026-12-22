import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router";

interface NoticeState {
  notice: string;
}

/** `state` de uma navegação que leva um aviso para a tela seguinte. */
export function noticeState(notice: string): NoticeState {
  return { notice };
}

/**
 * Aviso trazido pela navegação. Sai do histórico assim que aparece, para não
 * voltar ao recarregar a página.
 */
export function useNotice(): string | null {
  const { state, search } = useLocation();
  const navigate = useNavigate();
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const incoming: unknown = state;
    if (typeof incoming !== "object" || incoming === null) return;
    if (!("notice" in incoming) || typeof incoming.notice !== "string") return;
    setNotice(incoming.notice);
    navigate({ search }, { replace: true, preventScrollReset: true });
  }, [state, search, navigate]);

  return notice;
}
