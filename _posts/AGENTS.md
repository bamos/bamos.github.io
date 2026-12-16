# Writing technical posts

This guide is intentionally uploaded to the public website repository.
Keep it focused on writing and maintaining the blog.

## Editorial pass

- Preserve Brandon's voice, including first person, contractions, and deliberate
  enthusiasm. Propose substantive rewrites before applying them. Limit edits
  to the approved scope. Reread the current draft just before editing and
  preserve concurrent changes.
- Lead with the reader's question and a concrete example. Introduce each
  optimization where the example runs into its cost. Explain what changes,
  what stays equivalent, and who pays for the tradeoff.
- Write for a technical reader outside the specialty. Keep articles and
  connecting words. Cut filler, repeated setup, generic conclusions, and
  sentences that merely announce the structure. Avoid semicolons in prose.
- Use commas after introductory phrases, even short ones that specify a rate
  or precision. Check captions, alt text, and expandable sections, too.
- Use short run-in headings for closely related cases. Integrate prior work
  beside the mechanism it explains. Give the method or researchers credit
  where the idea first appears.
- Use Google Scholar-style BibTeX keys (first author's surname, year, first
  title word) and abbreviated venues such as ICLR, NeurIPS, and EMNLP.
  Use `citet.html` when the authors are part of the sentence and `cite.html`
  for parenthetical citations.
- Edit the BibTeX entries in `_includes/bibliography/<post>.bib` between the
  Liquid raw tags. Keep each braced field on one line. Use `shortauthor` and
  `extrayear` for ambiguous names and years. Jekyll renders the links and the
  downloadable `data/<post>.bib` automatically.
- Define symbols once. Keep equations, pseudocode, figures, and captions in
  sync. Distinguish the objective, its estimator, and the gradient used for
  training. State what is held fixed when differentiating.
- Give equations stable, descriptive IDs. Use `{: #eq-kl .equation }` and
  `[equation](#eq-kl)` so the site numbers equations and references together.
- Check claims against primary sources. Keep locators and versions in the
  bibliography when useful. Distinguish estimates, measured results, and
  illustrative examples. Keep qualifications next to the affected claims.

## Figures and layout

- Prefer continuous prose and numbered sections. Use callouts and collapsed
  sections sparingly. Keep the main argument readable without opening panels.
- Keep figures close to the relevant text. Let a caption explain the takeaway
  instead of repeating every label. Export the diagram without slide titles,
  page numbers, or footers. Give dense figures a larger linked view and
  descriptive alt text.
- Use white backgrounds, dark labels, restrained fills and borders, and gray
  secondary text. In the Beam figures, keep the student blue, the teacher
  teal, and the trainer and loss amber.
- Preserve geometry across related figures. Align peer labels and padding.
  Keep dimension labels close to matrix edges and put individual row indices
  on the opposite side. Keep arrows clear of text and use equal-length
  vertical leaders for related annotations.
- Show which values are stored, sent, freed, or recomputed. Distinguish a
  logical tensor from an allocated buffer. Label axes, units, and assumptions.

## Review

- Use the site's existing Markdown, KaTeX, image and citation includes. Check
  citation keys, displayed names and years, and the actual destinations of
  links. Keep the post's citation before its references.
- Inspect a fresh Jekyll render at desktop and phone widths. Check math,
  citation rendering, code blocks, and figures at reading size and enlarged.
  Fix clipping and collisions by adjusting layout before reducing type size.
- Review both Letter and A4 print previews. Check typography, page breaks,
  figure and listing placement, and excessive whitespace.
- Compare against the pre-edit draft, including uncommitted work. Check for
  lost examples, qualifications, and attributions. Leave drafts unpublished
  and changes unstaged unless asked to publish or stage them.
