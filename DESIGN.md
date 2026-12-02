---
name: ทายภาพวาด (annotate-app)
description: A one-question-at-a-time research questionnaire on a white page, at survey-tool craft.
colors:
  accent: "#2563eb"
  accent-hover: "#1d4ed8"
  accent-ink: "#1e40af"
  accent-edge: "#bfdbfe"
  accent-edge-hover: "#93c5fd"
  accent-tint: "#eff6ff"
  accent-tint-hover: "#dbeafe"
  accent-disabled-text: "#7d9bd8"
  paper: "#ffffff"
  ink: "#111827"
  text: "#111827"
  muted: "#6b7280"
  border-strong: "#9ca3af"
  field: "#d1d5db"
  line: "#e5e7eb"
  hover: "#f9fafb"
  danger: "#dc2626"
  danger-ink: "#991b1b"
  danger-tint: "#fef2f2"
typography:
  display:
    fontFamily: "'Noto Sans Thai Variable', 'Leelawadee UI', 'Segoe UI', sans-serif"
    fontSize: "2.25rem"
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: "-0.01em"
  headline:
    fontFamily: "'Noto Sans Thai Variable', 'Leelawadee UI', 'Segoe UI', sans-serif"
    fontSize: "1.875rem"
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: "-0.01em"
  title:
    fontFamily: "'Noto Sans Thai Variable', 'Leelawadee UI', 'Segoe UI', sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.5
  body-lead:
    fontFamily: "'Noto Sans Thai Variable', 'Leelawadee UI', 'Segoe UI', sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: 1.5
  body:
    fontFamily: "'Noto Sans Thai Variable', 'Leelawadee UI', 'Segoe UI', sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  meta:
    fontFamily: "'Noto Sans Thai Variable', 'Leelawadee UI', 'Segoe UI', sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "'Noto Sans Thai Variable', 'Leelawadee UI', 'Segoe UI', sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: 1.5
  caption:
    fontFamily: "'Noto Sans Thai Variable', 'Leelawadee UI', 'Segoe UI', sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 600
    lineHeight: 1.5
rounded:
  hairline: "2px"
  xs: "4px"
  sm: "6px"
  control: "8px"
  frame: "12px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  section: "28px"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.paper}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "0 20px"
    height: "48px"
  button-primary-hover:
    backgroundColor: "{colors.accent-hover}"
    textColor: "{colors.paper}"
  button-primary-disabled:
    backgroundColor: "{colors.accent-tint}"
    textColor: "{colors.accent-disabled-text}"
  button-secondary:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.text}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "0 20px"
    height: "48px"
  button-secondary-hover:
    backgroundColor: "{colors.hover}"
  button-secondary-disabled:
    backgroundColor: "{colors.hover}"
    textColor: "{colors.border-strong}"
  button-small:
    rounded: "{rounded.control}"
    padding: "0 12px"
    height: "32px"
  field:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.text}"
    typography: "{typography.title}"
    rounded: "{rounded.control}"
    padding: "0 14px"
    height: "48px"
  choice:
    backgroundColor: "{colors.accent-tint}"
    textColor: "{colors.accent-ink}"
    typography: "{typography.title}"
    rounded: "{rounded.control}"
    padding: "0 16px 0 20px"
    height: "52px"
  choice-hover:
    backgroundColor: "{colors.accent-tint-hover}"
  choice-picked:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.paper}"
  tag:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.text}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "0 10px"
    height: "28px"
  drawing-frame:
    backgroundColor: "{colors.paper}"
    rounded: "{rounded.frame}"
  progress-bar:
    backgroundColor: "{colors.accent}"
    height: "4px"
---

# Design System: ทายภาพวาด (annotate-app)

## Overview

**Creative North Star: "The Quiet Questionnaire"**

The app is a research questionnaire built to the category standard of survey and form tools, at the craft level of Typeform, Tally and Qualtrics. One drawing and one question sit on a white page at a time. The question title carries the hierarchy, a muted description line sits under it, and the controls use the form-tool vocabulary: bordered fields, a solid blue primary button, and tinted choice rows that fill blue when picked. Nothing is themed or decorated. The participant's attention goes to the drawing and the one decision in front of them.

