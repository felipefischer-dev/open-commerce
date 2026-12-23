import {
  CART_MAX_QUANTITY,
  CartItemStatus,
  formatCents,
} from "@open-commerce/shared";
import { type KeyboardEvent, useState } from "react";
import { Link } from "react-router";
import { changeCart } from "@/hooks/use-cart";
import { quantityOf, setQuantity } from "@/lib/cart";
import { initials } from "@/lib/initials";
import type { CartItem, QuotedItem } from "@/lib/types";
import { cn } from "@/lib/utils";

const STEP =
  "inline-flex size-11 shrink-0 cursor-pointer items-center justify-center text-xl leading-none aria-disabled:cursor-default aria-disabled:text-muted-foreground";
const TEXT_BUTTON =
  "inline-flex min-h-11 cursor-pointer items-center underline underline-offset-4 hover:decoration-2";

function quantityId(variantId: string): string {
  return `quantidade-${variantId}`;
}

export function removeId(variantId: string): string {
  return `remover-${variantId}`;
}

export function Thumb({
  item,
}: {
  item: Pick<QuotedItem, "name" | "thumbUrl"> | undefined;
}) {
  // O orçamento não traz as medidas: a foto aparece inteira, sem corte.
  if (item?.thumbUrl) {
    return (
      <img
        src={item.thumbUrl}
        alt=""
        width={112}
        height={112}
        className="aspect-square w-full bg-surface object-contain"
      />
    );
  }
  return (
    <div
      aria-hidden
      className="flex aspect-square w-full items-center justify-center bg-surface text-2xl display"
    >
      {item?.name ? initials(item.name) : null}
    </div>
  );
}

function Quantity({ item, name }: { item: CartItem; name: string }) {
  /** O que está sendo digitado; null: vale o carrinho. */
  const [typed, setTyped] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const { variantId, quantity } = item;

  function change(next: (current: number) => number): void {
    setTyped(null);
    let saved = quantity;
    const problem = changeCart((cart) => {
      const result = setQuantity(
        cart,
        variantId,
        next(quantityOf(cart, variantId)),
      );
      saved = quantityOf(result.cart, variantId);
      return result;
    });
    setNotice(problem);
    setSaid(problem ? "" : `${name}: ${saved}`);
  }

  function commit(): void {
    if (typed === null) return;
    const digits = typed.trim();
    if (!/^\d+$/.test(digits) || Number(digits) < 1) {
      setTyped(null);
      setNotice(`Informe um número de 1 a ${CART_MAX_QUANTITY}.`);
      return;
    }
    change(() => Number(digits));
  }

  function onKeyDown(event: KeyboardEvent): void {
    if (event.key === "Enter") commit();
  }

  return (
    <div className="min-w-0">
      <fieldset
        id={quantityId(variantId)}
        tabIndex={-1}
        aria-label={`Quantidade de ${name}`}
        className="inline-flex rounded-action border border-input"
      >
        <button
          type="button"
          aria-label={`Diminuir a quantidade de ${name}`}
          aria-disabled={quantity <= 1}
          onClick={() => change((current) => current - 1)}
          className={STEP}
        >
          −
        </button>
        <input
          type="text"
          inputMode="numeric"
          autoComplete="off"
          maxLength={4}
          aria-label={`Quantidade de ${name}`}
          value={typed ?? quantity}
          onChange={(event) => setTyped(event.target.value)}
          onFocus={(event) => event.target.select()}
          onBlur={commit}
          onKeyDown={onKeyDown}
          className="h-11 w-11 bg-transparent text-center text-base tabular-nums"
        />
        <button
          type="button"
          aria-label={`Aumentar a quantidade de ${name}`}
          aria-disabled={quantity >= CART_MAX_QUANTITY}
          onClick={() => change((current) => current + 1)}
          className={STEP}
        >
          +
        </button>
      </fieldset>
      <p role="status" className="max-w-52 text-sm">
        {notice ?? <span className="sr-only">{said}</span>}
      </p>
    </div>
  );
}

