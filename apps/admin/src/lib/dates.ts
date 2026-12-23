/** Fuso fixo: a hora é a da loja, mesmo com o painel aberto em outro lugar. */
const dateTime = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/** "23/12/2026 às 14:05". */
export function formatDateTime(iso: string): string {
  return dateTime.format(new Date(iso)).replace(/,\s*/, " às ");
}
