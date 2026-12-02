# DC-SIM-UX-03-R1 · Informe técnico único

Ejecutado por Claude Code (asistente IA) entre el 2026-12-01 y el 2026-12-02 (UTC). Las pruebas automatizadas no
sustituyen la aceptación humana, que sigue pendiente de Dirección Central.

## A. Diagnóstico de las observaciones originales

**1 · Cuestionario y vencimiento (OBS-01).** El mensaje «El tiempo máximo del intento terminó» no venía de un cuestionario
inexistente. Lo produce el Backend con **409 `LIMITE_TEMPORAL_VENCIDO`** (D-SIM-3, `FasesIntento.iniciarCuestionario`),
que rechaza la entrada al cuestionario cuando el instante de PostgreSQL supera el `limiteTemporal` del intento.
**Clasificación: E · intento vencido.**
- Lectura en el QA: los intentos de `estudiante.demo@prisaly.test` (el botón «Estudiante QA») tenían un tiempo máximo de
  1–2 h y vencieron mientras su convocatoria seguía abierta. Ejemplo: `d28fa82c` empezó a las 18:48 UTC y venció a las 20:48,
  con la sesión abierta hasta las 21:46. Siguen `EnCurso` en exploración: no hay cierre automático (`FasesIntento.alFinalizar`).
- Reproducido con una actividad propia de 120 s (`r2-vencido-evidencia.txt`): tras el límite, 409, la fase sigue en
  `EXPLORACION` y el intento sigue `EnCurso`. Dentro del plazo, R2 se aceptó en dos casos.
- Defecto de la interfaz (G): el portal ofrecía «Finalizar investigación → Sí, ir al cuestionario» aunque el límite ya hubiera
  pasado. Ahora muestra el estado real y deshabilita la acción.

**2 · Panel del estudiante (OBS-02).**
- El botón «Cerrar sesión» sí existía. Un bloque CSS posterior («Cierre: superficies claras») ponía la barra en blanco con el
  texto y el botón también en blanco, así que no se veía (medido: `rgb(255,255,255)` sobre `rgb(255,255,255)`). Además, la ruta
  mostraba la cabecera global encima de la del portal.
- La API del cierre convertía cualquier fallo en éxito (`catchError → of(undefined)`).
- «Sesión académica» como título: M4 (`ConvocatoriaEstudianteResponse`) solo entrega datos de programación. No incluye el título
  del caso, el estado del intento ni el resultado. M1 no publica nombre ni correo para la sesión estudiantil.

**3 · Tiempos (OBS-03).** La duración de la convocatoria (`finPrevisto`) y el límite del intento (`inicio + tiempo máximo`,
acotado por la sesión) son distintos por diseño. El portal solo mostraba la fecha del límite, sin cuenta atrás ni avisos.

**4 · Simulador (OBS-04).**
- El visor estaba limitado por el contenedor global de 80rem. El simulador no tenía pantalla completa, avisos de tiempo ni
  «Finalizar investigación».
- Volver al portal perdía sin aviso el progreso de la visita, que solo vive en memoria (P1 RV-11.3).

**5 · Expediente (OBS-05).** Durante la exploración, M5 no entrega el contenido del caso al estudiante: `/contenido` responde
409 `CUESTIONARIO_NO_INICIADO` (D-SIM-2), porque título, historia, escenarios y preguntas viajan juntos. El portal enviaba el
texto fijo «Caso situacional». Lo único disponible en exploración es el guion fijado (P1): escenarios con su título y
descripción opcional, y personajes con su nombre y cargo.

## B. Matriz de los 27 requisitos

