# Instructions for agents: sanguine branding

Read this before you create or change anything people see: a page, README header, diagram, image, slide, release note or terminal theme. [README.md](README.md) holds the full guidelines.

## In short

- Idea: the point that is off. Tagline: "Post-quantum cryptography, typed like blood."
- Default ground: paper. Structure colour: `#D9735A` on ink, `#A8432D` on paper. Live red: `#EC2239` on ink, `#C20F25` on paper.
- Fonts: Archivo for the name and headlines, JetBrains Mono for the rest of the interface and all data.
- What makes a drawing true here: draw a lattice for ML-KEM and ML-DSA, a hash tree for SLH-DSA and SHRINCS. Only one point is off its place.

## Rules

1. Use the files in this folder. Do not redraw, trace or regenerate the logo.
2. Take colours and fonts from [tokens.css](tokens.css). Do not add a colour.
3. One red element per composition, and it is the live one.
4. No blood drops, drips, gore, vampires, medical crosses, shields or padlocks. Also avoid: padlocks, shields, keys, atoms, "quantum" glow. SLH-DSA and SHRINCS are built from hash trees, not lattices: draw trees on pages about them.
5. Write the name in lowercase. Use short sentences and no superlatives.
6. Never remove, shorten or push down a warning. sanguine must not be used to protect real data, keys or funds, and makes no constant-time claim. Every page and image that promotes it keeps that warning nearby.
7. Publish a number only from a benchmark or proof report of the same commit.
8. The specification wins over this kit on content, accessibility, security and dependencies. For the site, read [the site RFC](../docs/rfcs/RFC-0020-site-docs-and-playground.md).
9. Self-host everything. No third-party fonts, scripts or images.

## Which file to use

| Need | File |
|---|---|
| README header | `logo/lockup-dark.svg` and `logo/lockup-light.svg` in a `<picture>` element |
| Browser tab | `icons/favicon.svg`, with `icons/favicon.ico` as fallback |
| Home screen | `icons/apple-touch-icon.png` |
| Avatar or package icon | `icons/icon-512.png` |
| Link preview, repository social preview | `social/card.png` |
| Slide or article image | `art/hero.png` |
| One-colour print or inline icon | `logo/mark-mono.svg` |
| Animated logo | `motion/mark-dark.svg` or `motion/mark-light.svg` |

README header:

```html
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="branding/logo/lockup-dark.svg">
  <img src="branding/logo/lockup-light.svg" alt="sanguine" height="64">
</picture>
```

## Before you finish

- Render the result on ink and on paper, and at the smallest size it will have. Look at it.
- Count the red elements: one.
- Check contrast: 4.5 for text, 3 for shapes.
- Check that it still makes sense in greyscale and with motion off.
- Ask whether the picture would suit a sibling project just as well. If so, start again from the idea.

## Ask the maintainer first

Changing the logo, the palette, the tagline or this folder; using the official Blood logo in any modified form; publishing anything outside this repository.
