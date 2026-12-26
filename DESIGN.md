# Design: Recreo

An Argentine comic magazine: schools on a green meadow under a celeste sky, in ink and dot screens. Decisions below come from the built code. The colours live once in `packages/core/src/model.ts` and both apps read them; `apps/web/src/styles.css` and `apps/mobile/src/ui/kit.tsx` hold each platform's sizes.

- **Shell:** celeste sea `--mar #a6dbea`, italic sea lettering in `--agua #0d5270`. Work areas are white.
- **Ink:** `--tinta #15233b` for text and primary buttons. Red `--rojo #c02536` only for errors and closing dates.
- **Provinces:** one colour per course, always as a pair: flat fill `--f` plus darker inner band `--b` (`.c-rosa`, `.c-amarillo`, `.c-verde`, `.c-naranja`, `.c-lila`, `.c-coral`, `.c-menta`, `.c-arena`). The same pair marks the course everywhere.
- **Marks:** four steps, `--n1` to `--n4`, split at the school's pass mark. The number is always printed next to the colour.
- **Type:** Asap, one family; condensed widths for labels inside maps and tight tables. H1 30px, H2 19px, body 16px, never below 13px.
- **Signature move:** panels drawn like an Argentine comic magazine (`packages/drawings`, plain SVG paths, the same on both apps). Even ink line, flat colours, a printed dot screen for every shadow, big noses. Each school is a building on one meadow joined by a dirt road; walking in, with a "¡RIIING!", shows the class at their desks. One touch leaves the chair of an absent student empty, a second one brings them back sweating with a clock. In marks view the clothes take the mark colour. Characters are original: never draw a known one. Looks are random by id, never inferred from the name.
- **Lettering in panels:** real text over the drawing. Names go in white signs with an ink border, speech in a balloon with a tail. A sign never covers a face.
- **Controls:** standard web controls, 8px radius, 1.5px ink outline. 40px high on web, 44px or more on mobile.
- **Phone app:** native controls and navigation, sheets that rise from below, the system's own date pickers and share menu. The grid becomes a list with a docked 1-10 keypad that moves to the next student by itself.
- **Motion:** 150-350ms, only on state change. Off under reduced motion.
- **First day:** four skippable steps (schools, courses, lists, timetable) beside a map where each new course appears as a region.
- **Management:** everything is created, edited and removed in Mis cursos. Deleting states what goes with it and can be undone.