| ID | Estado | Cambio y archivo | Evidencia / prueba | Limitación |
|---|---|---|---|---|
| OBS-01.1 | IMPLEMENTADO Y PROBADO | Diagnóstico (causa E) | `r2-vencido-evidencia.txt`; lectura de solo lectura en el QA | — |
| OBS-01.2 | IMPLEMENTADO Y PROBADO | Actividad sintética por endpoints oficiales; recorrido de 16 pasos | Capturas 01–14; `evaluacion-flujo.txt` (201/201) | Pasos 1–5 (docente) por API oficial, no por la interfaz docente |
| OBS-01.3 | IMPLEMENTADO Y PROBADO | `portal-estudiante.*`, `simulador-unreal-page.ts`: con el intento vencido no se ofrece R2 | Captura 16; `portal-ux03.spec`; prueba «intento vencido» del simulador | Sin finalización automática (no existe la regla) |
| OBS-01.4 | REQUIERE AUTORIZACIÓN | Solo recomendación (sección F) | — | Decisión académica |
| OBS-02.1 | IMPLEMENTADO PENDIENTE DE VALIDACIÓN HUMANA | «Mi espacio académico»: encabezado, resumen, filtros y tarjetas; ruta sin cabecera global (`app.ts`) | Capturas 01 antes/después; `R-dashboard-*` (6 resoluciones, sin desborde) | — |
| OBS-02.2 | IMPLEMENTADO Y PROBADO | CSS corregido; `salir()` espera a M1 y limpia el estado; la API ya no oculta errores | Captura 17; tras cerrar, 401; ruta protegida; `sessionStorage` vacío; cambio de estudiante sin residuos | — |
| OBS-02.3 | BLOQUEADO | Solo «Sesión de estudiante activa» | — | M1 no expone nombre ni correo (contrato C3) |
| OBS-02.4 | REQUIERE AUTORIZACIÓN (parcial) | Estado, inicio, fin y tiempo máximo reales; estado del intento si este navegador lo recuerda | Tarjetas | Título del caso y estado del intento no están en el DTO de M4 (contrato C2) |
| OBS-02.5 | IMPLEMENTADO Y PROBADO | Indicadores y filtros por estado administrativo (abiertas, próximas, cerradas o con plazo vencido) | `portal-ux03.spec` | No cuenta «en curso» ni «finalizadas» por intento: falta el dato (C2) |
| OBS-02.6 | IMPLEMENTADO Y PROBADO (parcial) | Estado real del intento recordado (`GET …/intentos/{id}`); «Iniciar otro intento»; resultado solo si está liberado (M6 sin cambios) | Capturas 12–14, 18 | Tras cerrar sesión el intento ya no se recuerda (C2) |
| OBS-03.1 | IMPLEMENTADO Y PROBADO | Tarjeta (fin de la convocatoria) y reloj (límite del intento) separados | Capturas 01–02 | — |
| OBS-03.2 | IMPLEMENTADO Y PROBADO | `RelojIntento` compartido (portal, simulador y modo inmersivo), anclado al servidor | `reloj-intento.spec`; continuidad 2:45:36 → 2:44:39 al reentrar (`regresiones-ux03.txt`) | — |
| OBS-03.3 | IMPLEMENTADO Y PROBADO | Vencimiento del intento (servidor) y plazo RF-22 existente; al llegar al límite se vuelve a leer P2 | Captura 16 | — |
| OBS-03.4 | IMPLEMENTADO Y PROBADO | No se crean intentos al reconectar ni en pantalla completa; repetición rechazada con su causa | Captura 18; sigue 1 intento (lectura); R1–R4 | No se muestra «intento n de N»: no está en el contrato (C2) |
| OBS-04.1 | IMPLEMENTADO PENDIENTE DE VALIDACIÓN HUMANA | Modo inmersivo = el mismo contenedor en pantalla completa (`hud-inmersivo-unreal.ts`) | Capturas 05–07 | Probado en Chrome headless; sin navegador táctil |
| OBS-04.2 | IMPLEMENTADO Y PROBADO | Ruta a ancho completo y reserva vertical recalculada | Vídeo 1365×768 en inmersivo (antes 1136×580, ya en d88e6ec 782×440 a 1366) | — |
| OBS-04.3 | IMPLEMENTADO Y PROBADO | «Salir de pantalla completa» | Captura 08: conexión, ubicación, progreso y foco conservados | — |
| OBS-04.4 | IMPLEMENTADO Y PROBADO | Ayuda con lo que hace cada salida; cada botón hace una sola cosa | Panel Ayuda | — |
| OBS-04.5 | IMPLEMENTADO Y PROBADO | Avisos de 10, 5 y 1 minutos y de tiempo agotado, según la duración del intento | Captura 15 (aviso de 5 min real); 10 y 1 min en pruebas unitarias | — |
| OBS-04.6 | IMPLEMENTADO Y PROBADO | Herramientas flotantes en pantalla completa (Caso, Recorrido, Libreta, Ayuda) | Captura 06 | — |
| OBS-04.7 | IMPLEMENTADO Y PROBADO | R2 desde el simulador con P3 (operación existente) → el portal reanuda el mismo intento | Capturas 09–10; pruebas del simulador | — |
| OBS-04.8 | IMPLEMENTADO Y PROBADO | Advertencia antes de volver al portal | Captura 19; cancelar y confirmar probados | Sin persistencia nueva (A1 fuera) |
| OBS-05.1 | REQUIERE AUTORIZACIÓN | El título real se muestra en el cuestionario; en exploración, texto honesto | Captura 04 | D-SIM-2 (contrato C1) |
| OBS-05.2 | REQUIERE AUTORIZACIÓN | — | — | Historia y desarrollo bloqueados hasta el cuestionario (C1) |
| OBS-05.3 | IMPLEMENTADO Y PROBADO (parcial) | Intento, límite, modalidad y regla R2 en el expediente | Captura 04 | Objetivos e instrucciones del docente: C1 |
| OBS-05.4 | IMPLEMENTADO Y PROBADO | Personajes con cargo y ubicación, y escenarios con su descripción (P1). Sin diálogos ni `informaciones` | Capturas 04 y 06; prueba del expediente | — |
| OBS-05.5 | IMPLEMENTADO Y PROBADO | Expediente como sección con desplazamiento interno, sin desconectar, en modo académico e inmersivo | Capturas 04 y 06 | — |

