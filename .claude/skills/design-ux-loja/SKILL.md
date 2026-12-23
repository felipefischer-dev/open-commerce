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

## Home composition

Opening (photo, phrase, one button), products, story, how to buy, footer with the seller.
4 to 6 sections. A bare product list is not a home page.

- Every section disappears when its data is empty: no heading over nothing, no filler text.
- The page still looks finished with only a store name and one product.

## Few or bad photos

- The grid adapts to 1, 2, 3, 4, 5 and 6+ items. On desktop it never leaves an orphan alone
  on a row.
- A photo far from the slot's ratio uses `contain` on a common tray. Never crop the product.
- A photo narrower than `STORE_COVER_MIN_WIDTH` never opens the page.
- A product without a photo stays off the home. In the list, its name set as type takes the
  photo's place; never "Sem foto".
- No colour filters over photos.

## Scale

| Element | Desktop | Mobile |
| --- | --- | --- |
| Opening title (display themes go larger) | 46–64px | 33–40px |
| Section title | 28–40px | 24–30px |
| Product page title | 28–36px | 24–30px |
| Body | 16–18px | 16–18px |
| Card name | 15–17px | 15–17px |
| Space between sections | 72–112px | 48–72px |
| Side margin | 40–56px | 16–20px |
| Main button height | 48–58px | 48–58px |

No text under 13px.

## Themes

Each theme differs in composition: what opens the page, how products are laid out, how the
story appears. A change of font, radius and colour alone is not a theme. All themes show the
same data and the same trust information.

## Product page, in this order on mobile

Photo, name, summary, price, variants, production time, shipping by CEP, buy button,
purchase information, description, spec sheet, "Outros produtos da loja".

- Purchase information is one block right after the button: payment, shipping, right to
  withdraw and seller.
- Summary, spec sheet and other products disappear when empty.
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

Repeat with 1, 3, 5 and 12 products, with bad photos (small, very tall, very wide) and with
the optional fields empty. Demo screenshots use real photographs, never drawings.
