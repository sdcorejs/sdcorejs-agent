# Public Websites and Landing Pages

Source/status: SDCoreJS-authored content/task heuristics. Existing approved
Next.js website features, content and assets remain the implementation scope.

### UX-WEB-PURPOSE - Structure around audience and content

- Applies: public websites, landing pages and mobile public content.
- Excludes: enterprise work surfaces; never use this as an unmatched portal fallback.
- Do: identify audience, page purpose, primary action and available evidence.
  Organize content so users can understand the offer, inspect relevant proof
  and act. A hero can help a landing page; it is not required for every page.
  Preserve existing brand/type/tokens for additions. Choose spacing and reading
  width for comprehension rather than importing back-office density.
- Avoid: invented testimonials/numbers, decorative section quotas, giant headings
  obscuring the useful content, or a mandatory Hero + Features + CTA recipe.
- Verify: information order with real content, meaningful heading/link structure,
  long translations, mobile reading and the route to the primary action.

### UX-WEB-ACTION - Make commitments clear and truthful

- Applies: approved CTAs, signup/contact flows and conversion improvements.
- Excludes: unapproved forms, tracking, analytics, CMS, pricing or integrations.
- Do: name what the action does, its relevant cost/commitment and the next state.
  Keep repeated CTAs consistent, contact/submit feedback truthful, and persistent
  banners/actions from covering content or focus. Use the smallest interaction
  needed; preserve actual server/client boundaries and performance constraints.
- Avoid: fake success on a form, coercive default choices, adding tracking from a
  design suggestion, or importing a font/icon/motion package to imitate upstream.
- Verify: each approved action's destination, submission/pending/error/success
  states, keyboard behavior, narrow-screen occlusion and actual integration result.

## Composable Sections, CTA Rules and Expressiveness

These notes apply the two rules above to the visual-library `blk-web-*` sections
and `web-page-*` templates.

- Sections: compose a page from the section library in content order and
  include a section only when real content exists for it. The `web-page-*`
  templates open with the site header and a hero and close with the footer; a
  page outside them needs no hero (UX-WEB-PURPOSE). Pricing, testimonials, team,
  FAQ and contact are optional sections, never quotas.
- Primary CTA: in a template with a hero, exactly one primary action in the
  hero, visible in the first viewport at desktop and mobile widths under every
  theme, marked `data-cta="primary"`. Repeat the same label later (CTA band,
  highlighted plan or form submit); never introduce a second competing primary.
  Header and secondary actions stay visually secondary.
- Links and buttons: navigation (CTAs, header, section and plan actions) is a
  link styled as a button; keep `<button>` for in-page actions and form
  submits. On narrow layouts the header links move into a native disclosure
  menu while one compact header action stays visible. Action labels stay on
  one line, so keep CTA, section, plan and submit labels to 24 characters and
  the header action to 20; strict rendering rejects longer labels and a
  preview marks them. On phones a plan comparison shows one card per plan
  instead of a sideways-scrolling table.
- Expressiveness: gradient, multi-accent and centered-hero treatments apply only
  when the theme enables them (`data-expressive` on the frame). Every page must
  read as finished without them; flags add emphasis, never structure or content.
  Text keeps the accent or text colour; extra hues mark only non-text elements
  that reach 3:1, and contrast is never relaxed for a flag.
- Media: render product and proof imagery as theme-drawn art with a text
  alternative until approved assets exist; never hot-link external images.
- Forms and states: the validation state flags every empty required field and
  its summary lists the same errors. While sending, the form is `aria-busy`
  and its submit stays focusable with `aria-disabled`. Previews draw no sent
  or failed state: the FE adds a confirmation with the next step and reply
  time, and on failure keeps the input, shows an error summary with retry and
  an alternate contact. On a store page only the product grid gives way to an
  empty or error panel, and that panel offers a way back into the shop.
- Header menu handoff: the native disclosure does not close itself on Escape
  or an outside click; the FE adds both and returns focus to the toggle.
