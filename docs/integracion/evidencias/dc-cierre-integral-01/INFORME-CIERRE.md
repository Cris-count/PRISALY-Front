# DC-CIERRE-INTEGRAL-01-R2 · Informe técnico de cierre del incremento de diálogos dinámicos

Fecha: 2026-12-01. Plan Maestro 3.3 · incremento 3.1 · DC-MVP-09-DIA-INT-04-R1. Ejecutor: Claude Code. Entorno: QA narrativo aislado `prisaly-narrativa-qa` en este equipo.

Leyenda de estados:
- **Implementado:** existe el código.
- **Probado unitariamente:** tiene resultados de pruebas unitarias.
- **Publicado:** el commit está en GitHub.
- **Desplegado:** lo ejecuta el QA.
- **Validado funcionalmente:** comportamiento comprobado en el entorno real, por el asistente desde el navegador integrado.
- **Acreditado:** cumple el criterio y tiene evidencia verificable.
- **Pendiente:** falta evidencia o una acción.

La interacción del asistente es automatizada: clics y teclas del navegador integrado, y W mantenida mediante `keydown`/`keyup` despachados en la página por la entrada oficial de Pixel Streaming. **No es validación física humana.**

## A. Versiones (verificadas el 2026-12-01)

| Pieza | Valor |
|---|---|
| Backend `develop` (local = remoto) | `e36827d8c161c563ea7a2668bd6c1ce3d7b6ca87`, que contiene los PR #105 y #106 fusionados (#106 hasta `f3d2d50`) |
| Backend desplegado | Imagen `prisaly-alineacion-backend:fa02-local`, construida desde `25934f9`. Entre `25934f9` y `e36827d` **no hay ningún cambio de código**: solo `ops/` y documentación, comprobado con `git diff --name-only` |
| Frontend rama | `feature/dialogos-dinamicos-integrados`, local y remoto en `ea8ee65293ec08dc72d33c903948042a5f1b44d6` |
| Frontend `develop` | `228b430e1a36e16dac68c04a97cff452051ed7e2` (sin la rama integrada) |
| Frontend desplegado | Imagen `prisaly-alineacion-frontend:ea8ee652…` (perfil `narrativa-qa-sim`) |
| Respaldo del overlay | `dfe8f8d` (original) y `d1c1a60` (candidato validado); imágenes conservadas |
| MUNDO-24 | Paquete autónomo `b79df26` (`Desktop\mundo Simulador\MUNDO-24-Win64-b79df26`), ejecutable `315e6264…`, D3D11 |
| Catálogo | `catalogo-visual-1`, `bfa39caac8aaf2afb9c1177ac8024de14cac6a47a320f49e8b4813579ec7ccfe` |
| Contrato de esquema | `bd0052-v013-integral-dc92-sim`; `flyway_schema_history`: 025 «sim guion narrativo» y 026 «sim fase intento», ambas correctas |
| Señalización | Wilbur UE5.8-0.1.0 en 127.0.0.1:8898/8899/8889 |
| PR Frontend | **No existe.** La API pública devuelve 0 PR desde la rama (ver G) |

## B. Funcionalidades

| Funcionalidad | Estado |
|---|---|
| Overlay de conversación (`ConversacionOverlayUnreal`, único) | Implementado · probado unitariamente · publicado · desplegado · validado funcionalmente con MUNDO-24 real · **aprobación visual humana pendiente** |
| Corrección del aviso bajo el overlay (`0f474cf`) | Implementado · probado · publicado · desplegado · validado |
| RF-22 en el portal (`ea8ee65`) | Implementado · probado unitariamente (7 pruebas nuevas) · publicado · desplegado · validado contra el Backend real |
| Integración académica (Case Builder, P1/P2/P3, R2, evaluación) | Acreditada (sección D) |
| Integración visual (MUNDO-24, DataChannel, configuración visual) | Acreditada (sección D) |
| Arranque reproducible | Acreditado (C6) |

