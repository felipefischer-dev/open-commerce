/** O que se perde, ou fica pela metade, ao sair da tela do produto. */
export interface PendingWork {
  edits: boolean;
  descriptions: boolean;
  uploading: boolean;
}

export interface LeaveQuestion {
  title: string;
  description: string;
  confirmLabel: string;
}

export function hasPendingWork(pending: PendingWork): boolean {
  return pending.edits || pending.descriptions || pending.uploading;
}

export function leaveQuestion(pending: PendingWork): LeaveQuestion {
  const reasons = [
    pending.edits && "As alterações deste produto ainda não foram salvas.",
    pending.descriptions &&
      "Há descrições de fotos que ainda não foram salvas.",
    pending.uploading &&
      "As fotos ainda estão sendo enviadas, e algumas podem ficar de fora.",
  ].filter((reason) => reason !== false);

  // O que faltava pode terminar com a pergunta já aberta.
  if (reasons.length === 0) {
    return {
      title: "Sair desta página?",
      description: "Agora está tudo salvo.",
      confirmLabel: "Sair da página",
    };
  }
  const unsaved = pending.edits || pending.descriptions;
  return {
    title: unsaved ? "Sair sem salvar?" : "Sair durante o envio?",
    description: reasons.join(" "),
    confirmLabel: unsaved ? "Sair sem salvar" : "Sair mesmo assim",
  };
}
