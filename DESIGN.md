# Design: Recreo

Schools on a green meadow under a celeste sky. Decisions below come from the built code. The colours live once in `packages/core/src/model.ts` and both apps read them; `apps/web/src/styles.css` and `apps/mobile/src/ui/kit.tsx` hold each platform's sizes.

- **Shell:** celeste sea `--mar #a6dbea`, italic sea lettering in `--agua #0d5270`. Work areas are white.
- **Ink:** `--tinta #15233b` for text and primary buttons. Red `--rojo #c02536` only for errors and closing dates.
- **Provinces:** one colour per course, always as a pair: flat fill `--f` plus darker inner band `--b` (`.c-rosa`, `.c-amarillo`, `.c-verde`, `.c-naranja`, `.c-lila`, `.c-coral`, `.c-menta`, `.c-arena`). The same pair marks the course everywhere.
- **Marks:** four steps, `--n1` to `--n4`, split at the school's pass mark. The number is always printed next to the colour.
- **Type:** Asap, one family; condensed widths for labels inside maps and tight tables. H1 30px, H2 19px, body 16px, never below 13px.
- **Signature move:** a small 3D world (`packages/world`, Three.js, the same on both apps). Each school is a building standing on one continuous meadow, joined by dirt paths; walking in shows the class as little people at their desks. One touch empties the desk of an absent student, a second one marks late. In marks view the clothes take the mark colour. Names are HTML cards under each desk and must never cover a face. Looks are random by id, never inferred from the name. Without WebGL the same names stay as a plain list.
- **Controls:** standard web controls, 8px radius, 1.5px ink outline. 40px high on web, 44px or more on mobile.
- **Phone app:** native controls and navigation, sheets that rise from below, the system's own date pickers and share menu. The grid becomes a list with a docked 1-10 keypad that moves to the next student by itself.
- **Motion:** 150-350ms, only on state change. Off under reduced motion.
- **First day:** four skippable steps (schools, courses, lists, timetable) beside a map where each new course appears as a region.
- **Management:** everything is created, edited and removed in Mis cursos. Deleting states what goes with it and can be undone.
