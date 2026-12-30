# Recreo: seguimiento de los aprendizajes
Objective: cover what the fifteen points of the teacher's brief ask for and the phone app did not have, without losing the diary it already is.
Branch: `feat/seguimiento` (from `main`). Delivery: ask-on-risk. Tests: `pnpm test`, `pnpm typecheck`, `pnpm exec prettier --check .`; screens checked on the `medium_phone` emulator.
Scope: `apps/mobile`, `packages/core`, `apps/server`. `apps/web` only keeps compiling (product-apps L15). Look and words: DESIGN.md; UI copy in Spanish of Argentina.

## Specs
S1 to S15 are the points of the brief, verbatim.
- S1. "La aplicación debe funcionar como un asistente personal para el docente, que permita organizar en un único espacio la información de sus cursos y estudiantes, registrar el trabajo cotidiano, realizar el seguimiento de los aprendizajes y consultar los datos cuando sea necesario. Su objetivo principal es simplificar las tareas administrativas y pedagógicas, reducir el uso de libretas, hojas sueltas y planillas dispersas, y facilitar que el docente disponga de más tiempo para enseñar. Propuesta de valor: “Menos tiempo registrando. Más tiempo enseñando”."
- S2. "La aplicación debe ser rápida, clara e intuitiva. Las acciones más frecuentes —pasar asistencia, registrar si un estudiante trabajó, cargar una nota o escribir una observación— deberían poder realizarse en pocos pasos. Es conveniente evitar pantallas recargadas y ofrecer accesos directos a los cursos y registros que el docente utiliza habitualmente. Se recomienda que la pantalla principal muestre los cursos del docente, las próximas evaluaciones, recordatorios y un acceso rápido al registro de la clase del día. También sería útil que el sistema recuerde el último curso utilizado, sin registrar información en él hasta que el docente lo confirme."
- S3. "El seguimiento diario debe permitir marcar, por estudiante y por fecha, si trabajó satisfactoriamente (+), no trabajó (-), trabajó parcialmente (P), estuvo ausente (A) o tuvo ausencia justificada (J). Las categorías deben poder adaptarse a las necesidades de cada docente. La aplicación puede calcular automáticamente la cantidad de positivos, negativos y participaciones parciales, así como aplicar equivalencias configurables (por ejemplo, cinco positivos equivalen a un punto). Es importante que el docente pueda modificar esos criterios y que los registros negativos no descuenten automáticamente una calificación: deben funcionar como información para el seguimiento y la toma de decisiones pedagógicas."
- S4. "Una función innovadora sería permitir que el docente registre información mediante comandos hablados, por ejemplo: “Juan Pérez trabajó”, “María estuvo ausente”, “Pedro obtuvo un ocho” o “Tomás interrumpió la clase”. El sistema debería identificar el estudiante, el curso, la fecha, el tipo de registro y la sección correspondiente. También sería conveniente admitir varios registros en una misma instrucción. Antes de guardar, la aplicación debe mostrar una vista previa para que el docente confirme o corrija la información. Esta confirmación es especialmente importante cuando existen estudiantes con nombres similares, cuando el audio no se comprende bien o cuando la instrucción puede interpretarse de más de una manera."
- S5. "Para ahorrar tiempo, se recomienda permitir seleccionar varios estudiantes y asignarles una misma nota o registro en una sola acción. Por ejemplo, el docente podría seleccionar a quienes obtuvieron un ocho en una evaluación y cargar esa calificación una única vez para todo el grupo. Cada estudiante conservaría su registro individual."
- S6. "Cada estudiante debería contar con una ficha individual que reúna su información relevante: asistencia, trabajo diario, calificaciones, observaciones, contenidos alcanzados y pendientes, y seguimiento de EFI y PPI cuando corresponda. Se recomienda organizar la información también como una línea de tiempo. Así, el docente podría consultar de manera cronológica qué ocurrió con el estudiante: cuándo trabajó, cuándo estuvo ausente, qué nota obtuvo, qué actividad no entregó o cuándo logró un contenido que anteriormente estaba pendiente."
- S7. "La aplicación debería contar con un apartado específico para registrar los indicadores, contenidos o aspectos de EFI que el docente necesite seguir. Para cada estudiante se podría consignar el contenido, la fecha, el estado de cumplimiento y una observación. Cuando un contenido no se haya alcanzado, debe poder detallarse cuál es y qué aspecto necesita continuar trabajando. Sería útil disponer de búsquedas y resúmenes que permitan identificar, por ejemplo, qué estudiantes aún no lograron resolver ecuaciones o qué contenidos se encuentran pendientes en un curso. El historial debe reflejar los avances: un contenido que no se había alcanzado en marzo puede registrarse como logrado en abril, sin borrar el antecedente."
- S8. "Cuando corresponda, la ficha del estudiante debería permitir indicar que cuenta con un Proyecto Pedagógico Individual (PPI) y registrar objetivos, contenidos priorizados, adecuaciones y observaciones sobre sus avances y dificultades. El seguimiento de EFI debe poder vincularse con los objetivos y contenidos priorizados para ese estudiante. No se deben aplicar comparaciones automáticas con los criterios generales del curso cuando el proceso de evaluación se organiza a partir de objetivos individuales. La información y documentación vinculada al PPI requiere permisos de acceso restringidos y protección reforzada."
- S9. "La aplicación podría generar informes individuales y grupales que reúnan asistencia, participación, registros positivos y negativos, calificaciones, observaciones, contenidos pendientes y evolución. Estos informes podrían utilizarse como apoyo para reuniones con las familias, equipos directivos y espacios de seguimiento pedagógico. Los informes deben presentar datos concretos y descriptivos, evitando generar diagnósticos, etiquetas o juicios automáticos sobre los estudiantes. El docente debe poder revisar y editar el informe antes de compartirlo o exportarlo."
- S10. "Se recomienda incorporar un calendario donde el docente pueda registrar evaluaciones, entregas de trabajos prácticos, recuperatorios, reuniones, cierres de calificaciones y otras fechas importantes. Los recordatorios deberían poder asociarse a un curso o a una tarea personal y permitir configurar avisos anticipados."
- S11. "La aplicación debería permitir buscar información por estudiante, curso, fecha, contenido, calificación, tipo de evaluación, observación o estado de cumplimiento. Por ejemplo, el docente podría consultar todos los estudiantes que tienen pendiente un contenido determinado, revisar las notas de una evaluación o encontrar observaciones registradas durante un período."
- S12. "Podrían incorporarse estadísticas sencillas, como promedio del curso, cantidad de estudiantes aprobados y desaprobados, asistencia, entrega de trabajos prácticos, resultados por evaluación y contenidos que presentan mayores dificultades. Estas estadísticas deben servir como orientación para el análisis docente y no reemplazar su criterio profesional."
- S13. "Es importante que los registros puedan descargarse en formatos PDF y Excel. Se podrían exportar planillas de asistencia, calificaciones, seguimiento diario, informes individuales y listados de contenidos pendientes. Esto facilitaría el archivo, la impresión y el uso de la información en otros espacios de trabajo. En relación con CiDi u otros sistemas oficiales, conviene analizar primero qué mecanismos de integración o importación están habilitados y cuáles son sus requisitos. No se debería asumir que existe una conexión directa sin verificarla. Como primera alternativa, la exportación en formatos compatibles puede facilitar la transferencia de datos."
- S14. "Para que la herramienta sea útil en escuelas con conectividad limitada, se recomienda que permita registrar información sin Internet y sincronizar los cambios cuando se recupere la conexión. También debe contemplar copias de seguridad y mecanismos para recuperar la información ante una falla o pérdida del dispositivo. La aplicación debe proteger los datos personales de los estudiantes mediante inicio de sesión seguro, permisos por usuario, cifrado y registro de modificaciones. Cada docente debería acceder únicamente a sus cursos, salvo que exista una autorización institucional específica. Los datos relacionados con PPI y otra información sensible deben contar con controles de acceso adicionales."
- S15. "La herramienta no debería estar limitada a Matemática ni imponer una única lista de categorías para todas las materias. Cada docente debe poder crear sus propias categorías, contenidos, indicadores y tipos de evaluación según la asignatura y el nivel en el que trabaja. De esta manera, la aplicación podría utilizarse en Matemática, Lengua, Física y otras áreas."

