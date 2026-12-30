# Recreo: a diary and the school break, the phone app again from zero
Objective: a modern, legible diary of quick shortcuts for secondary-school teachers, original and pleasant to live in.
Branch: `feat/quick-shortcuts` (from `feat/redesign`). Delivery: ask-on-risk. Tests: `pnpm test`, `pnpm typecheck`; screens checked on the `medium_phone` emulator.
Scope: `apps/mobile`, `packages/core`, the note shape in `apps/server`. `apps/web` only keeps compiling.

## Specs
- S1. "un diseño moderno, legible y comodo para una profesora que necesita ver lo importante a primera vista. No llenarla de informacion que no necesita."
- S2. "Una aplicacion de atajos rapidos para profesores de secundaria." "Estos acontecimientos deben poder registrarse en pocos segundos, seleccionando al alumno y el tipo de evento, agregando detalles únicamente cuando sea necesario." Events: comportamiento inadecuado, participó, punto extra, no entregó, calificación, dificultad.
- S3. "moderno y original, con lindas animaciones para que el profesor le encante vivir en la app"; "no crear una aplicacion generica con ia".
- S4. "cambia la ideologia del poroto, usa el estilo agenda para toda la app y algo relacionado al recreo" (L3). Statistics stay (L2). No bean, drawn or written; what teachers say aloud is still understood.
- S9. "le falta animaciones de pasar la hoja, eso estaria bueno. Tambien utilizar pocos colores, jerarquia visual, todo alineado y con aire, escala tipografica." (L4). Held in code: `Size` in `kit.tsx` admits five sizes; `THEME` has blue, red, ink and paper; `GUTTER` is the one line every page starts from.
- S10. "que el navbar sea flotante estilo apple" (L5), then "utiliza otro tipo de barra flotante" (L6): it floats, but it is not the Apple capsule with a separate button.
- S5. On opening: "Qué clases tiene durante el día. Qué tareas o actividades tiene pendientes. Qué información necesita registrar. Qué situaciones importantes ocurrieron en sus últimos encuentros. Qué alumnos requieren seguimiento."
- S6. "La navegación debe ser sencilla y consistente." One screen per course; any student reachable by name.
- S7. "antes de modificar información académica o personal, la IA deberá mostrar qué entendió y permitir que el profesor confirme o corrija los cambios." (already true of dictation; kept)
- S8. The student's card shows marks, observations, participation, extra points and how the year goes.
- S11. "que las cards y botones sean como stickers en las agendas. Ademas las hijas de agendas deben ser rayadas pero de forma delicada y suave"
- S12. "que sea estilo escrito a mano, pero obviamente entendible y con una letra hermosa"
Not in this work: answering questions in natural language ("¿Qué alumnos tuvieron más de tres observaciones negativas este mes?") with a language model. Statistics show the same counts.

## Tasks
- [x] T1 events as kinds of note, core and server (S2, S8), inline, 9415113
- [x] T2 fonts, colours, kit, frame, sheets, hopscotch, tally and motion (S1, S3, S4), inline, b329fc8 1c8aa0e
- [x] T3 agenda, quick log (S2, S4, S5), inline, 1c8aa0e
- [x] T4 course screen in one place, student card, marks (S6, S8), inline, 1c8aa0e
- [x] T5 statistics (S4), inline, 1c8aa0e
- [x] T6 courses with search, month, reports, account, setup, forms (S1, S6), inline, 1c8aa0e
- [x] T7 dictation (S3, S7), inline, 1c8aa0e
- [x] T9 page turn, few colours, type scale, one line, floating bar (S9, S10), inline
- [x] T10 the eight fixes of the design review (S9, S10), inline, 34b60e1
- [x] T11 ruled pages and stickers (S11), inline, 34b60e1
- [x] T12 handwritten type (S12), inline, cb5b693
- [x] T8 emulator pass, reviews, DESIGN.md

## Log
- L1 (2026-12-30) User: "Quiero que rediseñes la app desde cero con /impeccable:impeccable. Haz un diseño moderno, legible y comodo para una profesora que necesita ver lo importante a primera vista. No llenarla de informacion que no necesita. Una aplicacion de atajos rapidos para profesores de secundaria. [...] vos tenes que hacer que el diseno sea moderno y original, con lindas animaciones para que el profesor le encante vivir en la app. Busca ideas en internet para no crear una aplicacion generica con ia. Utiliza subagentes especializados". The product idea pasted with it is quoted in S2, S5, S6 and S7.
- L2 (2026-12-30) User, on the decision page: "me gusta este estilo, que sea estilo agenda, tambien con estadisticas" (card "Anotate un poroto").
- L3 (2026-12-30) User: "cambia la ideologia del poroto, usa el estilo agenda para toda la app y algo relacionado al recreo". Reopened T2 to T7: every screen is a bound, ruled sheet with dividers; the day is a hopscotch with the breaks between classes and a stone on the current one; participation is counted with pen strokes.
- Risk of T1: item 3 (sync contract). The new field is optional; the server has to be deployed before the app or it drops the field.
- L4 (2026-12-30) User: "me gusta el estilo agenda, le falta animaciones de pasar la hoja, eso estaria bueno. Tambien utilizar pocos colores, jerarquia visual, todo alineado y con aire, escala tipografica."
- L5 (2026-12-30) User: "que el navbar sea flotante estilo apple"
- L6 (2026-12-30) User, while the Apple capsule was on the emulator: "utiliza otro tipo de barra flotante". Now one blue piece with the page in use open as a white divider with its name, and the microphone inside.
- T9 evidence: 226 tests, types and format clean; page turn filmed on the emulator between days and between sections; every main screen seen in normal text, and agenda, course, marks, courses and statistics with text at 1.3, bigger density and no animations.
- Verification of T1 (independent, 2026-12-30): notes without a kind, old clients, bad values, undo and several students pass. One blocker, fixed: a denied sentence ("No se portó mal") was stored as the opposite kind; RED 6 cases, GREEN 235 tests. Confirmed for delivery: an old server silently drops the kind, so the server goes first.
- L7 (2026-12-30) Design review of T9: eight fixes, all applied. The new section falls over the page that was there, swipe works on the whole agenda, names always in the bar, one quick pad, shorter agenda, names of the trend out of the drawing, texts, large text.
- L8 (2026-12-30) User: "algo que me gustaria, que las cards y botones sean como stickers en las agendas. Ademas las hijas de agendas deben ser rayadas pero de forma delicada y suave"
- L9 (2026-12-30) User: "y la fuente que sea estilo escrito a mano, pero obviamente entendible y con una letra hermosa". Six fonts compared with the app's texts: Playpen Sans is the most legible with real bold weights. In Playwrite AR the capital A of "2° A" reads as a small one.
- T10 and T11 evidence: 235 tests, types and format clean; turns filmed between sections and from Clase to Notas; main screens seen in normal text, agenda and courses with text at 1.3 and bigger density.
- L10 (2026-12-30) User approved downloading Playpen Sans from the Google Fonts repository: "Sí, descargala".
- T12 evidence: 235 tests, types and format clean; Android build with the font installed on the emulator; every main screen seen in normal text, and the agenda at 360 dp with text at 1.3. Not checked: a real phone, iOS.