## C. Pruebas

### C.1 Ejecutadas en esta intervención

| ID | Hora (local) | Procedimiento | SHA | Esperado | Obtenido | Estado | Evidencia |
|---|---|---|---|---|---|---|---|
| C0-git | 13:00 | `git fetch/status/rev-parse`, `git diff --name-only 25934f9 e36827d` | Back `e36827d`, Front `1a1d449`→`ea8ee65` | Versiones identificadas | Las de A | Aprobado | este informe |
| C0-srv | 13:00 | `docker ps`, `Get-NetTCPConnection` | — | Servicios sanos | Docker sano. **Wilbur caído** (`^C` en su consola a las 12:47, causa no identificada); relanzado con el lanzador a las 13:01 | Fallo registrado y corregido | registro `wilbur-20261201-130113.log` |
| UT-1 | 13:10 | `ng test` ChromeHeadless | `ea8ee65` (en árbol) | Todo aprobado | **896/896** | Aprobado | consola |
| CI-local | 13:40 | Pasos de `frontend-ci.yml`: `check:urls`, `tsc` de app y de pruebas, `ng build` de producción | `ea8ee65` | Sin errores | Sin errores. 2 avisos de presupuesto CSS que ya existían en `develop` | Aprobado | consola |
| RF22-R1 | 13:20 | Portal de `estudiante.demo`: tarjetas | `ea8ee65` | Vencidas → «Plazo vencido» | 8 vencidas con «Plazo vencido» y «Retomar»; la programada sigue «Programada» | Aprobado | DOM |
| RF22-R2 | 13:21 | Retomar `40aed4e4` (sin intento) | `ea8ee65` | 403 y mensaje de plazo | 403 · «El plazo de esta sesión terminó…» | Aprobado | red |
| RF22-R3 | 13:21 | Retomar `ab5744f5` (finalizado) | `ea8ee65` | 409 repetición | 409 · «Ya realizaste esta actividad…» | Aprobado | red |
| RF22-R4 | 13:22 | Retomar `1d65140f` (en curso) | `ea8ee65` | 200, reanuda | 200 · `EXPLORACION` | Aprobado | red |
| UX-14m | 13:24 | Visor con conversación a 375 px | `ea8ee65` | Legible y sin desbordamiento | Panel debajo del vídeo (`static`); `scrollWidth` 375; botones de 272 × 42 dentro | Aprobado | `ux14-movil-375-panel-bajo-video.jpg` |
| UX-14t | 13:25 | Visor con conversación a 768 px | `ea8ee65` | Superpuesto y sin desbordamiento | `absolute`; panel de 191 de 580 px; sin barra de desplazamiento; botones dentro | Aprobado | DOM |
| UX-15 | 13:27 | Desconectar con la conversación abierta → reconectar → volver a hablar | `ea8ee65` | Contexto coherente | Panel cerrado al desconectar; «mismo contexto y misma huella»; `estado.restaurar`; la conversación se reanuda («1 de 2», mismo texto) | Aprobado | `unreal-extracto-c1-c4.log` |
| C4-int | 13:14–13:17 | Recorrido interactivo final: tarjeta → P2 → P1 → MUNDO-24 → overlay → P3 confirmado → contenido → respuesta → finalizar → evaluar → liberar (interfaz docente) → calificación → correo | Back ≡ `e36827d`, Front `ea8ee65`, MUNDO `b79df26` | 200/201 y nota visible | Todas las respuestas 200/201; nota 5 visible; correo «Calificación disponible» | Aprobado | `c4-overlay-combinacion-final-ea8ee65.jpg`, red, Mailpit |
| C4-trad | 13:16–13:17 | Recorrido tradicional final (sin guion) | igual | `SIN_FASES`, contenido directo | `SIN_FASES` (fase consultada en la API); contenido, respuesta y finalizar 200; evaluar y liberar 201; nota 5; correo | Aprobado | red, Mailpit |
| DIA22 | 13:20 | `dia22_borrador_no_expuesto.py`: publicar v1, guardar borrador v2 sin publicar, programar e iniciar | Back ≡ `e36827d` | P1 = v1, nunca v2 | P1 `f9bb965a…`/`082e2bc3…` = v1; el docente ve el borrador v2; el texto de v2 no aparece | Aprobado | `dia22-resultado.json` |
| GPU | 13:00–13:30 | Registro de Unreal | paquete `b79df26` D3D11 | 0 errores | 0 `WaitForGPU` / `DEVICE_REMOVED` en el tramo C1–C4 | Aprobado | `unreal-extracto-c1-c4.log` |