Assumptions: the brief does not say what EFI stands for, so the app writes only "EFI". A justified absence is still an absence; it is counted and told apart. The equivalences are off until the teacher sets them. One PPI per student, not one per subject. Institutional access (S14) is not built: nobody but the teacher reads an account.

## What was there before (audit, 2026-12-30)
| Point | Before | Missing |
| --- | --- | --- |
| S1 | Yes | |
| S2 | Mostly | Next assessments and courses on the main page, last course used |
| S3 | Partly: notes of events and optional attendance | +, -, P and J by day, own categories, counts, equivalences |
| S4 | Yes, with a preview | "trabajó", "no trabajó", "a medias", justified |
| S5 | One touch per student | One mark or sign for a selection |
| S6 | Marks, notes, evolution | Attendance, daily work, contents, timeline |
| S7 | No | All |
| S8 | No | All |
| S9 | Editable drafts | Attendance, signs, contents; without judgements |
| S10 | Yes | Kinds of date, retakes, notice of an assessment, longer notices |
| S11 | Only by name | Filters |
| S12 | Average, passing, results by assessment | Attendance, hand-ins, contents |
| S13 | Marks, list and performance | Attendance, daily record, individual, contents |
| S14 | Offline, account, sync, isolation | Copy file, encryption of what is stored, record of changes, lock of the PPI |
| S15 | Subjects and assessments | Categories, contents, kinds of assessment |