Además: las indicaciones del interior ya no citan al paciente de la demostración en casos aplicados, y el estado de la barra
inferior sigue la ubicación confirmada.

## C. Evidencias visuales

Todas las capturas son reales: Chrome a DPR 1 contra el QA aislado 18375 y MUNDO-24 `b79df26` (D3D11).

- `antes/01`: panel anterior, imagen `d88e6ec`.
- `R-simulador-*`: simulador académico en 6 resoluciones, imagen `0e5383d`.
- `despues/` (imágenes `97c27e1`, `f1da2f3` y `0e5383d`):
  - 01 panel · 02 intento activo · 03 simulador académico · 04 expediente
  - 05 modo inmersivo · 05b pantalla completa rechazada · 06 herramientas · 07 conversación en inmersivo · 08 salida de pantalla completa
  - 09 confirmación de R2 · 10 cuestionario · 11 respondido · 12 finalizado · 13 evaluación pendiente · 14 resultado
  - 15 aviso de 5 min · 16 intento vencido · 17 cierre de sesión · 18 repetición rechazada · 19 advertencia de salida
  - 20 vista previa docente · `R-dashboard-*` (6 resoluciones)

## D. Pruebas

| Prueba | Fecha (UTC) | SHA | Resultado |
|---|---|---|---|
| Suite completa `npm test -- --watch=false --browsers=ChromeHeadless` | 2026-12-02 11:13 | `0e5383d` | **926/926** (904 anteriores + 22 nuevas) |
| Fallos encontrados y corregidos durante el trabajo | — | — | 14 (mocks sin `fase` y cabecera global de la ruta); 1 por presupuesto CSS; 1 por `sessionStorage` compartido entre pruebas. Ninguna aserción se debilitó |
| `check:urls`, `tsc` de la app y de las pruebas | 2026-12-02 | `0e5383d` | OK |
| `npm run build` (producción) | 2026-12-02 11:14 | `0e5383d` | OK. Avisos de presupuesto: simulador 7,65 kB, portal 7,92 kB (el error salta a partir de 8 kB) |
| Regresiones físicas R1–R4, cancelación y R6 | 2026-12-02 11:20–11:27 | `0e5383d` | Correctas (`regresiones-ux03.txt`) |
| Flujo académico completo, cierre de sesión, repetición, avisos y vencimiento | 2026-12-01 23:2x–23:41 | `97c27e1` / `f1da2f3` | Correctos (capturas 01–18) |
| CI remoto | — | — | **NO EJECUTADO**: solo se dispara con un PR a `develop`, que no está autorizado |
| Flujo tradicional SIN_FASES en el navegador | — | — | **NO EJECUTADO** físicamente; cubierto por pruebas unitarias (`portal-rf22.spec`, SIN_FASES) |
| Contraste formal, lector de pantalla y bloqueo del puntero | — | — | **NO EJECUTADOS** |
| Simulador académico en las 6 resoluciones | 2026-12-02 11:3x | `0e5383d` | Sin desborde ni solape con la barra inferior (`medidas-simulador-0e5383d.txt`) |

