---
name: design-ux-loja
description: "Use when building or reviewing the layout and interaction of any storefront or admin screen — mobile layout, navigation, product page, variant picker, cart, checkout form, field errors, empty, loading and error states, or interface copy."
---

# Store UX

Design at 360px first, then widen. Most shoppers arrive from a link on a phone.

## Every screen

- One primary action. Everything else is visibly secondary.
- Touch targets of at least 44×44px. Nothing important depends on hover.
- Works by keyboard, with visible focus and one `h1`. Prefer native elements.
- Four states designed, not improvised: loading, empty, error, filled. Empty says what to do
  next. Error says what happened and how to recover, and keeps what the person typed.
- Images carry width and height, so nothing jumps while loading.
- Respect `prefers-reduced-motion`.

## Product page, in this order on mobile

Photo, name, price, variants, production time, shipping by CEP, buy button, description,
returns and contact.

- Variants are buttons, not a `select`. Colour shows its name, not only a swatch.
- An unavailable combination stays visible, marked as unavailable. Do not hide it.
- Changing a variant updates price, photo, stock and URL.

## Cart and checkout

- Order: contact → delivery → review → payment. Progress is kept when going back.
- Ask for the CEP first and fill in the address from it; the person can correct it.
- Only necessary fields, one column, visible labels (a placeholder is not a label), the
  right `type`, `inputmode` and `autocomplete`.
- Validate on leaving the field, not on each key. The message sits by the field and says how
  to fix it. On submit, focus the first field with an error.
- Accept CPF, CEP and phone with or without punctuation.
- Pickup, courier and carrier are shown together with price and time, so they compare.
- The submit button cannot create two orders on a double tap. The API enforces it too.
- Something changed since the cart was opened (price, stock)? Say what, before payment.

## Admin

- Used by a store owner, not a developer. Say "Entregas", not "Shipping providers".
- Destructive actions name the item and the consequence.
- A setting that changes the store shows a preview before saving.

## Copy

pt-BR, short, sentence case. The button names the result ("Calcular frete", not "Enviar")
and keeps the same name through the flow.

## With the other design skills

`design-confianca` decides what must be shown, `design-cores` decides colour, this one
decides structure and behaviour. `frontend-design` adds finish and personality. When they
conflict, the first three win.

## Check before finishing

Screenshots at 360px and 1280px, in each state, plus one pass using only the keyboard.
