import { headlineSize } from "@open-commerce/shared";
import type { FocusEvent, KeyboardEvent } from "react";
import { Link, NavLink, useLocation } from "react-router";
import { useCart } from "@/hooks/use-cart";
import { countUnits } from "@/lib/cart";
import { unitsLabel } from "@/lib/cart-texts";
import { hasContact } from "@/lib/purchase";
import { storeName, useCheckoutEnabled, useStore } from "@/lib/store";
import { cn } from "@/lib/utils";

/** Nome comprido desce de tamanho em vez de empurrar o menu. */
const NAME_SIZES = [
  "text-[1.4375rem] lg:text-[1.625rem] workbench:text-[1.3125rem] workbench:lg:text-[1.5625rem] label:text-[1.9375rem] label:lg:text-[2.375rem]",
  "text-[1.1875rem] lg:text-[1.375rem] workbench:text-[1.125rem] workbench:lg:text-[1.375rem] label:text-[1.625rem] label:lg:text-[2.125rem]",
  "text-[1.0625rem] lg:text-[1.1875rem] workbench:text-base workbench:lg:text-[1.1875rem] label:text-[1.375rem] label:lg:text-[1.75rem]",
  "text-[1.0625rem] lg:text-[1.1875rem] workbench:text-base workbench:lg:text-[1.1875rem] label:text-[1.375rem] label:lg:text-[1.75rem]",
] as const;

function navLinks(about: boolean) {
  return [
    { to: "/produtos", label: "Produtos" },
    ...(about ? [{ to: "/sobre", label: "Sobre a loja" }] : []),
    { to: "/trocas", label: "Trocas" },
  ];
}

const NAV_LINK =
  "inline-flex min-h-11 items-center decoration-2 underline-offset-[7px] hover:underline aria-[current=page]:underline";
const MENU_LINK =
  "flex min-h-13 items-center border-t text-lg font-medium decoration-2 underline-offset-[6px] aria-[current=page]:underline";

function closeOnEscape(event: KeyboardEvent<HTMLDetailsElement>): void {
  if (event.key !== "Escape") return;
  event.currentTarget.open = false;
  event.currentTarget.querySelector("summary")?.focus();
}

/** Só com destino conhecido: no Safari, tocar em um link não leva o foco. */
function closeOnLeave(event: FocusEvent<HTMLDetailsElement>): void {
  const { currentTarget: menu, relatedTarget: target } = event;
  if (target && !menu.contains(target)) menu.open = false;
}

/** Fica fora do menu: no celular, aparece sem abrir nada. */
function CartLink() {
  const units = countUnits(useCart() ?? []);
  return (
    <NavLink
      to="/carrinho"
      end
      aria-label={units > 0 ? `Carrinho, ${unitsLabel(units)}` : undefined}
      className="group inline-flex min-h-11 shrink-0 items-center gap-1.5 font-medium max-md:ml-auto label:font-semibold"
    >
      {/* O traço do link fica só na palavra, fora do círculo. */}
      <span className="decoration-2 underline-offset-[7px] group-hover:underline group-aria-[current=page]:underline">
        Carrinho
      </span>
      {units > 0 ? (
        <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full border border-current px-1.5 text-[0.8125rem] leading-none font-semibold tabular-nums">
          {units > 99 ? "99+" : units}
        </span>
      ) : null}
    </NavLink>
  );
}

export function StoreHeader() {
  const store = useStore();
  const checkoutEnabled = useCheckoutEnabled();
  const location = useLocation();
  const name = storeName(store);
  const links = navLinks(store.about !== "");
  const contact = hasContact(store);
  const home = location.pathname === "/";

  return (
    <header
      className={cn(
        "relative z-10 label:on-brand",
        // Na página inicial a foto encosta no cabeçalho.
        !home && "showcase:border-b",
      )}
    >
      <div
        className={cn(
          "flex min-h-15 items-center gap-8 px-(--gutter) py-1.5 lg:min-h-19 workbench:min-h-17 workbench:lg:min-h-23 label:min-h-16 label:lg:min-h-21",
          checkoutEnabled && "max-md:gap-2.5 md:gap-7",
        )}
      >
        <Link
          to="/"
          className={cn(
            "inline-flex min-h-11 min-w-0 items-center text-balance display showcase:font-bold showcase:tracking-[-0.035em] workbench:font-semibold",
            NAME_SIZES[headlineSize(name)],
            // Com o carrinho ao lado, o nome comprido tem menos largura.
            checkoutEnabled && "max-md:text-wrap max-md:leading-tight",
          )}
        >
          {store.logo ? (
            <img
              src={store.logo.url}
              alt={name}
              width={store.logo.width}
              height={store.logo.height}
              className="h-auto max-h-11 w-auto max-w-44 object-contain lg:max-h-13 lg:max-w-60"
            />
          ) : (
            <span className="min-w-0 wrap-break-word">{name}</span>
          )}
        </Link>
        <nav
          aria-label="Principal"
          className="ml-auto hidden shrink-0 gap-7 font-medium md:flex label:font-semibold"
        >
          {links.map(({ to, label }) => (
            <NavLink key={to} to={to} end className={NAV_LINK}>
              {label}
            </NavLink>
          ))}
          {contact ? (
            <a href="#contato" className={NAV_LINK}>
              Contato
            </a>
          ) : null}
        </nav>
        {checkoutEnabled ? <CartLink /> : null}
        {/* A chave remonta o menu fechado a cada navegação. */}
        <details
          key={`${location.key}${location.hash}`}
          onKeyDown={closeOnEscape}
          onBlur={closeOnLeave}
          className={cn(
            "group shrink-0 md:hidden",
            !checkoutEnabled && "ml-auto",
          )}
        >
          <summary className="-mr-3 flex min-h-11 min-w-11 cursor-pointer list-none items-center px-3 font-medium label:font-semibold [&::-webkit-details-marker]:hidden">
            <span className="group-open:hidden">Menu</span>
            <span className="hidden group-open:inline">Fechar</span>
          </summary>
          <nav
            aria-label="Menu"
            className="absolute inset-x-0 top-full border-b bg-background px-(--gutter) pb-3 text-foreground label:on-brand"
          >
            {links.map(({ to, label }) => (
              <NavLink key={to} to={to} end className={MENU_LINK}>
                {label}
              </NavLink>
            ))}
            {contact ? (
              <a href="#contato" className={MENU_LINK}>
                Contato
              </a>
            ) : null}
          </nav>
        </details>
      </div>
    </header>
  );
}