## E. Git e imágenes

- **Rama:** `feature/simulador-ux-prisaly`. SHA inicial de esta orden: `2faf245`.
- **Commits:** `733cf5b` reloj · `3ffa2ad` portal · `97c27e1` simulador · `f1da2f3` ajustes · `0e5383d` texto, más el de
  documentación.
- **PR #37:** sin cambios (`feature/dialogos-dinamicos-integrados` en `e140ae9`). Sin merge ni PR hacia `develop`.
- **Imagen desplegada en `prisaly-narrativa-qa`:** `prisaly-alineacion-frontend:0e5383d4ee038787fdae36d091166e3dfc80870a`.
- **Recuperación:** en `C:\Users\Heiner\prisaly-narrativa-qa\.env`, poner `PRISALY_FRONTEND_SHA=d88e6ece24d89c4e4e7c3c5fa011d0850e081129`
  (rediseño anterior) o `e140ae9744dcb8807baf63729e9786ed759c30b9` (candidato protegido) y ejecutar
  `docker compose -p prisaly-narrativa-qa -f compose.yaml -f compose.narrativa.yaml -f compose.integracion.yaml up -d --no-deps frontend`.
- No se modificaron Backend, PostgreSQL (solo lecturas), Unreal, Pixel Streaming, el motor narrativo, R2, RF-22, A1, dc105 ni Staging.

## F. Bloqueos y contratos Backend necesarios

**C1 · Expediente inicial en exploración (OBS-05.1/05.2/05.3).**
- *Actual:* `GET /v1/estudiantes/intentos/{id}/contenido` (`ContenidoIntento` → `ContenidoCasoEstudiantilPort.Caso`: `titulo`,
  `historia`, `desarrolloSituacional`, `escenarios[titulo, contexto, instrucciones, preguntas]`) responde 409 hasta R2 (D-SIM-2).
- *Propuesta mínima:* una proyección de solo lectura para EXPLORACION, p. ej. `GET …/intentos/{id}/expediente`, con `titulo`,
  `historia`, `desarrolloSituacional` y `escenarios[titulo, contexto, instrucciones]`, **sin preguntas ni opciones**, con la
  misma titularidad que `/contenido`.
- *Antes de implementar:* hace falta una decisión académica sobre si la historia y las instrucciones pueden verse antes del
  cuestionario.
- *Pruebas:* no expone preguntas, rúbricas ni explicaciones; 404/403 para intentos ajenos.

**C2 · Convocatorias con estado del intento (OBS-02.4/02.5/02.6, 03.4).**
- *Actual:* `GET /v1/estudiantes/convocatorias` (`ConvocatoriaEstudianteResponse`) no lleva título, intento ni resultado.
- *Propuesta mínima:* añadir `tituloCaso` (o el `nombreEspacioAcademico` de la sesión, que ya está persistido),
  `intentoActual {idIntento, numeroIntento, estado, limiteTemporal}`, `repeticionHabilitada` y `resultadoLiberado`.
- *Riesgo:* un recuento incorrecto de repeticiones (DD-04); debe salir de los mismos servicios de M5 y M6.

**C3 · Identidad del estudiante (OBS-02.3).**
- *Actual:* M1 solo tiene `solicitar`, `validar` y `cerrar-sesion`.
- *Propuesta:* `GET /v1/acceso-estudiante/sesion` → `{nombre, correo}` de la sesión vigente (HttpOnly), sin otros datos personales.

