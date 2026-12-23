import { PageMeta } from "@/components/page-meta";
import { PageTitle } from "@/components/page-title";
import { ContactLinks } from "@/components/seller";
import { hasContact } from "@/lib/purchase";
import { useStore } from "@/lib/store";

const SECTION =
  "grid gap-x-12 gap-y-3 border-t py-9 lg:grid-cols-[1fr_1.7fr] lg:py-12 first:border-t-0 workbench:first:border-t-2 workbench:first:border-foreground";
const TEXT = "max-w-[62ch] text-[1.0625rem] leading-relaxed wrap-anywhere";

/** Existe sempre: o direito de desistir vale com ou sem política da loja. */
export default function Returns() {
  const store = useStore();
  return (
    <>
      <PageMeta title="Trocas e devoluções" canonical="/trocas" />
      <PageTitle title="Trocas e devoluções" />
      <div className="px-(--gutter) pt-3 lg:pt-6">
        <section className={SECTION}>
          <h2 className="title-section">Direito de desistir</h2>
          <div className={TEXT}>
            <p>
              Em compra pela internet, você pode desistir em até 7 dias depois
              de receber, sem explicar o motivo. A loja devolve tudo o que você
              pagou, inclusive o frete.
            </p>
            {hasContact(store) ? (
              <>
                <p className="mt-5">Para desistir, avise a loja:</p>
                <ul className="mt-1 leading-11">
                  <ContactLinks underlined />
                </ul>
              </>
            ) : null}
          </div>
        </section>
        {store.returnPolicy ? (
          <section className={SECTION}>
            <h2 className="title-section">Política da loja</h2>
            <p className={`${TEXT} whitespace-pre-line`}>
              {store.returnPolicy}
            </p>
          </section>
        ) : null}
      </div>
    </>
  );
}
