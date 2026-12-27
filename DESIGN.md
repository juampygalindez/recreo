# Design: Recreo

A calm notebook for a teacher between two classes: the next thing to do on top, one touch or one sentence to write it down. Decisions below come from the built phone app. The colours live once in `packages/core/src/model.ts`; `apps/mobile/src/ui/kit.tsx` holds sizes and controls, and `apps/web/src/styles.css` repeats the colours for the web, which keeps its earlier layout.

- **Ground:** cool chalk `sea #f1f5f4` with white cards on it. Depth comes from that step in tone. No black outlines, no patterns, no shadows on cards.
- **Green:** blackboard `water #17614f` and its soft pair `waterSoft #dcece6` mean "touch here" or "this one is chosen", nothing else.
- **Warnings:** `warn #fbedc6` with `amber #7a5408` for what to keep an eye on; `red #b3372f` over `redSoft #fbe6e2` for at risk, errors and deleting. A word always goes with the colour.
- **Courses:** one muted colour each, shown as a small dot beside the name, the same everywhere.
- **Marks:** four steps, `n1` to `n4`, split at the school's pass mark. The number is always printed next to the colour.
- **Type:** Asap. H1 26, H2 19, body 16, secondary 14, never below 13. The phone's own text size is respected up to 1.5x.
- **Shape:** buttons 14, cards 18, fields 12. Everything touchable is 48 high, the main action 54.
- **Buttons:** filled, no border. One `pri` per screen; the rest are `plain` (soft green), `soft` (grey) or a `Link`.
- **Order of a class:** what was taught last time, today's topic, dictate or load marks, tests and assignments, how each student is doing. Attendance appears only in the courses that use it.
- **Voice:** the green microphone in the middle of the tab bar works from every main screen. It always shows what it understood before saving, what it would replace and what it did not understand. Three short steps teach it the first time.
- **Watch list:** says who, why and what to do, worst first. Three or more students with the same problem in one course become a single line.
- **Drawings:** `packages/drawings`, plain SVG paths, the same on both apps. Soft illustration with natural proportions, no ink line, light from the left, muted clothes. Looks are random by id, never inferred from the name. Names go below the desk, never over a face.
- **Map:** schools stand on blocks joined by white streets, with their courses beside them as buttons.
- **Motion:** 150 to 350 ms, only on state change. Off under reduced motion.
- **First day:** skippable steps (schools, courses, lists, timetable).
- **Management:** everything is created, edited and removed in Mis cursos. Deleting states what goes with it and can be undone.