### C.2 Ejecutadas hoy antes de esta orden (DC-SIM-UX-04) y aplicables a `ea8ee65`

Overlay con MUNDO-24 real en Hospital y Comisaría (UX-01 a UX-13): bloqueo de W durante el diálogo (0 movimientos), control recuperado (264 cm/s), cámara y animación. Evidencias en `../dc-sim-ux-04/`. Entre `0f474cf` y `ea8ee65` solo cambia el portal; el visor no.

**Fallo registrado:** a las 11:50 MUNDO-24 terminó con `DXGI_ERROR_DEVICE_REMOVED` (D3D11) tras un reinicio sin apagado limpio del equipo. Al relanzarlo funcionó sin errores (`../dc-sim-ux-04/incidencia-gpu-1150.log`).

### C.3 Evidencias anteriores reutilizadas (no se suman)

- 84/84 (recorrido narrativo HTTP, `dd8324c`).
- 58/58 (complementarias, `121b5c2`).
- Regresión A → B → A → C del contrato original (`71c0491`, editor `b79df26`).
- Recorrido docente en la interfaz (`332d4b9`).

Siguen siendo aplicables: el código Backend no cambió y el código del Frontend afectado (Case Builder, configuración visual, puente) tampoco.

Las cifras 71/71, 29/29 y 76/76 son campañas anteriores de otros ejecutores: **no se re-ejecutaron ni se verificaron en esta intervención.**

### C.4 No ejecutadas

- Validación física humana (sección G).
- CI en GitHub: no existe el PR.
- D3D12: fuera de alcance, se conserva D3D11.

## D. Matriz DIA (28 criterios originales)

