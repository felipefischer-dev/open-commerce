import { Link } from "react-router";
import { LoadError } from "@/components/load-error";
import { SectionSwitch } from "@/components/testimonials/section-switch";
import { TestimonialRow } from "@/components/testimonials/testimonial-row";
import { Button } from "@/components/ui/button";
import { useNotice } from "@/hooks/use-notice";
import { useTestimonials } from "@/queries/testimonials.queries";

function EmptyList() {
  return (
    <div className="mt-6 rounded-lg border bg-card px-6 py-10 text-center">
      <p className="font-medium">Você ainda não tem depoimentos</p>
      <p className="mx-auto mt-2 max-w-prose text-muted-foreground">
        Cadastre mensagens que clientes enviaram de verdade, com a autorização
        deles.
      </p>
    </div>
  );
}

export function TestimonialsPage() {
  const notice = useNotice();
  const { data: testimonials, error, refetch } = useTestimonials();

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Depoimentos</h1>
        <Button asChild className="h-11">
          <Link to="/depoimentos/novo">Cadastrar depoimento</Link>
        </Button>
      </div>
      <p role="status" className="text-success not-empty:mt-4 wrap-anywhere">
        {notice}
      </p>
      {testimonials ? (
        <>
          <SectionSwitch testimonials={testimonials} />
          {testimonials.items.length > 0 ? (
            <ul className="mt-6 divide-y rounded-lg border bg-card">
              {testimonials.items.map((testimonial) => (
                <TestimonialRow
                  key={testimonial.id}
                  testimonial={testimonial}
                />
              ))}
            </ul>
          ) : (
            <EmptyList />
          )}
        </>
      ) : error ? (
        <LoadError error={error} onRetry={() => refetch()} />
      ) : (
        <p role="status" className="mt-6 text-muted-foreground">
          Carregando os depoimentos…
        </p>
      )}
    </>
  );
}