function Problem({
  item,
  known,
}: {
  item: CartItem;
  known: QuotedItem | undefined;
}) {
  if (!known || known.status === CartItemStatus.OK) return null;
  const { maxQuantity } = known;
  if (known.status === CartItemStatus.NOT_ENOUGH && maxQuantity !== null) {
    // A pessoa já ajustou; o orçamento novo está a caminho.
    if (item.quantity <= maxQuantity) return null;
    return (
      <p className="mt-2 flex flex-wrap items-center gap-x-4 rounded-base bg-surface px-3">
        <strong className="py-2.5 font-semibold">Só há {maxQuantity}.</strong>
        <button
          type="button"
          onClick={() => {
            changeCart((cart) =>
              setQuantity(cart, item.variantId, maxQuantity),
            );
            // O botão some: o foco vai para a quantidade que ele mudou, sem
            // entrar no campo, que abriria o teclado do celular.
            document.getElementById(quantityId(item.variantId))?.focus();
          }}
          className={TEXT_BUTTON}
        >
          Usar {maxQuantity}
        </button>
      </p>
    );
  }
  return (
    <p className="mt-2 rounded-base bg-surface px-3 py-2.5">
      <strong className="font-semibold">Indisponível.</strong> Remova para
      continuar.
    </p>
  );
}

export function CartLine({
  item,
  known,
  outdated = false,
  onRemove,
}: {
  item: CartItem;
  /** Do último orçamento; falta enquanto ele não chega. */
  known: QuotedItem | undefined;
  /** O orçamento falhou e o que se sabe não é da quantidade de agora. */
  outdated?: boolean;
  onRemove: () => void;
}) {
  const gone = known?.status === CartItemStatus.UNAVAILABLE;
  const name =
    known === undefined
      ? outdated
        ? "Item do carrinho"
        : "Conferindo o item…"
      : known.name || "Produto que saiu da loja";
  return (
    <li className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-4 border-b py-5 sm:grid-cols-[7rem_minmax(0,1fr)] sm:gap-x-6">
      <Thumb item={known} />
      <div className="min-w-0">
        <div className="sm:flex sm:justify-between sm:gap-6">
          <div className="min-w-0">
            <h2 className="leading-snug font-semibold wrap-anywhere">
              {known?.name ? (
                <Link
                  to={`/produtos/${item.slug}?variacao=${item.variantId}`}
                  className="underline-offset-4 hover:underline"
                >
                  {name}
                </Link>
              ) : (
                name
              )}
            </h2>
            {known?.variantLabel ? (
              <p className="mt-0.5 text-[0.9375rem] text-muted-foreground wrap-anywhere">
                {known.variantLabel}
              </p>
            ) : null}
          </div>
          {known && !gone ? (
            <p className="mt-1 shrink-0 text-[0.9375rem] sm:mt-0 sm:text-right">
              {formatCents(known.unitPriceCents)}
              <span className="text-muted-foreground"> cada</span>
            </p>
          ) : null}
        </div>
        <Problem item={item} known={known} />
        <div
          className={cn(
            "mt-3 flex flex-wrap items-start gap-x-4 gap-y-1",
            gone && "mt-1",
          )}
        >
          {gone ? null : <Quantity item={item} name={known?.name || "item"} />}
          {/* No celular o total fica ao lado da quantidade. */}
          <div className="max-sm:order-1 max-sm:basis-full">
            <button
              id={removeId(item.variantId)}
              type="button"
              onClick={onRemove}
              className={cn(TEXT_BUTTON, "text-[0.9375rem]")}
            >
              Remover<span className="sr-only"> {name}</span>
            </button>
          </div>
          {known?.status === CartItemStatus.OK && !outdated ? (
            <p className="ml-auto flex min-h-11 items-center font-semibold tabular-nums">
              <span className="sr-only">Total do item: </span>
              {formatCents(known.unitPriceCents * known.quantity)}
            </p>
          ) : null}
        </div>
      </div>
    </li>
  );
}
