import {
  STORE_THEME_COLORS,
  STORE_THEME_LABELS,
  type StoreColors,
  StoreTheme,
  suggestPrimary,
} from "@open-commerce/shared";
import { FormSection } from "@/components/form-section";
import { RadioCards } from "@/components/radio-cards";
import { ColorField } from "@/components/store/color-field";
import { StorePreview } from "@/components/store/preview/store-preview";
import { Button } from "@/components/ui/button";
import type { StoreFormApi } from "@/hooks/use-store-form";
import {
  changeTheme,
  hasCustomColors,
  previewColors,
  tidyColor,
} from "@/lib/store-form";
import type { Store } from "@/lib/types";

const DESCRIPTIONS: Record<StoreTheme, string> = {
  [StoreTheme.SHOWCASE]:
    "Parede de fotos grandes. Bom para moda, casa e acessórios.",
  [StoreTheme.WORKBENCH]:
    "Mostra quem faz e a ficha de cada peça. Bom para feito à mão e encomenda.",
  [StoreTheme.LABEL]:
    "Cor forte e letra enorme. Bom para comida, cosmético e presentes.",
};

const CHOICES = Object.values(StoreTheme).map((value) => ({
  value,
  label: STORE_THEME_LABELS[value],
  description: DESCRIPTIONS[value],
}));

export function AppearanceSection({
  form,
  photos,
}: {
  form: StoreFormApi;
  photos: Pick<Store, "logo" | "cover">;
}) {
  const { state, update } = form;
  const colors = previewColors(state);
  const suggestion = suggestPrimary(state.theme, colors);

  function setColor(name: keyof StoreColors, color: string): void {
    update((current) => ({
      ...current,
      colors: { ...current.colors, [name]: color },
    }));
  }

  function colorProps(name: keyof StoreColors) {
    return {
      text: state.colors[name],
      color: colors[name],
      onChange: (color: string) => setColor(name, color),
      field: form.field(name, () =>
        update((current) => ({
          ...current,
          colors: {
            ...current.colors,
            [name]: tidyColor(current.colors[name]),
          },
        })),
      ),
    };
  }

  return (
    <FormSection
      title="Aparência"
      description="A prévia muda na hora. A loja só muda quando você salvar."
    >
      <RadioCards
        legend="Tema"
        choices={CHOICES}
        value={state.theme}
        onChange={(theme) => update((current) => changeTheme(current, theme))}
      />
      <div className="grid items-start gap-5 sm:grid-cols-2">
        <ColorField label="Cor da marca" {...colorProps("primary")} />
        <ColorField label="Cor de fundo" {...colorProps("background")} />
      </div>
      {suggestion ? (
        <div
          role="status"
          className="rounded-md border border-input bg-card p-4 text-sm"
        >
          <p>
            A cor da marca quase some neste fundo, então os botões ganham um
            contorno. Este tom da mesma cor se destaca sozinho:
          </p>
          <Button
            variant="outline"
            className="mt-3 h-11"
            onClick={() => setColor("primary", suggestion)}
          >
            <span
              aria-hidden
              className="size-5 rounded-sm border border-input"
              style={{ backgroundColor: suggestion }}
            />
            Usar {suggestion}
          </Button>
        </div>
      ) : null}
      {hasCustomColors(state) ? (
        <Button
          variant="outline"
          className="h-11"
          onClick={() =>
            form.change({ colors: { ...STORE_THEME_COLORS[state.theme] } })
          }
        >
          Voltar às cores do tema
        </Button>
      ) : null}
      <div>
        <p className="mb-2 text-sm font-medium">Prévia</p>
        <StorePreview state={state} photos={photos} colors={colors} />
      </div>
      <p className="text-sm text-muted-foreground">
        A cor dos textos é calculada a partir do fundo, para a loja continuar
        legível.
      </p>
    </FormSection>
  );
}
