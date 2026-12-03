# DC-SIM-UX-03-R1 · Registro de progreso (punto de control)

Actualizar en cada hito. Sirve para retomar sin repetir trabajo.

## Estado al reanudar (2026-12-02 11:12 UTC)

- Rama `feature/simulador-ux-prisaly`. Remoto en `2faf245`. Commits locales sin publicar: `733cf5b`, `3ffa2ad`, `97c27e1`,
  `f1da2f3`. Cambio sin commit: puntuación del aviso de intento vencido (`portal-estudiante.html`).
- Entorno: el equipo se reinició; `prisaly-narrativa-qa` y MUNDO-24 estaban detenidos. dc105 también detenido (no se toca).
- Imagen desplegada antes del corte: `prisaly-alineacion-frontend:f1da2f3…`. Recuperación: `e140ae9…` y `d88e6ec…`.
- Suite completa sobre `f1da2f3` + spec aislados: 926/926 (ChromeHeadless). Debe repetirse sobre el candidato final.

## Hecho y verificado físicamente (MUNDO-24 real, imagen 97c27e1 / f1da2f3)

- OBS-01.1: causa E (intento vencido). `POST …/cuestionario` tras el límite → 409 LIMITE_TEMPORAL_VENCIDO, fase sigue
  EXPLORACION, intento EnCurso (`r2-vencido-evidencia.txt`). Dentro del plazo R2 se acepta (dos casos registrados).
- Flujo completo con `estudiante.ux03.flujo`: portal → simulador → conversación → modo inmersivo → salir de pantalla
  completa (conexión conservada) → R2 desde el simulador → cuestionario (título real, reloj continuo) → respuestas →
  finalizar → evaluación pendiente → docente evalúa y libera (201/201) → resultado 5.0 visible.
- Cierre de sesión real (401 posterior, ruta protegida, sessionStorage limpio), cambio de estudiante sin residuos,
  repetición rechazada con causa real (sigue 1 intento), avisos de tiempo (5 min), intento vencido en portal,
  rechazo de pantalla completa sin gesto → modo académico.

## Cierre (2026-12-02 ~11:40 UTC)

- Candidato `0e5383d` desplegado en `prisaly-narrativa-qa`; suite 926/926; build OK; R1–R4, cancelación y R6 correctas.
- Actividad de validación de DC creada y sin usar: `estudiante.ux03.dc@prisaly.test` (vence 2026-12-03 07:17 UTC).
- Informe único: `RESULTADO.md`. Rama publicada sin force.

## Pendiente estrictamente necesario

- Aceptación humana de Dirección Central.
- Autorización de contratos Backend C1, C2 y C3 y decisión académica sobre OBS-01.4 (ver `RESULTADO.md`, sección F).

## Precaución

M1 limita las solicitudes de código (429 AUTH_RATE_LIMITED y enfriamiento de ~60 s por correo): espaciar los inicios de sesión.

## DC-SIM-UX-03-R2 (2026-12-02 ~12:35 UTC)

- Hecho: AJ-01–AJ-14 (ver RESULTADO.md, sección R2). Commits `9f62815` (pantalla completa y mensajes) y `f8b2140`
  (cuestionario), más el de documentación.
- Imagen desplegada: `f8b2140`. Suite: 931/931. Regresiones narrativa, SIN_FASES y RV-11.3: correctas.
- Actividad para DC: `estudiante.r2.dc@prisaly.test` (vence 2026-12-03 08:18 UTC).
- Siguiente: validación humana; contratos C1–C3 y OBS-01.4, pendientes de autorización.