| ID | Criterio | Estado | Evidencia y compatibilidad con la combinación final |
|---|---|---|---|
| DIA-01 | Versiones Git identificadas | ACREDITADO | Sección A, verificada hoy |
| DIA-02 | Ejecutable Unreal verificado | ACREDITADO | Paquete `b79df26`, `315e6264…`; hashes de binarios en Back `ops/alineacion-final/evidencias/mundo24-ps2/binarios-unreal-sha256.txt`; usado hoy |
| DIA-03 | Recorrido tradicional inicial aprobado | ACREDITADO | FA-05 en `fa-recorrido-narrativa.json` (`dd8324c`); el código Backend es idéntico |
| DIA-04 | Esquema autorizado y compatible | ACREDITADO | `flyway_schema_history` 025/026 correctas; el guard M4 arranca con `integral-dc92-sim` (Backend sano) |
| DIA-05 | Spring Boot arranca correctamente | ACREDITADO | Backend `healthy` hoy; reinicio en 58/58 |
| DIA-06 | Guardar y recuperar narrativa | ACREDITADO | Recorrido en la interfaz `DIA-INTEGRACION-03-RECORRIDO-NAVEGADOR.md`; Case Builder sin cambios desde `550245c` |
| DIA-07 | Publicación identificable | ACREDITADO | `idGuion`/`version`/`hashDefinicion` en todas las ejecuciones (hoy: `848bf8ca`, `082e2bc3`) |
| DIA-08 | Guion autorizado por intento | ACREDITADO | P1 = publicación fijada (C4-int, DIA22) |
| DIA-09 | Edición de diálogo nuevo | ACREDITADO | Case Builder en la interfaz (`332d4b9`); código sin cambios |
| DIA-10 | Recuperación después de recargar | ACREDITADO | Recarga del Case Builder y del portal (`332d4b9`); reanudación tras recargar hoy (RF22-R4) |
| DIA-11 | Publicación mediante flujo oficial | ACREDITADO | Botón «Publicar guion» en la interfaz (`332d4b9`) |
| DIA-12 | Vídeo y DataChannel reales | ACREDITADO | Hoy: vídeo y órdenes con ACK (`unreal-extracto-c1-c4.log`) |
| DIA-13 | Configuración visual confirmada | ACREDITADO | `CB-04 caso.configurar aplicado` (C4-int, UX-15) |
| DIA-14 | Evento real del médico | ACREDITADO | `Activado hosp-npc-doctor` (C4-int) |
| DIA-15 | Diálogo correcto en Angular | ACREDITADO | Overlay con el texto publicado exacto (C4-int) |
| DIA-16 | Caso A aprobado | ACREDITADO | Contrato A (`71c0491`); configuración visual y puente sin cambios desde `4ed5aa3` |
| DIA-17 | Caso B aprobado | ACREDITADO | Ídem |
| DIA-18 | Regreso a A aprobado | ACREDITADO | Ídem |
| DIA-19 | Caso C aprobado | ACREDITADO | Ídem; huella A = C `dfcd0970…`, publicaciones distintas |
| DIA-20 | Mismo ejecutable en todos los casos | ACREDITADO | Una instancia del editor `b79df26` durante toda la secuencia (hashes registrados) |
| DIA-21 | Intento ajeno rechazado | ACREDITADO | 58/58 (403 en P1, P2, P3 y contenido); código Backend idéntico |
| DIA-22 | Borrador no disponible al estudiante | ACREDITADO | DIA22 hoy (`dia22-resultado.json`) |
| DIA-23 | Versión autorizada conservada | ACREDITADO | DIA22 hoy (P1 = v1 con borrador v2 presente); 84/84 |
| DIA-24 | Reconexión aprobada | ACREDITADO | UX-15 hoy |
| DIA-25 | Recarga Angular aprobada | ACREDITADO | Recarga tras el despliegue: nuevo `caso.configurar` y reanudación del intento (hoy) |
| DIA-26 | Eventos duplicados y obsoletos controlados | ACREDITADO | Unitarias del puente (ACK solo correlacionado, ACK de otra conexión rechazado, ACK tardío invalidado: `puente-unreal.spec.ts`, `hospital-unreal.spec.ts`) más `caso.configurar` repetido idempotente en real («mismo contexto y misma huella, sin cambios»). No se inyectaron eventos duplicados artificiales en el entorno real |
| DIA-27 | Persistencia tras reinicio | ACREDITADO | 58/58 (reinicio de Backend y PostgreSQL); además, el reinicio no limpio del equipo hoy (11:08) conservó los datos (actividad `manual02`) |
| DIA-28 | Regresión tradicional final | ACREDITADO | C4-trad hoy con la combinación final |

**Total: 28 ACREDITADOS · 0 PENDIENTES · 0 BLOQUEADOS** (derivado de la tabla). La aceptación humana del overlay no forma parte de DIA-01..28 y sigue pendiente (G).

## E. Entorno

- **URL y puertos:** portal http://localhost:18375 · Mailpit http://localhost:18330 · señalización 127.0.0.1:8898 (jugador), 8899 (streamer) y 8889 (SFU, sin uso).
- **Servicios (13:40):** PostgreSQL, Backend, Frontend y Mailpit sanos; Wilbur en marcha; MUNDO-24 (PID 20008, paquete, D3D11); 0 jugadores conectados.
- **Arranque:** `PRISALY-Backen/ops/alineacion-final/mundo24/Iniciar-PRISALY-MUNDO24.ps1 -Paquete 'C:\Users\Heiner\Desktop\mundo Simulador\MUNDO-24-Win64-b79df26'` (idempotente).
  - Docker y la señalización arrancan desacoplados por WMI; Unreal también, en D3D11.
  - Comprobado hoy dos veces: tras el reinicio del equipo y para relanzar Wilbur.
