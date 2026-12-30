# Design: Recreo

The phone app is a school diary. The cover is blue, the page is bound with a wire and has a red margin, and the day is a hopscotch: each class a square, each break the two small ones between. What matters now is on top, one touch or one sentence away. The web app keeps its earlier look and the colours in `packages/core/src/model.ts`; everything below is the phone, in `apps/mobile/src/ui`.

- **Colour:** two pens on white paper, in `theme.ts`. Blue `#2342a6` is the cover, what is touched and what is chosen; `blueSoft` is a fill, never a text. Red `#c93623` is only what needs a look (at risk, below the pass mark, conduct, errors, deleting), recording, and the margin. Everything else is ink `#171a2c`, grey ink `#545a73` and pale blue ground. A word or a number always goes with the red.
- **Courses:** the colour the teacher picks is a dot (`Swatch`, `CourseTile`), never a background.
- **Marks:** four steps, `n1` to `n4`: red tints below the school's pass mark, blue ones from it on. The number is always printed.
- **Type:** Archivo. Five sizes, and `Size` in `kit.tsx` admits no other: 14 beside, 16 to read, 20 heads a part, 30 heads a page, 56 for the one figure that matters. Expanded for figures and page titles, condensed only where a name has to fit. The phone's own text size is respected up to 1.5x.
- **One line:** the cover and the sheet start at `GUTTER` (40, past the wire and the margin) and end at `SIDE` (20). Lists rule from the margin to the edge, with their text on that same line. Nothing is boxed inside the sheet.
- **Air:** 4, 8, 12, 16, 24, 32. Parts of a page are 32 apart; what belongs together, 8 to 16.
- **Shape:** buttons, fields and tiles 14. Everything touchable is 48 high, the main action 54. No shadows but the one of the bar and of a page in the air.
- **Buttons:** one `pri` (blue) per screen; the rest are `plain` (soft blue), `soft` (ground) or a `Link`.
- **Bar:** floats over the page as one blue piece. The section in use is open as a white divider that says its name, the others are their drawing, and the microphone is inside, at the end. Only the main pages have it; they leave room under their last line.
- **Dividers:** days, parts of a course and courses in the statistics are the dividers of the diary, joined to the sheet they open.
- **Turning the page:** `Paper` turns the sheet over the wire when its `leaf` changes: going on, the old one lifts; going back, the earlier one falls. Going to another section, the cover stays and its sheet falls. 620 ms. It is the one big movement; the rest is 150 to 380 ms and only on a change of state.
- **Break:** `recess.tsx` has the hopscotch, the stone that hops to the class in progress and the strokes that count participation. They say something true about the day; they are not decoration.
- **Reduced motion:** nothing turns, hops or slides; the page changes.
- **Order of a class:** what was taught last time, today's topic, dictate or load marks, tests and assignments, how each student is doing. Attendance appears only in the courses that use it.
- **Voice:** the microphone in the bar works from every main page, blue at rest and red while it listens. It always shows what it understood before saving, what it would replace and what it did not understand. Three short steps teach it the first time.
- **Watch list:** says who, why and what to do, worst first. Three or more students with the same problem in one course become a single line.
- **Drawings:** `packages/drawings`, plain SVG paths, the same on both apps. Soft illustration with natural proportions, no ink line, light from the left, muted clothes. Looks are random by id, never inferred from the name. Names go below the desk, never over a face.
- **First day:** skippable steps (schools, courses, lists, timetable).
- **Management:** everything is created, edited and removed in Mis cursos. Deleting states what goes with it and can be undone.
