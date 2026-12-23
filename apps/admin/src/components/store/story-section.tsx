import {
  STORE_ABOUT_MAX_LENGTH,
  STORE_PHOTO_ALT_MAX_LENGTH,
} from "@open-commerce/shared";
import { FormField, TextareaField } from "@/components/form-field";
import { FormSection } from "@/components/form-section";
import { StorePhotoField } from "@/components/store/store-photo-field";
import type { StoreFormApi } from "@/hooks/use-store-form";
import type { StorePhoto } from "@/hooks/use-store-photo";
import { STORE_SECTION } from "@/lib/store-form";
import type { StoreImage } from "@/lib/types";

export function StorySection({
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
      title="História"
      anchor={STORE_SECTION.story}
      description="Quem compra de uma loja nova quer saber quem está por trás. Vira a página Sobre. A foto é salva na hora, sem o botão Salvar."
    >
      <TextareaField
        label="História"
        hint="Quem faz, onde e desde quando. Pule uma linha para começar outro parágrafo."
        maxLength={STORE_ABOUT_MAX_LENGTH}
        value={state.about}
        onChange={(event) => change({ about: event.target.value })}
        {...form.field("about")}
      />
      <StorePhotoField
        label="Foto da história"
        name="a foto da história"
        hint="Você, a equipe ou o lugar onde tudo é feito."
        image={image}
        photo={photo}
        description={state.aboutPhotoAlt}
      />
      {image ? (
        <FormField
          label="Descrição da foto"
          hint="Lida em voz alta para quem não enxerga a foto. Se trocar a foto, confira este texto."
          autoComplete="off"
          maxLength={STORE_PHOTO_ALT_MAX_LENGTH}
          value={state.aboutPhotoAlt}
          onChange={(event) => {
            change({ aboutPhotoAlt: event.target.value });
            photo.markChecked();
          }}
          {...form.field("aboutPhotoAlt")}
        />
      ) : null}
    </FormSection>
  );
}