**OBS-01.4 · Exposición anticipada de diálogos.**
- *Hallazgo:* el portal muestra en exploración el texto completo del guion fijado (P1). Lo hace como alternativa cuando MUNDO-24
  no está disponible («Puedes leer los diálogos aquí»), así que es un **flujo alternativo autorizado y de accesibilidad
  (B + C)**, con una **decisión académica pendiente (E)**.
- *Recomendación:* plegar la transcripción tras un botón «Ver transcripción (alternativa accesible)», desplegada de forma
  automática si el simulador no está disponible. Ojo: eso solo la oculta en la pantalla; P1 sigue entregando el guion
  completo, y protegerlo de verdad exige un cambio en el Backend.
- No se implementó: requiere autorización académica.

**Otros pendientes:**
- Mensajes de depuración de Unreal sobre el vídeo (incidencia operativa aparte).
- La primera solicitud de código de cada correo sufre un enfriamiento de ~60 s (M1) y hay un límite global de intentos de
  autenticación (429 `AUTH_RATE_LIMITED`).

## G. Validación humana (pendiente de Dirección Central)

Medidas del visor académico (`0e5383d`): 1920×1080 → 1394×784 (antes, `d88e6ec`: 896×504) · 1366×768 → 839×472 (antes 782×440)
· 1280×720 → 754×424 · 1024×768 → 839×472 · 768×1024 → 705×397 · 375×812 → 336×189. Modo inmersivo a 1366×768: 1365×768.

**Actividad reservada para Dirección Central (no usada en las pruebas):**
- **URL:** http://localhost:18375 → «Ingresar como estudiante». El código llega a Mailpit (http://localhost:18330).
- **Correo sintético:** `estudiante.ux03.dc@prisaly.test`.
- **Actividad:** «Herida en urgencias: cadena de custodia (UX-03)». Sesión `21d30a6f-c755-4a15-a6bb-933f60ac4e01`, intento
  `3c9d26a3-a876-4521-b8f0-6e97ac3bdd1a` en EXPLORACION.
- **Vence:** 2026-12-03 07:17 UTC (02:17 hora de Colombia). La sesión cierra a las 07:26 UTC.
- **Información inicial esperada (expediente):**
  - Escenarios «Hospital Central» y «Comisaría Sectorial», con su descripción.
  - Dra. Lucía Campos, médica de urgencias, en el Hospital Central.
  - Agente Marcos Gil, oficial de guardia, en la Comisaría Sectorial.
  - El título y la historia del caso se muestran con el cuestionario.
- **Diálogo esperado:**
  - La médica abre con un texto de 354 caracteres («Validación UX-03 · El paciente llegó a urgencias a las 00:40…») y
    sigue con una segunda intervención, que muestra «Terminar conversación».
  - El agente tiene dos intervenciones («…01:10», «…cadena de custodia»).
- **Cuestionario esperado tras «Finalizar investigación»:**
  - Dos preguntas: «¿Qué evidencia preservó la médica?» y «¿A qué hora recibió la Policía la bolsa?».
  - Rúbrica de 2,5 + 2,5 sobre 5.
  - La calificación aparece cuando el docente evalúa y libera.
- **MUNDO-24:** paquete `b79df26`, D3D11, Wilbur 8898/8899 en marcha a las 11:13 UTC del 2 de diciembre. Si el equipo se
  reinicia, hay que levantar el QA (`docker compose -p prisaly-narrativa-qa … up -d --wait`) y ejecutar
  `Iniciar-PRISALY-MUNDO24.ps1 -Paquete …`.

---

# DC-SIM-UX-03-R2 · Ajustes finales (2026-12-02)

Candidato: `f8b21408e2818b96f4956c45b347b65160b8cde8` (código). Evidencias en `../dc-sim-ux-03-r2/`. Numeración:
AJ-01 a AJ-05 como en la orden; AJ-06 a AJ-14 corresponden, en orden, a las secciones 5 a 15.

## Diagnóstico exacto de pantalla completa (AJ-01)

- La funcionalidad existía y funcionaba con un clic real (probado en R1), pero **solo el botón secundario «Conectar en
  pantalla completa» la pedía**.
