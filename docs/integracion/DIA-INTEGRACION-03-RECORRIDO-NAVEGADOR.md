# DC-DIA-INTEGRACION-03 · Recorrido real en navegador (Frontend ↔ Backend narrativo)

Fecha: 2026-11-30. Entorno QA aislado `prisaly-narrativa-qa` en `http://localhost:18375` (nginx → Backend). No es dc105 ni Staging.

| Pieza | Versión |
|---|---|
| Backend | `feature/esquema-integral-m3-m5` (código de `dd8324c`; imagen `prisaly-alineacion-backend:fa02-local`), contrato `bd0052-v013-integral-dc92-sim`, V025/V026 |
| Frontend | `feature/dialogos-dinamicos-integrados` `550245c`, perfil Angular `dc106-qa`, imagen `prisaly-alineacion-frontend:550245c…` |
| Override local del QA | `compose.integracion.yaml` en la carpeta de despliegue: `CORS_ORIGINS` y `PRISALY_QA_ACCESO_RAPIDO_ORIGEN` incluyen 18375. No forma parte de los repositorios. |

Cuentas y datos sintéticos del QA (acceso rápido «Docente QA» y «Estudiante QA» = `estudiante.demo@prisaly.test`). Sin mocks: todas las respuestas son del Backend.

## Docente (Case Builder)

El caso académico «Caso integrado DIA-03: lesión en urgencias» (`0f7047e5-…`) se preparó por la API oficial (escenario, pregunta, dos opciones, rúbrica, publicación) y se **recuperó** en la interfaz.

| # | Acción en la interfaz | Resultado |
|---|---|---|
| 1 | «Diseñar el caso en la ciudad 3D» | Carga real: «Caso sin diseño 3D» (`GET …/narrativa` 200, borrador y publicado nulos) |
| 2 | Edificio Hospital + puesto Médico; nombre «Dra. Valeria Rivas», rol «Médica de urgencias», diálogo con dos intervenciones | Etapas 1–6 completas |
| 3 | «Guardar en el caso» | `PUT …/narrativa` 200 → «Guardado · versión 1 · sin publicar», huella `8bb2b5661c29…` |
| 4 | Recargar la página y reabrir el constructor | Nombre, rol y diálogo idénticos (recuperados del servidor) |
| 5 | «Publicar guion para los estudiantes» | `POST …/narrativa/publicar` 200 → «Publicado · versión 1»; el editor sigue mostrando el guion (M3 devuelve `borrador: null`) |
| 6 | «Sesiones» → programar «Sesión integrada DIA-03» | Sesión `ab5744f5-…` «Sin iniciar» |
| 7 | «Convocatorias» → convocar a dos estudiantes sintéticos | «Estudiante convocado y verificado en el servidor» |
| 8 | Editar el rol y guardar con la sesión ya programada | `409 CONTENIDO_BLOQUEADO`: «El caso ya tiene una sesión programada: el guion quedó bloqueado…» |
| 9 | «Pasar a “En curso”» | «Estado actualizado por el servidor: En curso» |

## Estudiante (portal)

| # | Acción | Peticiones observadas | Resultado |
|---|---|---|---|
| 1 | «Iniciar o continuar» | `POST …/sesiones/{id}/intentos` 201 → `GET …/fase` 200 → `GET …/narrativa` 200 (no se pide `/contenido`) | Vista «Investigación del caso», «Guion versión 1 · 8bb2b566» y los dos diálogos de la Dra. Valeria Rivas |
| 2 | Recargar y «Iniciar o continuar» | `POST …/intentos` (reanudar), P2, P1 | Misma fase `EXPLORACION`, mismo guion, 0 preguntas visibles |
| 3 | «Finalizar investigación» | — | Pide confirmación («ya no podrás volver a la investigación») |
| 4 | «Sí, ir al cuestionario» | `POST …/cuestionario` 200 → `GET …/contenido` 200 | Aparece la pregunta del caso |
| 5 | Responder y «Finalizar intento» | `PUT …/respuestas/{id}` 200, `POST …/finalizar` 200 | «Intento finalizado» |
| 6 | Docente: «Consultar participaciones» → «Evaluar» → «Publicar nota» | `POST /v1/evaluacion/intentos/{id}` y `…/liberacion` | «Calificación 5.0 publicada» |
| 7 | Estudiante: «Consultar mi resultado» | `GET …/calificacion` 200 | 5.0 (escala 0-5), formativa |

## Regresión tradicional (sin guion)

Caso «Caso tradicional DIA-03 (sin guion)» y su sesión preparados por la API; recorrido del estudiante en la interfaz: `GET …/fase` (`SIN_FASES`) → `GET …/contenido` → `PUT …/respuestas` → `POST …/finalizar`, todos 200. Sin vista de investigación ni llamada a P1/P3.

Consola del navegador: solo el 401 inicial de `/convocatorias` antes del acceso del estudiante y el 409 provocado en el paso 8 del docente.

## Pruebas automatizadas

- Frontend: `ng test` 888/888 (incluye `portal-estudiante-r2.spec.ts`, publicación en `constructor-caso-visual.spec.ts` y la guarda del visor en exploración).
- Backend: pruebas complementarias 58/58 (`ops/alineacion-final/evidencias/fa-complementario.json` en PRISALY-Backen).

## Pendiente

- MUNDO-24: ver el estado registrado en el PR. Sin el ejecutable y la señalización Pixel Streaming el botón «Abrir simulación 3D» queda deshabilitado en el perfil `dc106-qa` y el portal muestra los diálogos en texto.
