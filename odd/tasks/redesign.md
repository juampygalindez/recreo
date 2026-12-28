# Recreo: redesign of the phone app
Objective: a calm, modern phone app that a secondary-school teacher opens instead of a paper notebook.
Branch: `feat/redesign` (local, from `feat/product-apps`). Delivery: ask-on-risk. Tests: `pnpm test` (Vitest), `pnpm typecheck`.
Scope: `apps/mobile` and `packages/`. `apps/web` only has to keep compiling (product-apps L15).

## Specs
- S1. "me gusta la idea de que los colegios y alumnos se vean como dibujos pero siento que la app esta muy improlija. Diseño de botones feos". Drawings stay. One button family, one radius scale, no black outlines around controls, one main action per screen.
- S2. "no esta teniendo en cuenta lo importante que son los temas de la ultima clase, como va cada alumno, evaluaciones, tps". The class screen opens with the last class's topic and today's topic. Every student has a visible state (average, trend, what is missing). Assessments and TPs are told apart.
- S3. "El tema de la asistencia no siempre se usa para cada clase asi que deberia ser algo opcional." A switch per course. Off: no attendance view and no attendance reminder. On: it can be taken, and skipping a class is never a debt.
- S4. "Quiero que la app se sienta moderna y comoda a la vista, que no maree." Quiet ground, few colours at once, no dot screens, no saturated sea.
- S5. "mejora el diseño del mapa de los colegios y mejora los dibujos de los alumnos porque son feos, que no sean tan caricaturezcos, algo mas realista."
- S6. "agrega opciones de cargar datos por audio con un mini tutorial para que no sea tan tedioso, la carga rapida es lo que mas llama la atencion". Speak marks, topics, notes, absences, assessments and reminders; see what was understood; save all with one touch, undo with one touch.
- S7. "debe tener recordatorios sobre que a algun alumno le falta una nota, o esta muy mal, cosas asi que ayuden a los profesores."
- S8. "una mezcla entre organizacion delicada y carga rapida"; "una app que te salva el dia, dejar de tener anotado todo en un papel o en un bloc de notas."

Assumptions: attendance is off for a new course and on for one that already has rolls. A TP is an assessment with `kind: 'tp'`; old ones are told by their name. Speech is turned into text by the phone's own recognizer; nothing is recorded or kept by Recreo. Nothing is written from a voice note before the teacher sees it.

## Direction (pinned by the user's words in S1, S4, S5; no style roll)
- Thesis: the teacher's notebook that already knows which class is next. It refuses the comic-magazine look and the generic dashboard of number tiles.
- World: cool chalk-white ground, blackboard green for every action, the drawings as the only colourful thing on a screen. Course colours are muted and only identify a course.
- Drawings: soft editorial illustration. Real proportions, shading by planes, no ink outline, no dots.
- First viewport (Hoy): the class of the moment with its school drawn, what was seen last time, one main button and the microphone.
- Type: Asap (Omnibus-Type, Buenos Aires). H1 26, H2 19, body 16, small 14. Never below 13.

## Tasks
- [x] T1 shared contracts, palette, kit and frame (S1, S4), inline
- [x] T2 core: optional attendance, assessment kinds, student state, watch list, notices (S2, S3, S7), delegated, parallel with T3
- [x] T3 voice: parser in core, recognizer, sheet and tutorial in the app (S6), delegated, parallel with T2
- [x] T4 drawings: people, schools, map, classroom (S5), inline
- [x] T5 screens: Hoy, class, student (S2, S3, S7, S8), inline after T1
- [x] T6 screens: marks, courses and map, calendar, reports, account, forms, setup (S1, S4), delegated after T1
- [x] T7 check on the phone, review, DESIGN.md (all)
- [x] T8 dictation that understands the way a teacher talks (S6), inline

## Log
- L1 (2026-12-27) User: "quiero que rediseñes la app, me gusta la idea de que los colegios y alumnos se vean como dibujos pero siento que la app esta muy improlija. Diseño de botones feos, y no esta teniendo en cuenta lo importante que son los temas de la ultima clase, como va cada alumno, evaluaciones, tps. El tema de la asistencia no siempre se usa para cada clase asi que deberia ser algo opcional. Quiero que la app se sienta moderna y comoda a la vista, que no maree. Tambien mejora el diseño del mapa de los colegios y mejora los dibujos de los alumnos porque son feos, que no sean tan caricaturezcos, algo mas realista. Tambien agrega opciones de cargar datos por audio con un mini tutorial para que no sea tan tedioso, la carga rapida es lo que mas llama la atencion para que se use la app. Esta app debe ser una mezcla entre organizacion delicada y carga rapida, tambien debe tener recordatorios sobre que a algun alumno le falta una nota, o esta muy mal, cosas asi que ayuden a los profesores. Quiero que te metas en el papel de un profesor de secundaria en la argentina y lo pienses como una app que te salva el dia, dejar de tener anotado todo en un papel o en un bloc de notas. Trabaja con un equipo especializado de subagentes para que te ayuden"
- (2026-12-27) T1-T6 done. `pnpm test`: 151 passed (server included, local Postgres). Typecheck and Prettier clean in every package. Reviewed on captures at 390 and 340 px.
- (2026-12-27) A dictated absence in a course without attendance is saved as a note of the student ("Faltó a clase"): as a roll nobody would see it again. A note keeps the name of the assessment it mentions.
- (2026-12-27) The watch list runs after every change; its sort no longer compares by locale. A full year (9 courses, 2,500 marks): about 13 ms on the PC.
- (2026-12-27) New app icon, splash and accent, in line with the drawings.
- (2026-12-27) User: "usa mi celular para probar"
- Engram mirror pending: the tool call was refused in auto mode.
- (2026-12-27) User: "anduvo pero como al no ser una IA es dificil que entienda, mejora para que se entienda todo lo relacionado al dictado"
- (2026-12-27) T8: about 180 invented phrases tried as the recognizer gives them, without commas; 37 of them stay as tests. Worst defect found: "siete para Sofía y ocho para Bruno" gave Sofía the 8. New: marks said before the name, corrections, a mark for everyone who has none (never replaces one), "también", absent from an assessment, nicknames, homework, past days, things to do. The best of five hypotheses of the recognizer is kept. What is not understood is settled with one touch. Still rules, no AI.
- (2026-12-27) T8 on the phone: "Uma" arrives as "una", which left "no rindió" on the next student. A note now takes what was said before a name only when it clearly leads to it.