- El botón principal «Conectar ciudad 3D», el que se pulsó en la revisión, llamaba a `conectar()` y nunca la solicitaba.
- No era un rechazo del navegador ni una pérdida de activación: la llamada de `conectarInmersivo()` ya era síncrona dentro
  del clic.
- Se encontró otro defecto: la libreta y las confirmaciones (finalizar, salir) estaban fuera de `.sim`, el elemento que
  pasa a pantalla completa, así que no se habrían visto en el modo inmersivo.

## Estado

| AJ | Estado | Detalle y evidencia |
|---|---|---|
| AJ-01 Diagnóstico | IMPLEMENTADO Y PROBADO | Causa descrita arriba |
| AJ-02 Activación al iniciar | IMPLEMENTADO Y PROBADO | «Conectar ciudad 3D» → `requestFullscreen` síncrono en el clic → conexión. Con MUNDO-24 real: pantalla completa y vídeo de 1365×768 en un solo clic (captura 02). Si se rechaza, aviso discreto propio y activación manual (prueba unitaria). «Conectar sin pantalla completa» como alternativa (usada en la regresión RV-11.3) |
| AJ-03 Modo inmersivo | IMPLEMENTADO Y PROBADO | Vídeo, reloj, conexión, conversaciones, ubicación, Caso, Recorrido, Libreta, Ayuda, diálogo, «Finalizar investigación» y salida. Libreta y confirmaciones dentro del elemento en pantalla completa (capturas 03, 04 y 06) |
| AJ-04 Salida | IMPLEMENTADO Y PROBADO (con limitación) | Botón y control del navegador (`exitFullscreen`): vuelve al modo académico con conexión, ubicación, progreso (1 de 2), reloj y foco; no crea reproductor (captura 05). **Esc real: NO EJECUTADO**; en Chrome headless, Esc por CDP no sale de pantalla completa (lo gestiona el navegador). Es una limitación de la automatización, no de Angular: el estado se sincroniza con `fullscreenchange` |
| AJ-05 Pruebas | IMPLEMENTADO Y PROBADO | Botón de conexión, activación manual, rechazo, conversación con texto largo (28 % del vídeo, sin que el HUD la tape), expediente, libreta, foco, W, A, S, D y E, reconexión y R2 desde el HUD (`r2-pruebas.txt`) |
| AJ-06 Tiempo | IMPLEMENTADO Y PROBADO | El reloj no se reinicia con pantalla completa, salida, herramientas, desconexión, portal, reentrada ni cuestionario (2:46:49 → 2:46:17 → 2:46:01); se detiene al finalizar. Avisos de 10, 5 y 1 minutos y agotado en pruebas unitarias con límites controlados; el de 5 min, físico (R1) |
| AJ-07 Mensajes de progreso | IMPLEMENTADO Y PROBADO | Distingue lo que se conserva en la página (edificios, desconectar y reconectar, pantalla completa) de lo que se pierde (portal, recarga, cierre de sesión); no afirma persistencia en el servidor. La advertencia de salida se mantiene |
| AJ-08 Libreta | IMPLEMENTADO Y PROBADO | Las pistas solo existen en el catálogo de la demostración (marcas de sus decisiones); los guiones de casos académicos no tienen decisiones y **no generan pistas**. El texto lo dice y remite a «Mis notas». No se inventan pistas (captura 03) |
| AJ-09 Ubicación | Sin cambios necesarios | Solo eventos confirmados: al conectar, «Sin ubicación confirmada»; dentro, «Interior: Hospital Central»; al salir de una zona, «En recorrido»; al reconectar, «Plaza Central recuperada»; al reentrar, vuelve a «Sin ubicación confirmada». Si Unreal no emite `zona.entro` (el avatar ya estaba en la zona), no se infiere. Paciente de la demostración: corregido en R1 |
| AJ-10 Cuestionario | IMPLEMENTADO Y PROBADO | Ya existían: título real, historia, contexto e instrucciones, opción única con guardado automático, progreso y temporizador. Añadido: el **desarrollo situacional** (llegaba y no se mostraba). En cuestionario ya no se ofrece el simulador cerrado por R4. Sin cambios en preguntas, tipos, puntuaciones ni persistencia. No hay preguntas abiertas en el contrato |
| AJ-11 Finalización y resultados | IMPLEMENTADO Y PROBADO | «Finalizar intento» era inmediato: ahora confirma y avisa de preguntas sin responder (sin cambiar la regla) (captura 08). Finalizado → evaluación pendiente → resultado liberado (capturas 09–11). Sin cambios en M6 |
| AJ-12 Autenticación | IMPLEMENTADO Y PROBADO | Tras cerrar sesión, 401 y portal protegido; `sessionStorage` vacío; el estudiante siguiente no ve datos, narrativa ni intentos del anterior. Se respetó el enfriamiento de códigos de M1 |
| AJ-13 Accesibilidad | Revisión automatizada, no auditoría formal | Contraste calculado: 0 incumplimientos AA en 88 textos (los textos sobre degradados quedan fuera). 0 controles sin nombre y 0 imágenes sin `alt`. Foco con Tab visible (3 px `#b45309`). Lector de pantalla y táctil: NO EJECUTADOS (`r2-a11y.txt`). Responsive: el diseño no cambió desde las mediciones de `0e5383d` (6 resoluciones) |
| AJ-14 Regresiones y estabilidad | IMPLEMENTADO Y PROBADO | Ver abajo. Sin errores JS en la página durante RV-11.3. Mensajes de depuración de Unreal: incidencia externa pendiente |

