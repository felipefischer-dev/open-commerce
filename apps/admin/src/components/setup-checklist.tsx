import {
  Circle,
  CircleCheck,
  CircleDashed,
  CircleHelp,
  type LucideIcon,
} from "lucide-react";
import { useRef, useState } from "react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import {
  isReady,
  type SetupItem,
  type SetupLink,
  type SetupState,
  setupChecklist,
  setupSummary,
} from "@/lib/setup";
import { cn } from "@/lib/utils";
import { useDeliverySettings } from "@/queries/delivery-settings.queries";
import { useIntegrations } from "@/queries/integrations.queries";
import { useProducts } from "@/queries/products.queries";
import { useStore } from "@/queries/store.queries";

const STATES: Record<SetupState, { label: string; Icon: LucideIcon }> = {
  done: { label: "Pronto", Icon: CircleCheck },
  missing: { label: "Falta", Icon: Circle },
  loading: { label: "Conferindo", Icon: CircleDashed },
  failed: { label: "Não conferido", Icon: CircleHelp },
};

function ItemLink({ link }: { link: SetupLink }) {
  const className =
    "inline-flex min-h-11 items-center rounded-sm font-medium underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring";
  if (link.to.startsWith("/")) {
    return (
      <Link to={link.to} className={className}>
        {link.label}
      </Link>
    );
  }
  return (
    <a href={link.to} target="_blank" rel="noopener" className={className}>
      {link.label}
      <span className="sr-only"> (abre em outra aba)</span>
    </a>
  );
}

function Item({ item, compact }: { item: SetupItem; compact: boolean }) {
  const { state, title, text, link, optional } = item;
  const { label, Icon } = STATES[state];
  const done = state === "done";
  return (
    <li className={cn("flex gap-3 px-4", compact ? "py-2.5" : "py-4")}>
      <Icon
        aria-hidden
        className={cn(
          "mt-0.5 size-5 shrink-0",
          done ? "text-success" : "text-muted-foreground",
        )}
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-x-3">
          <h3 className="min-w-0 font-medium">
            {title}
            {optional ? (
              <span className="font-normal text-muted-foreground">
                {" "}
                (opcional)
              </span>
            ) : null}
          </h3>
          <p
            className={cn(
              "shrink-0 text-sm",
              done ? "text-success" : "text-muted-foreground",
              state === "missing" && !optional && "font-medium text-foreground",
            )}
          >
            {label}
          </p>
        </div>
        {compact ? null : (
          <p className="mt-1 text-sm text-muted-foreground">{text}</p>
        )}
        {link ? <ItemLink link={link} /> : null}
      </div>
    </li>
  );
}

export function SetupChecklist() {
  const products = useProducts();
  const delivery = useDeliverySettings();
  const store = useStore();
  const integrations = useIntegrations();
  const title = useRef<HTMLHeadingElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const [retrying, setRetrying] = useState(false);

  const queries = [products, delivery, store, integrations];
  const items = setupChecklist({
    products: { data: products.data, failed: products.isError },
    delivery: { data: delivery.data, failed: delivery.isError },
    store: { data: store.data, failed: store.isError },
    integrations: { data: integrations.data, failed: integrations.isError },
  });
  const ready = isReady(items);
  const canRetry = retrying || items.some(({ state }) => state === "failed");

  async function retry(): Promise<void> {
    if (retrying) return;
    setRetrying(true);
    const results = await Promise.all(
      queries.filter(({ isError }) => isError).map(({ refetch }) => refetch()),
    );
    setRetrying(false);
    // O botão some quando tudo é conferido, e o foco não pode ir junto.
    const onButton = document.activeElement === button.current;
    if (onButton && results.every(({ isError }) => !isError)) {
      title.current?.focus();
    }
  }

  return (
    <section aria-labelledby="setup" className="mt-6">
      <h2
        ref={title}
        id="setup"
        tabIndex={-1}
        className="text-lg font-semibold outline-none"
      >
        Para vender pelo site
      </h2>
      <p
        role="status"
        className={cn(
          "mt-1",
          ready ? "font-medium text-success" : "text-muted-foreground",
        )}
      >
        {setupSummary(items)}
      </p>
      <ul className="mt-3 divide-y rounded-lg border bg-card">
        {items.map((item) => (
          <Item
            key={item.id}
            item={item}
            // Um item pronto com link ainda tem algo a dizer.
            compact={ready && item.state === "done" && item.link === null}
          />
        ))}
      </ul>
      {canRetry ? (
        <Button
          ref={button}
          variant="outline"
          className="mt-3 h-11 bg-card aria-disabled:opacity-50"
          aria-disabled={retrying}
          onClick={retry}
        >
          {retrying ? "Conferindo…" : "Conferir de novo"}
        </Button>
      ) : null}
    </section>
  );
}