- **Detención:** `Detener-PRISALY-MUNDO24.ps1 [-IncluirDocker]`.
- **Recuperación:** si cae una pieza, relanzar el lanzador; reutiliza lo que esté en marcha. Si Docker Desktop está cerrado, abrirlo primero.
- **Perfil gráfico:** D3D11. D3D12 congela la captura en este equipo (documentado). Hoy hubo un `DEVICE_REMOVED` aislado tras un reinicio no limpio; se resolvió relanzando.
- **Exposición de la señalización:** solo 127.0.0.1 (precarga `enlazar-localhost.cjs`).
- **Visual C++ 14.50:** sigue pendiente (el sistema tiene 14.42). Solo afecta al modo editor, por un aviso modal que el lanzador cierra. **No afecta al paquete autónomo.** No bloquea.
- **dc105:** no se tocó. Está detenido desde el reinicio del equipo (sus contenedores no se reinician solos) y no se arrancó.
- **Staging:** no se tocó.

## F. Git (Frontend, esta intervención)

| Commit | Contenido |
|---|---|
| `0f474cf` | Sin aviso superpuesto bajo el overlay (3 archivos) |
| `1a1d449` | Evidencias DC-SIM-UX-04 |
| `ea8ee65` | RF-22 en el portal: `portal-estudiante.ts/.html/.css` y `portal-rf22.spec.ts`. Commit separado del overlay |
| (este) | Evidencias e informe DC-CIERRE-INTEGRAL-01 |

- Push sin force a `feature/dialogos-dinamicos-integrados`.
- El Backend no se modificó: sin commits ni cambios de rama.
- Diff de la rama frente a `develop`: 30 archivos en `src/`, `docs/` y `angular.json`, sin secretos, tokens, credenciales ni binarios innecesarios. Las capturas JPG son las evidencias.
- **PR, checks y revisiones:** no existe el PR. El CI `frontend-ci` solo corre en `pull_request` hacia `develop`, así que no hay checks remotos. La protección de `develop` no se puede consultar sin autenticación.

## G. Pendientes reales

| Pendiente | Por qué | Evidencia | ¿Bloquea la entrega? | Acción mínima |
|---|---|---|---|---|
| Validación física humana del overlay | Solo la puede hacer una persona | — | Bloquea la aceptación humana; no bloquea el cierre funcional ni el técnico | Hacer la prueba con `estudiante.manual02` (vigente hasta las 19:27) y confirmarlo |
| PR Frontend → `develop` | El asistente no tiene `gh` ni API autenticada para crear PR | 0 PR desde la rama (API pública) | Bloquea el cierre Git | Abrir el PR Draft con el texto de `PR-FRONTEND.md` |
| CI en GitHub y revisiones del PR | Dependen del PR | — | Bloquea el merge | Tras abrir el PR, revisar `frontend-ci` (en local los mismos pasos pasan) |
| Merge del Frontend | Requiere CI, revisiones, aceptación humana y autorización | — | Bloquea el cierre integral | Fusionar cuando se cumplan esas condiciones |
| Visual C++ 14.50 | Requiere administrador | Aviso en modo editor | No bloquea (el paquete no lo necesita) | Ejecutar `Engine\Extras\Redist\en-us\vc_redist.x64.exe` como administrador |

**Cierres:**
- **Funcional:** sí. La combinación final está probada y los 28 criterios DIA están acreditados.
- **Técnico:** sí. Hay arranque reproducible, evidencias y la documentación técnica de la rama.
- **Git:** no. Falta el PR y su merge.
- **Aceptación humana:** pendiente.

**El cierre integral no se declara.**
