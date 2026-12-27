# Product

<!-- impeccable:product-schema 1 -->

## Platform

adaptive: a web app for the computer and a native app for the phone (Android built and tested; iOS shares the code and has not been built)

## Stack
TypeScript monorepo: React on the web, Expo / React Native on the phone, Hono and Postgres behind them, one shared domain and one shared set of drawings. See README.md. `prototype/` keeps the first static version.

## Users
Secondary-school teachers in Argentina who often teach in several schools. Source: testimony of one working teacher. They use a phone between classes and a computer when marking at home.

## Product Purpose
Cut the time spent entering sections, finding courses and loading marks one student at a time. Success = fewest possible taps for daily work.

## Positioning
The app opens on what the teacher has to do now, across all schools, and marks are written straight into one sheet.

## Capabilities and Constraints
Requested: schools/courses/subjects in one panel; spreadsheet entry (Enter/Tab, paste, Excel import); autosave with visible state; draft then confirm; error detection (missing mark, out of scale, wrong period, missing data); student history; PDF/Excel documents; course statistics; teaching calendar with reminders; offline with later sync; writing assistant for reports. What was taught in the last class, tests and assignments (TP) and how each student is doing come first in every class. Notices name students who miss a mark, are failing or dropped. Marks, topics, notes, tests and reminders can be dictated on the phone, with a review before saving. Full create/edit/delete of schools, courses and students; students loaded from any spreadsheet, a pasted list or a photo (read by Claude on the server when it has a key; the prototype simulates it); a first run that starts empty.
Assumptions (inferred, not confirmed): scale 1-10, pass at 7, two four-month terms plus TEA/TEP/TED preliminary valuation (Buenos Aires province). Attendance is optional per course: off in a new one, on where rolls already exist.

## Evidence on Hand
No real data. Schools, students and marks in the example and in the prototype are synthetic and labelled as such.

## Product Principles
- The next task is always one tap away.
- Never lose work; always say where it is.
- Warn before confirming, never block typing.
- The assistant drafts, the teacher decides.
