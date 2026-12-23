import { StoreTheme } from "@open-commerce/shared";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { FitText } from "@/components/fit-text";
import { ContactLinks, SellerLines } from "@/components/seller";
import { type HeadlineStep, headlineSize } from "@/lib/layout";
import { hasContact } from "@/lib/purchase";
import { storeName, useStore } from "@/lib/store";
import { cn } from "@/lib/utils";

const SHOP_LINK =
  "tap inline-block underline-offset-4 hover:underline aria-[current=page]:underline";

function ShopLinks() {
  const { about } = useStore();
  return (
    <>
      <li>
        <Link to="/produtos" className={SHOP_LINK}>
          Produtos
        </Link>
      </li>
      {about ? (
        <li>
          <Link to="/sobre" className={SHOP_LINK}>
            Sobre a loja
          </Link>
        </li>
      ) : null}
      <li>
        <Link to="/trocas" className={SHOP_LINK}>
          Trocas e devoluções
        </Link>
      </li>
    </>
  );
}

function Column({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-1.5 font-semibold label:font-bold">{title}</p>
      <ul className="leading-[2.75rem] md:pointer-fine:leading-9">
        {children}
      </ul>
    </div>
  );
}

function Columns() {
  return (
    <>
      <Column title="Loja">
        <ShopLinks />
      </Column>
      {hasContact(useStore()) ? (
        <Column title="Contato">
          <ContactLinks />
        </Column>
      ) : null}
    </>
  );
}

function PlainFooter({ className }: { className: string }) {
  return (
    <footer
      id="contato"
      className={cn(
        "grid gap-x-10 gap-y-9 px-(--gutter) py-10 text-[0.9375rem] md:grid-cols-[1.2fr_1fr_1.2fr] lg:grid-cols-[2fr_1fr_1fr] lg:pt-14",
        className,
      )}
    >
      <div className="min-w-0">
        <p className="text-2xl display showcase:font-bold showcase:tracking-[-0.035em] workbench:font-semibold">
          {storeName(useStore())}
        </p>
        <p className="mt-3 max-w-[46ch] text-muted-foreground wrap-anywhere empty:hidden">
          <SellerLines named />
        </p>
      </div>
      <Columns />
    </footer>
  );
}

const HUGE_NAME: Record<HeadlineStep, string> = {
  0: "[--size:5.25rem] lg:[--size:7rem]",
  1: "[--size:4.25rem] lg:[--size:8.5rem]",
  2: "[--size:3.25rem] lg:[--size:6.5rem]",
  3: "[--size:2.75rem] lg:[--size:4.75rem]",
};

/** O nome da loja fecha a página no tamanho em que o rótulo abriu. */
function LabelFooter() {
  const name = storeName(useStore());
  const size = headlineSize(name);
  return (
    <footer
      id="contato"
      className="grid gap-x-11 gap-y-9 px-(--gutter) py-10 on-brand md:grid-cols-3 lg:pt-13"
    >
      <p className={cn("min-w-0 self-end", size > 0 && "md:col-span-3")}>
        <FitText
          text={name}
          className={cn(
            "display sized leading-[0.88] [--size-min:2.5rem]",
            HUGE_NAME[size],
          )}
        />
      </p>
      <div
        className={cn(
          "grid gap-x-11 gap-y-9 md:col-span-2 md:grid-cols-2 md:items-end",
          size > 0 && "md:col-span-3 md:grid-cols-3",
        )}
      >
        <p className="max-w-[40ch] wrap-anywhere empty:hidden">
          <SellerLines named />
        </p>
        <ul
          className={cn(
            "leading-[2.75rem] md:pointer-fine:leading-8",
            size > 0 && "md:col-start-3",
          )}
        >
          <ContactLinks />
          <ShopLinks />
        </ul>
      </div>
    </footer>
  );
}

/** Quem vende e como falar, em toda página. */
export function StoreFooter() {
  const { theme } = useStore();
  if (theme === StoreTheme.LABEL) return <LabelFooter />;
  return (
    <PlainFooter
      className={theme === StoreTheme.WORKBENCH ? "on-brand" : "bg-surface"}
    />
  );
}