## Tasks
- [x] T1 shared contract: tables, store, sync, server shapes, domain, example, routes (all), inline (7835af2, 4e91291)
- [x] T2 daily record, categories, justified absences and marks for a selection (S2, S3, S5, S15), delegated, parallel (3cd04bb)
- [x] T3 contents, EFI and PPI (S7, S8, S15), delegated, parallel (c4d80db)
- [x] T4 student card with timeline, and search with filters (S6, S11), delegated, parallel (d15ce17)
- [x] T5 reports, documents and statistics (S9, S12, S13), delegated, parallel (6791397)
- [x] T6 dictation of the daily record (S4), delegated, parallel (e32dbbe)
- [ ] T7 encryption, copy file and record of changes (S14), delegated, parallel
- [x] T8 calendar, kinds of assessment and main page (S2, S10, S15), delegated, parallel (5736bee)
- [ ] T9 seams, full suite, independent verification of T1 and T7, emulator pass, DESIGN.md and README (all), inline and one verifier

Risk of T1: items 1 and 3 (new synced tables and the shape of attendance). The server has to be deployed before the app: an older one refuses the new rows, which then stay on the phone.
Risk of T7: items 1 and 2 (the database of the phone is rewritten encrypted; keys on the phone and the server).

## Log
- L1 (2026-12-30) User: "Quiero que revises estos puntos de lo que se quiere que haga la aplicacion: [the fifteen points, S1 to S15] Y luego revises que cubre la aplicacion y que no. A las cosas que no cubre manda a subagentes a desarrollarla siempre manteniendo la sinergia de la app y haciendo las cosas prolijamente"
- (2026-12-30) Baseline: 235 tests, types clean. After T1: 242 tests, types clean.
- (2026-12-30) T2 to T8 run at the same time in one tree. Reason: parallel units, asked for by the user. Each has its own files; shared files have one owner.
- (2026-12-30) T2, T4, T5, T6 and T8 returned, read and committed. Tests of core and files: 311 passed; types of core and mobile clean. No screen seen yet.
- (2026-12-30) Corrected on review: a past day with two classes hid the absences of the second one (`turnOf`); undo in the daily record could take back an edited sign; "Juan no trabajó, Sofía sí" is a sign, not a note; `putDaily` is shared by touch and voice.
- (2026-12-30) Risk of T2, T6 and T8: item 6 for the screens (no UI tests; the emulator pass covers them). Risk of T4: none. Risk of T5: item 3 (`DOCS` and the drafts are also read by the web app, which has to be checked in T9).
- (2026-12-30) T3 returned, read and committed. The record of changes named the PPI outside its lock, and the card of whoever has one was told apart by a missing tag: both closed. Risk of T3: item 2 (restricted data), for the independent verifier. Known limit: no blocking of screenshots.