Density is calm and generous inside a narrow column. Participant screens use a centred 560–640px column under a slim right-aligned header; the organizer table widens to 800px. Depth comes from hairlines and quiet grey fills, never from shadows. The palette is Tailwind-family greys plus one blue, on a light theme only, because sessions run in a bright room on one shared laptop and every participant must see the same screen.

This build replaced an earlier look, which the user discarded: a centred rounded card with a soft shadow, pill badges and emoji. The app's working name never appears on screen, and no "·" middle-dot separator appears anywhere.

**Key Characteristics:**
- White page, one centred column, one question at a time.
- Question title (30px, semibold) with a muted description line under it.
- One accent, blue, kept for progress, the primary action, links, focus and selection.
- Drawings are black ink on white, identical for human and AI sources.
- Hairline borders and grey fills for structure; no cards or shadows on content.
- One authored motion: the choice confirmation and slide-up to the next question.

## Colors

A neutral grey scale on white with a single blue accent and a red held back for errors.

### Primary
- **Form Blue** (#2563eb): the progress bar fill, the 10-step reveal meter, the primary button, text links, the focus outline and field focus border, the caret, and a picked choice row. It is the only hue that carries meaning.
- **Pressed Blue** (#1d4ed8): primary button hover.
- **Choice Ink** (#1e40af): label text on an unpicked choice row.
- **Choice Edge** (#bfdbfe) and **Choice Wash** (#eff6ff): the border and fill of an unpicked choice row, the disabled primary button, and the text-selection highlight (edge).
- **Choice Hover Edge** (#93c5fd) and **Choice Hover Wash** (#dbeafe): a choice row under the pointer.
- **Muted Blue Label** (#7d9bd8): text of a disabled primary button.

### Neutral
- **Paper** (#ffffff): the page, the drawing frame, fields and secondary buttons.
- **Ink** (#111827): drawing strokes (read from `--ink` at runtime) and, at the same value, primary text and titles.
- **Slate Grey** (#6b7280): description lines, help text, placeholders, header meta, table headings.
- **Strong Border** (#9ca3af): field and secondary-button border on hover; text of a disabled secondary button.
- **Field Border** (#d1d5db): resting border of fields, secondary buttons and keycaps; scrollbar thumb.
- **Hairline** (#e5e7eb): frame and table borders, section rules, the progress track, the unfilled meter segments, the header separator.
- **Whisper Grey** (#f9fafb): secondary-button hover, table head and foot rows, the step counters and the "Full drawing" label.

### Error
- **Alert Red** (#dc2626): invalid field border and its 3px ring, error help text, the organizer's delete link.
- **Alert Ink** (#991b1b) on **Alert Wash** (#fef2f2): the plan-mismatch warning block.

### Named Rules
**The One Blue Rule.** Blue (#2563eb) is the only accent. It marks progress, the primary action, links, focus and selection, and nothing else. No second accent, no blue decoration.

**The Black Ink Rule.** Every drawing is stroked in Ink (#111827, from `--ink`) on Paper, at the same stroke width (4.5px at a 400px canvas, 28px padding), for human and AI sources alike. Never tint, colour-code or restyle a drawing by its source.

**The Bright Room Rule.** Light theme only, by design (`color-scheme: light`): a bright room and one shared laptop. Do not add a dark mode.

## Typography

**Body Font:** Noto Sans Thai Variable, self-hosted via `@fontsource-variable/noto-sans-thai` (with Leelawadee UI, Segoe UI, sans-serif)

**Character:** One humanist sans family for everything, Thai and Latin alike. Hierarchy comes from size and a single semibold weight (600), not from a second typeface.

### Hierarchy
- **Display** (600, 2.25rem, 1.3, -0.01em): the welcome title on the login screen only.
- **Headline** (600, 1.875rem, 1.3, -0.01em, balanced wrap; 1.5rem under 520px): the question title on every trial, the done screen and the organizer page.
- **Title** (600 for choices, 400 for typed text; 1.125rem): choice-row labels and the text typed in fields. The participant-number field goes to 1.25rem, centred.
- **Body Lead** (400, 1.0625rem, max 60ch): the login lead and the done-screen description.
- **Body** (400, 1rem, 1.5): running text, rule lists (1.6 line height) and button labels (600).
- **Meta** (400, 0.9375rem): the header counter and participant line, the reveal percentage, table cells.
- **Label** (600, 0.875rem): the word-type tag. Help lines use the same size at 400, or 500 in red when they report an error.
- **Caption** (600, 0.8125rem): table column headings, the step counters, the "Full drawing" label (400).

### Named Rules
**The Title Carries It Rule.** Each screen has one large title and a muted description line directly beneath it (8px gap). Nothing sits above the title: no eyebrow, no kicker, no app name.

**The Tabular Numbers Rule.** Counters, percentages, participant numbers and table figures use tabular numerals, with the live value in semibold Ink and its frame in Slate Grey ("**12** / 60").

## Layout

Participant screens are a single centred column: 640px for trials and the done screen, 560px for login. The organizer table at `#admin` widens to 800px. The page has 16px side gutters (8px top, 24px bottom). A fixed 4px progress bar sits flush across the top of the viewport during a session; under it a 60px header holds right-aligned meta (counter, a 1×16px hairline separator, participant number, the switch-user link) with 12px gaps.

Vertical rhythm inside the column steps through 8px (title to description, field to help), 16px (between control rows), 20px (description to drawing frame) and 28–36px (section breaks, drawn as a hairline rule with 24–28px above the content that follows). Top margins scale with viewport height via `clamp()` so short laptop screens stay tight.

The trial's drawing frame is `min(clamp(240px, 100dvh - 380px, 420px), 100vw - 32px)` tall, so it shrinks with the viewport and is never taller than it is wide on a phone. Under 520px the title drops to 1.5rem and the "Show more" button takes a full row.

### Named Rules
**The No-Scroll First Viewport Rule.** At 1280×720 the whole trial (progress bar, header, title, description, drawing frame, reveal row and answer row) fits without scrolling. Any addition to the trial screen must hold this.

## Elevation & Depth

The system is flat. Depth is carried by 1px hairlines (#e5e7eb), grey fills (#f9fafb) for table heads and small labels, and the blue wash of choice rows. The only `box-shadow` in the build is the 3px focus ring on fields (blue at 18%, or red at 14% when invalid). That ring is a state indicator, not elevation.

### Named Rules
**The Flat Page Rule.** No cards around content and no shadows on content. The drawing frame and the organizer table are outlined with a hairline and sit directly on the page.

## Shapes

Gently rounded and consistent. Interactive controls (buttons, fields, choice rows, the warning block) share an 8px radius. Containers that hold content (the drawing frame, the organizer table) use 12px. Small inline pieces step down: the word-type tag 6px, keycaps and the "Full drawing" label 4px, the meter segments 2px. The login step counters are 24px circles. Nothing is pill-shaped.

## Components

### Buttons
Solid, quiet and form-tool standard.
- **Shape:** 8px radius, 48px tall, 20px side padding, 1rem semibold label, no wrapping.
- **Primary:** Form Blue fill and border, white label. One per screen.
- **Hover / Focus:** hover darkens to Pressed Blue; colour changes take 120ms. Keyboard focus is a 2px Form Blue outline at 2px offset.
- **Disabled primary:** keeps a muted blue identity (Choice Wash fill, Choice Edge border, Muted Blue Label text), so an empty screen still shows where the action will be.
- **Secondary:** Paper fill, Field Border, Ink label; hover goes to Whisper Grey with Strong Border. Disabled is Whisper Grey with a Hairline border and Strong Border text. The trial's "Show more +10%" is a 40px-tall secondary.
- **Small:** 32px tall, 12px padding, 0.875rem (the per-participant CSV button in the organizer table).
- **Text link:** Form Blue, weight 500, no underline until hover (3px offset). The red variant is for the organizer's delete action.

### Chips
- **Word-type tag:** 28px tall, 6px radius, Hairline border, no fill. The English word type (Noun, Verb or Adjective) in semibold Ink. It is the only chip. It sits at the start of the description line, after a muted "Word type:" label; nothing else is ever on that line (no guesses and no right/wrong status).

### Cards / Containers
- **Drawing frame:** Paper fill, 1px Hairline border, 12px radius, clipping its contents, with the square 400px canvas centred inside. After the guess, a small "Full drawing" label (Whisper Grey fill, Hairline border, 4px radius) sits 12px in from the top-left corner.
- **Organizer table:** a 12px-radius hairline wrapper that scrolls horizontally. 12×16px cells, Hairline row rules, Whisper Grey head and foot rows, numbers right-aligned.
- **Shadow Strategy:** none (see Elevation & Depth).

### Inputs / Fields
- **Style:** 48px tall, 1px Field Border, 8px radius, Paper fill, 1.125rem text, 14px padding, Slate Grey placeholder. Hover raises the border to Strong Border.
- **Focus:** Form Blue border plus a 3px blue ring at 18% opacity.
- **Error:** Alert Red border with a 3px red ring at 14%. The help line under the field turns red at weight 500 and is announced. The help line keeps a reserved 1.5em height so errors never shift the layout.
- **Help line:** 0.875rem Slate Grey under the field, with keycap hints ("Press Enter to submit"). After a wrong guess it says what happens next ("Here’s 10% more. Try again."), in the same Slate Grey; the missed word is not repeated there. Keycaps are 20px tall, Field Border, 4px radius, 0.75rem semibold Slate Grey.

### Navigation
- **Progress bar:** a 4px Hairline track fixed at the top edge with a Form Blue fill that scales from the left (400ms ease-out). It appears only during a session.
- **Header:** 60px, right-aligned, 0.9375rem Slate Grey, values in semibold Ink, items separated by gaps and a 1px hairline rule rather than glyphs. It shows the counter, participant number and switch-user link, and never the app name. The organizer page shows only "Organizer".

### Reveal meter (signature)
Ten 14×6px segments with 3px gaps and a 2px radius. Filled segments are Form Blue and empty ones are Hairline. It sits beside "Showing **40%**" and the secondary "Show more +10%" button. Stroke reveal on the canvas runs at constant pen speed (linear, 380ms per 10%, capped at 1400ms) so pacing never hints at the source.

### Choice rows (signature)
Full-width stacked rows, 52px tall, 8px apart, label left and a check slot right, as in a form tool's choice list. At rest each row has a Choice Wash fill, a Choice Edge border and Choice Ink text at 1.125rem semibold. Hover deepens the wash. When a row is picked it fills Form Blue with a white label and an inline SVG check that scales in (250ms ease-out), the other row dims to 45% opacity, and both lock.

**The One Confirmation Rule.** The interface has one authored motion. The picked choice holds for 280ms, then the next question slides up 16px into place over 240ms on an exponential ease-out (`cubic-bezier(0.16, 1, 0.3, 1)`). Under `prefers-reduced-motion` both the hold and the slide are instant. Everything else is a state transition: 120ms colour changes, the 200ms dim, the 250ms check, and the 400ms progress fill.

## Do's and Don'ts

### Do:
- **Do** keep every drawing Ink (#111827, via `--ink`) on Paper, with the same stroke for human and AI sources.
- **Do** reserve Form Blue (#2563eb) for progress, the primary action, links, focus and selection.
- **Do** keep a disabled primary button in muted blue (#eff6ff fill, #bfdbfe border, #7d9bd8 text) rather than grey.
- **Do** lead every screen with one 1.875rem semibold title and a Slate Grey description line under it.
- **Do** separate header items and inline facts with spacing, line breaks, separate elements or a 1px hairline rule.
- **Do** check that the trial fits a 1280×720 viewport without scrolling after any change to it.
- **Do** use the 280ms hold plus 240ms expo-out slide for choice confirmation only, and make both instant under reduced motion.

### Don't:
- **Don't** add a dark theme. The app is light only, by design.
- **Don't** put content in a card or give content a shadow; the only shadow is the field focus ring.
- **Don't** show the app's working name anywhere on screen: no header brand and no welcome title.
- **Don't** use "·" middle-dot separators anywhere in the interface.
- **Don't** bring back the discarded look: a centred rounded card with soft shadow, pill badges, or emoji.
- **Don't** introduce a second accent colour or use blue as decoration.
- **Don't** add eyebrows or kickers above titles.
- **Don't** add motion beyond the choice confirmation and the existing state transitions: no page transitions, entrance flourishes or eased stroke reveals.
