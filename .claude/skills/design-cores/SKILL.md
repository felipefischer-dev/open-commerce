---
name: design-cores
description: "Use when choosing, adding or reviewing colours — theme palettes, CSS tokens, the admin colour picker, button, status or badge colours, dark mode — or when checking contrast in apps/storefront, apps/admin or packages/themes."
---

# Colour

Product photos bring the colour. The interface stays quiet, and one colour means "act here".

## Roles, not colours

Components use tokens (`bg-primary`, `text-muted-foreground`), never a hex value or a
Tailwind palette class such as `bg-blue-600`. Every theme fills the same roles:

| Role | Use |
| --- | --- |
| `background`, `card` | Surfaces |
| `surface` | Quiet tinted panel |
| `foreground`, `muted-foreground` | Text and secondary text |
| `primary`, `primary-foreground` | The main action and nothing else |
| `brand`, `brand-foreground` | Large areas in the owner's colour: Rótulo's opening and footer, Vitrine's story, Bancada's footer |
| `border`, `input`, `ring` | Dividers, field outlines, focus |
| `destructive`, `success` | Status only; never decoration |

- Outside the `brand` areas, about 90% of a screen is neutral. If `primary` appears on
  something that is not an action or the current selection, remove it.
- Large coloured areas use `brand`, never `primary`: at most two per page, plus the footer.
- A button on a `brand` area inverts: `brand-foreground` background, `brand` text.
- Two solid `primary` buttons side by side means the hierarchy is undecided.
- Status is never colour alone: pair it with text or an icon.

## Contrast (WCAG 2.2 AA)

- Normal text: 4.5:1. Large text (24px, or 18.66px bold): 3:1.
- Field outlines, icons that carry meaning, focus ring: 3:1 against what is next to them.
- Check hover, disabled, placeholder and text over photos too. Text over a photo needs a
  solid or gradient backing; the photo will change.

Calculate the ratio. Do not judge it by eye.

## Colours the store owner picks

The owner chooses a few source colours. The system derives the rest, so no choice can make
the store unreadable:

1. Derive hover, tints and borders in OKLCH by changing lightness and keeping the hue.
2. Pick `primary-foreground` and `brand-foreground` (light or dark) by the higher
   contrast ratio, automatically.
3. If a pair fails AA, show the problem in the admin with the nearest passing shade. Never
   change the owner's colour silently, and never save a pair that makes text unreadable.
4. `destructive` and `success` are not customizable. If the brand colour is close to one of
   them, the text and icon keep the meaning clear.

The derivation is a pure function with tests. Include the hard inputs: pure white, pure
black, saturated yellow and mid grey.

## Colour psychology

Blue as "the colour of trust" has mixed, small-effect evidence. Dark blue is a reasonable
default, not a rule. Do not justify a palette with "green means buy" or similar; justify it
with contrast, hierarchy and fit with the products.
