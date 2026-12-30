# sanguine branding kit

![Post-quantum cryptography, typed like blood.](social/card.png)

A post-quantum cryptography library in pure Blood, with a Lean 4 specification. This folder holds its visual identity: guidelines (this file), [instructions for coding agents](AGENTS.md), [prompts](PROMPTS.md) and the assets.

## The idea: the point that is off

ML-KEM and ML-DSA rest on lattice problems, where a secret hides behind small errors. In blood typing, the stage of agglutination where red cells visibly clump is [called lattice formation](https://pie.med.utoronto.ca/learnserology/LearnSerology_content/LS1_Serological_endpoints_Agglutination_Stage_2.html). The same word names the cryptography and the blood test, so the lattice is the logo. "Sanguine" is also the red chalk of Renaissance drawings, which gives the kit its material.

## The family

sanguine is one of five sibling projects: sanguine, bloodline, bloodtorch, hemoterm and hematome. The Blood language owns the red drop, so the siblings are the laboratory: each shows something you learn from blood once it has been drawn. They share five rules.

1. **No drops.** No drips, splatter, fangs, hearts, needles or gore either. The drop means the language. It appears only as the official Blood logo, unmodified, in a "written in Blood" credit.
2. **Red is what is live.** One red thing per composition. Never use red for decoration, backgrounds or body text.
3. **Structure wears the tube colour.** Laboratories colour-code tube caps by what is inside. Each project has one, and it colours everything that is neither red nor neutral.
4. **The picture must be true.** Every shape comes from the real mechanism. If a drawing would suit a sibling just as well, reject it.
5. **Say the limits at the same volume.** No "unbreakable", no "provably safe".

## Logo

A tilted 3 x 3 lattice joined by thin lines. Eight nodes sit in place. The ninth, in red, has slipped into a neighbouring cell, and its corner stays empty.

| File | Use |
|---|---|
| [mark-dark.svg](logo/mark-dark.svg), [mark-light.svg](logo/mark-light.svg) | The mark on ink and on paper |
| [mark-mono.svg](logo/mark-mono.svg) | One colour, taken from `currentColor` |
| [lockup-dark.svg](logo/lockup-dark.svg), [lockup-light.svg](logo/lockup-light.svg), [lockup-mono.svg](logo/lockup-mono.svg) | Mark and name; the name is stored as paths |

- `dark` files go on dark backgrounds and `light` files on light ones.
- Keep clear space of a quarter of the mark's height on every side.
- Use the full mark from 24 px up. Below that, use the [favicon](icons/favicon.svg): four nodes without lines; the fourth is red and displaced.
- Do not recolour, rotate, outline, add effects, or change the number of elements.
- The name is always lowercase, also at the start of a sentence.

## Colour

| Role | On ink | On paper | Contrast on ink / paper |
|---|---|---|---|
| Ground | `#090909` (ink) | `#F3EEE6` (paper) | |
| Text | `#F3EEE6` | `#090909` | 17.2 / 17.2 |
| Structure: red chalk | `#D9735A` | `#A8432D` | 6.2 / 5.2 |
| Live red | `#EC2239` | `#C20F25` | 4.6 / 5.4 |

A plain red laboratory tube has no additive, as sanguine has no unsafe code and no foreign bindings. The default ground is **paper**. Every text pair passes WCAG AA (4.5). Colour is never the only signal: the live element also differs in position, shape or fill.

[tokens.css](tokens.css) and [tokens.json](tokens.json) hold these values.

## Type

- **Archivo** for the name and headlines: weight 700, width 112%, tracking -2%.
- **JetBrains Mono** for labels, captions, code and numbers.

Both are in `fonts/` (Latin subset) under the SIL Open Font License; keep the licence files next to them.

## Art direction

The default ground is paper. Red chalk with visible grain, ruled construction lines, Renaissance study sheets, blood-typing cards. It should look drawn by hand, not displayed on a screen.

**Avoid:** padlocks, shields, keys, atoms, "quantum" glow. SLH-DSA and SHRINCS are built from hash trees, not lattices: draw trees on pages about them. Also avoid the red cross, red crescent and red crystal, which are protected emblems, and glossy 3D red cells.

[hero.png](art/hero.png) is the main drawing without text, at 2560 x 1280, with [its SVG source](art/hero.svg). [card.png](social/card.png) is the 1280 x 640 social card.

## Voice

Short declarative sentences. Name the mechanism, then the limit. At most one blood pun per page, never explained.

> Post-quantum cryptography, typed like blood.

- No additives: no unsafe code, no foreign bindings.
- For study and testing. Do not protect real data with it.

**Limit to state:** sanguine must not be used to protect real data, keys or funds, and makes no constant-time claim. Every page and image that promotes it keeps that warning nearby.

These lines describe what version 0.1 is meant to do. Before publishing one, check it against the current state of the project.

## Motion and sound

- **Motion:** the red point moves towards its place and settles short of it. One movement, under 600 ms, only the red element, off under `prefers-reduced-motion`. See [mark-dark.svg](motion/mark-dark.svg) and [mark-light.svg](motion/mark-light.svg).
- **Sound:** eight soft chalk taps in time and a ninth one late. [cue.wav](sound/cue.wav) is mono, 48 kHz and under a second. Play it only after a click.

## Specimen label

The shared signature for site footers and release images: a thin ruled box in JetBrains Mono, like the label on a tube. Every field is a real value from the build.

```
SPECIMEN   sanguine <version>
DRAWN      <commit>   <date>
TOOLCHAIN  blood <version>
STATUS     <status from the README>
```