## Regresiones sobre `f8b2140` (MUNDO-24 `b79df26`, D3D11, QA aislado)

- **Narrativa:** portal → simulador → pantalla completa → conversación → salida → R2 desde el HUD → cuestionario →
  respuestas → confirmación → finalizado → evaluación pendiente → M6 evalúa y libera (201/201) → resultado 5.0 → cierre de
  sesión. **Correcta.**
- **Tradicional SIN_FASES** (caso sin guion): sin residuos del estudiante anterior → cuestionario directo (sin
  exploración, con reloj y desarrollo) → finalizado → 201/201 → resultado 5.0. **Correcta.**
- **RV-11.3:** reentrada con conversación abierta → escena reiniciada y el avatar camina. **Correcta.**

## Pruebas técnicas (`f8b2140`, 2026-12-02 12:0x UTC)

- Suite completa ChromeHeadless: **931/931** (926 anteriores + 5 nuevas). Ningún fallo en la ejecución final; durante el
  trabajo se corrigió un tiempo de espera en una prueba nueva.
- `tsc` de la app y de las pruebas: OK.
- Compilación de producción: OK; CSS del simulador 7,65 kB y del portal 7,92 kB (el error salta a partir de 8 kB; no se
  cambiaron los límites).
- CI remoto: NO EJECUTADO (requiere un PR a `develop`, que no está autorizado).

## Pendientes

- C1, C2 y C3 (sección F de R1), sin cambios: los audita Codex.
- La política de la transcripción del portal (OBS-01.4) sigue pendiente de decisión académica.
- Validación humana del Esc real y de la experiencia en pantalla completa.

## Actividad para la revisión humana (no usada en las pruebas)

- `estudiante.r2.dc@prisaly.test`, sesión `76ef2f91-f868-4182-bd58-93ae63ae3baf`, intento
  `dea0386b-7af4-459d-a4ac-5911585d6faf` en EXPLORACION.
- Vence el 2026-12-03 a las 08:18 UTC (03:18 hora de Colombia).
- La actividad anterior (`estudiante.ux03.dc`) ya está finalizada.
- Acceso: http://localhost:18375 → «Ingresar como estudiante»; el código llega a Mailpit (http://localhost:18330).
- **Imagen desplegada:** `prisaly-alineacion-frontend:f8b21408e2818b96f4956c45b347b65160b8cde8`.
- **Recuperación:** poner `PRISALY_FRONTEND_SHA` en `0e5383d4ee038787fdae36d091166e3dfc80870a`, `d88e6ece…` o `e140ae97…`
  y ejecutar `docker compose -p prisaly-narrativa-qa -f compose.yaml -f compose.narrativa.yaml -f compose.integracion.yaml up -d --no-deps frontend`.
