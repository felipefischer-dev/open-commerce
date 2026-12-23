import {
  STORE_COVER_MIN_WIDTH,
  STORE_INTRO_MAX_LENGTH,
  STORE_PHOTO_ALT_MAX_LENGTH,
  STORE_TAGLINE_MAX_LENGTH,
} from "@open-commerce/shared";
import { TriangleAlert } from "lucide-react";
import { FormField, TextareaField } from "@/components/form-field";
import { FormSection } from "@/components/form-section";
import { StorePhotoField } from "@/components/store/store-photo-field";
import type { StoreFormApi } from "@/hooks/use-store-form";
import type { StorePhoto } from "@/hooks/use-store-photo";
import { STORE_SECTION } from "@/lib/store-form";
import type { StoreImage } from "@/lib/types";

export function OpeningSection({
  form,
  image,
  photo,
}: {
  form: StoreFormApi;
  image: StoreImage | null;
  photo: StorePhoto;
}) {
  const { state, change } = form;

  return (
    <FormSection
      title="Abertura"
      anchor={STORE_SECTION.opening}
      description="A primeira coisa que aparece na loja. A foto é salva na hora, sem o botão Salvar."
    >
      <FormField
        label="Frase de abertura"
        hint="Diga o que você vende. Exemplo: Mochilas e bolsas para usar todo dia."
        autoComplete="off"
        maxLength={STORE_TAGLINE_MAX_LENGTH}
        value={state.tagline}
        onChange={(event) => change({ tagline: event.target.value })}
        {...form.field("tagline")}
      />
      <TextareaField
        label="Texto de apoio"
        hint="Uma ou duas frases: de onde vem, como é feito, para quem é."
        className="min-h-20"
        maxLength={STORE_INTRO_MAX_LENGTH}
        value={state.intro}
        onChange={(event) => change({ intro: event.target.value })}
        {...form.field("intro")}
      />
      <StorePhotoField
        label="Foto de capa"
        name="a foto de capa"
        hint={`Deitada, com pelo menos ${STORE_COVER_MIN_WIDTH} pixels de largura. Mostre o produto em uso ou sendo feito. Sem ela, a loja abre com a foto do produto mais novo.`}
        image={image}
        photo={photo}
        description={state.coverAlt}
        warning={
          image && image.width < STORE_COVER_MIN_WIDTH ? (
            <p className="flex gap-2">
              <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
              Foto estreita demais: tem {image.width} pixels de largura, e o
              mínimo é {STORE_COVER_MIN_WIDTH}. A loja não vai abrir com ela.
              Envie uma foto deitada.
            </p>
          ) : null
        }
      />
      {image ? (
        <FormField
          label="Descrição da foto de capa"
          hint="Lida em voz alta para quem não enxerga a foto. Se trocar a foto, confira este texto."
          autoComplete="off"
          maxLength={STORE_PHOTO_ALT_MAX_LENGTH}
          value={state.coverAlt}
          onChange={(event) => {
            change({ coverAlt: event.target.value });
            photo.markChecked();
          }}
          {...form.field("coverAlt")}
        />
      ) : null}
    </FormSection>
  );
}
