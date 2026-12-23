import { type ReactNode, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { LoadError } from "@/components/load-error";
import { SubPage } from "@/components/sub-page";
import { TestimonialForm } from "@/components/testimonials/testimonial-form";
import { Button } from "@/components/ui/button";
import { noticeState } from "@/hooks/use-notice";
import { useTestimonials } from "@/queries/testimonials.queries";

function TestimonialLayout({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <SubPage backTo="/depoimentos" backLabel="Depoimentos" title={title}>
      {children}
    </SubPage>
  );
}

export function NewTestimonialPage() {
  return (
    <TestimonialLayout title="Cadastrar depoimento">
      <TestimonialForm testimonial={null} />
    </TestimonialLayout>
  );
}

export function EditTestimonialPage() {
  const { id = "" } = useParams();
  return <EditTestimonial key={id} id={id} />;
}

/** A API não lê um depoimento só: ele vem da lista. */
function EditTestimonial({ id }: { id: string }) {
  const navigate = useNavigate();
  const { data, error, isFetching, refetch } = useTestimonials();
  const found = data?.items.find((item) => item.id === id);
  // Fica na tela depois de sair da lista: excluir aqui ainda precisa voltar para
  // ela, e excluir em outra aba não pode apagar o que está digitado.
  const [known, setKnown] = useState(found);
  if (found && found !== known) setKnown(found);
  const testimonial = found ?? known;

  if (testimonial) {
    return (
      <TestimonialLayout title={`Depoimento de ${testimonial.name}`}>
        <TestimonialForm
          testimonial={testimonial}
          onDeleted={() =>
            navigate("/depoimentos", {
              replace: true,
              state: noticeState(`Depoimento excluído: ${testimonial.name}.`),
            })
          }
        />
      </TestimonialLayout>
    );
  }
  if (isFetching) {
    return (
      <TestimonialLayout title="Depoimento">
        <p role="status" className="mt-6 text-muted-foreground">
          Carregando o depoimento…
        </p>
      </TestimonialLayout>
    );
  }
  if (error) {
    return (
      <TestimonialLayout title="Depoimento">
        <LoadError error={error} onRetry={() => refetch()} />
      </TestimonialLayout>
    );
  }
  return (
    <TestimonialLayout title="Depoimento não encontrado">
      <p className="mt-3 text-muted-foreground">
        Ele pode ter sido excluído, ou o endereço está incompleto.
      </p>
      <Button asChild className="mt-6 h-11">
        <Link to="/depoimentos">Ver todos os depoimentos</Link>
      </Button>
    </TestimonialLayout>
  );
}
