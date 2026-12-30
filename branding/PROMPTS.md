# sanguine prompts

Give logos, icons and diagrams to a coding agent and ask for SVG: image models miscount grids and lattices, and here the counts are the idea. Give textures and illustrations to an image model.

## Image model: hero illustration

Attach [hero.png](art/hero.png) as a reference if the tool accepts images. Add text afterwards, never in the prompt.

```
Style: precise, flat, editorial scientific illustration, like a well-printed laboratory manual. Not photorealistic, not 3D, not glossy. The background is a single flat colour. One structure colour plus neutrals, and one red. Exactly one element in the whole image is red (#C20F25 on paper); red appears nowhere else. Leave the left 45% of the frame almost empty for text to be added later. Sharp edges, consistent line weights, no gradients.

A sheet of warm off-white paper (#F3EEE6). On the right, a large field of round marks drawn by hand in red chalk (#A8432D), arranged as a regular tilted lattice, about 12 degrees off horizontal. The chalk has dry grain and the paper tooth shows through. Towards the left the marks become smaller, paler and slightly scattered, as if the lattice were dissolving. One single mark near the centre right is solid deep red and sits visibly out of place, a short distance from an empty chalk outline where it should be; a thin line joins the two. Faint ruled construction lines. Mood: a Renaissance study sheet made by a mathematician.

Do not include: text, letters, numbers, logos, watermarks, blood drops, drips, splatter, gore, wounds, needles, hearts, skulls, vampires, medical crosses, shields, padlocks, glowing particles, people.

Format: 2:1 landscape, at least 2560 x 1280.
```

Reject a result with a second red element, a blood drop, readable text, or a shape that breaks this rule: draw a lattice for ML-KEM and ML-DSA, a hash tree for SLH-DSA and SHRINCS. Only one point is off its place.

## Coding agent: a new diagram or illustration

```
Read branding/AGENTS.md and branding/README.md. Draw <subject> for sanguine as a hand-written SVG in the style of branding/art/hero.svg. Base every shape on the real mechanism: name the source file or RFC section it comes from before you draw. Use only the colours in branding/tokens.json, with one red element: <what is live>. Text in the drawing uses JetBrains Mono. Render it on ink and on paper, look at both, and show me the renders.
```

## Coding agent: landing page

```
Build the landing page of sanguine from docs/rfcs/RFC-0020-site-docs-and-playground.md and branding/. The RFC wins on content, accessibility, security and dependencies; the kit wins on look. Copy the fonts and tokens from branding/, with no third-party requests. The hero is the project's real output, drawn in the kit's style: the lattice field, with the red point placed by a value from the compiled module. Only the red element moves, for under 600 ms, and not under prefers-reduced-motion. The warning about the project's limits is visible without scrolling. End with the specimen label, filled from real build values. Show screenshots at 390 and 1440 px wide.
```

## Coding agent: README header

```
On a new branch, put the lockup from branding/logo/ at the top of README.md with the <picture> snippet in branding/AGENTS.md, and the tagline under it. Keep every existing sentence and warning as it is. Add no badges, emoji or feature grid. Show the README rendered in light and dark mode.
```

## Coding agent: sound

```
Write a small Blood program that synthesizes this sound: eight soft chalk taps in time and a ninth one late. Mono, 48 kHz, under one second, peak at -6 dBFS, no samples. Use branding/sound/cue.wav as the reference. Compile it to WebAssembly and play it only after a click.
```
