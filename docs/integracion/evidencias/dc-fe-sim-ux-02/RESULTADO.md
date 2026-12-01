# DC-FE-SIM-UX-02 / -R1 · Rediseño híbrido del simulador — resultado

Fecha: 2026-12-01. Ejecutado por Claude Code (asistente IA). La aprobación visual corresponde a Dirección Central; nada de
lo que sigue la sustituye. Las pruebas automatizadas no equivalen a aceptación humana.

## A. Línea base

| Dato | Valor |
|---|---|
| Rama | `feature/simulador-ux-prisaly` (creada una sola vez; no existía ni local ni remota) |
| Base | `e140ae9744dcb8807baf63729e9786ed759c30b9`, cabeza del PR #37 (Draft, sin merge) |
| CI de la base | check run `verify` = `completed / success` (API de GitHub, 2026-12-01T19:21:13Z) |
| Código del rediseño | `d88e6ece24d89c4e4e7c3c5fa011d0850e081129` |
| Rama del PR #37 | sin cambios (`feature/dialogos-dinamicos-integrados` sigue en `e140ae9`) |
| Backend `origin/develop` | `9b78244` (PR #107, pruebas Postman, 14:58). `e36827d` es ancestro. No se tocó. |
| Intervención concurrente | ninguna activa: la sesión que publicó `e140ae9` terminó a las 14:20 y MUNDO-24 no tenía visores conectados |

La corrección P1 (RV-11.3) llega con la base. Esta orden no la modifica.

## B. Diseño aplicado (Propuesta D)

- **Identidad**: existe identidad oficial (`DESIGN.md` + `public/images/prisaly-logo.png`). Se usaron sus valores
  (azul profundo `#052650`, azul banner `#073575`, interacción `#0755d9`, naranja de acción `#ff861b` solo para la
  acción principal y lo activo, fondo `#f4f6fa`, texto `#172b4d`), en tokens `--sim-*` del propio componente. No se
  tocaron los estilos globales ni se añadieron librerías.
- **Zonas**: A cabecera (logo, MUNDO-24, estado real de la conexión) · B contexto (título disponible, modalidad,
  contador real de conversaciones, ubicación) · C pestañas Recorrido / Caso / Libreta / Ayuda · D visor 16:9 · E panel
  de investigación plegable · F barra inferior (volver, estado, indicación contextual, desconectar).
- **Desviación del prototipo**: la navegación C es una fila de pestañas, no una columna lateral. El contenedor global
  de la aplicación limita el ancho a 1280 px, y con tres columnas el visor quedaba en 672×378 a 1920×1080.

## C. Matriz de tareas

| Fase | Resultado |
|---|---|
| UX-F0 | Línea base verificada. Rama creada desde `e140ae9`. Capturas «antes» con la imagen `e140ae9` real. |
| UX-F1 | Tokens oficiales en el componente; radios de 8/12 px, espaciado de 4 a 24 px, transiciones de 0,2 s y `prefers-reduced-motion`. |
| UX-F2 | Zonas A–F. El visor no se recrea: es el mismo `#visor` y el mismo reproductor. |
| UX-F3 | «Bienvenido a MUNDO-24 / Tu entorno de investigación académica» con el mismo `conectar()`. Solo estados reales (sin conexión, conectando, reconectando n de N, conectada, no confirmada). |
| UX-F4 | Lugares desde el recorrido visible: con caso aplicado, solo sus edificios y personajes, y nada hasta que la ciudad confirma `caso.configurar`. Estado pendiente / en curso / terminada derivado del progreso existente. «Caminar a…» envía la misma `avatar.irA`. Libreta vacía honesta. Nombres unificados (Hospital Central, Comisaría Sectorial, Fiscalía de Turno) sin cambiar ningún identificador. |
| UX-F5 | Overlay: `max-height: max(40%, 9.5rem)`, texto con desplazamiento interno (sin recorte) y «Terminar conversación» en la última intervención (avanzar + cerrar, operaciones existentes). Bloqueo de entrada, Esc, foco y una sola instancia, igual que antes. |
| UX-F6 | Seis resoluciones medidas en Chrome real (tabla D). Navegación con teclado verificada en pruebas. |
| UX-F7 | 904/904 pruebas, compilación de producción, TypeScript, despliegue en el QA aislado y capturas reales. |

## D. Pruebas y medidas

**Automatizadas (locales, pasos del CI `frontend-ci`):** `check:urls` OK · `tsc` de la app OK · `tsc` de las pruebas
OK · `npm test -- --browsers=ChromeHeadless`: **904/904** (897 previas + 7 nuevas) · `npm run build`: OK, con aviso de
presupuesto (CSS del componente: 7,81 kB; el aviso salta a partir de 4 kB y el error a partir de 8 kB).

**CI remoto: NO EJECUTADO.** El workflow solo se dispara con un `pull_request` hacia `develop`, y la orden no autoriza
ese PR.

**Overlay con MUNDO-24 real** (texto de 354 caracteres, Chrome a DPR 1):

| Resolución | Vídeo | Panel / vídeo | Botones visibles | Desborde horizontal |
|---|---|---|---|---|
| 1366×768 antes (`e140ae9`) | 1136×580 | **0,55** | sí | no |
| 1920×1080 | 896×504 | 0,38 | sí | no |
| 1366×768 | 782×440 | 0,38 | sí | no |
| 1280×720 | 697×392 | 0,39 | sí | no |
| 1024×768 | 782×440 | 0,38 | sí | no |
| 768×1024 | 673×379 | 0,40 | sí | no |
| 375×812 | 325×183 | panel bajo el vídeo (comportamiento móvil previo) | sí | no |

**Regresiones obligatorias de R1**, físicas con MUNDO-24 sobre la imagen `d88e6ec` (registro en
`regresiones-finales.txt`):

| # | Caso | Resultado |
|---|---|---|
| 1 | Salir al portal con una conversación abierta y reentrar | Escena reiniciada fuera, avatar camina hasta la puerta del Hospital. Progreso de conversaciones en 0 (limitación conocida). |
| 2 | Salir desde el interior sin conversación | Al reentrar, el avatar se desplaza (Plaza Central confirmada). |
| 3 | Reingresar desde la ciudad | Reconexión y desplazamiento correctos. |
| 4 | Reconectar dentro de la misma página | «Plaza Central recuperada» (`estado.restaurar`) y el avatar vuelve a caminar (fotogramas distintos tras W). |
| 5 | Recuperar el control al cerrar el overlay | Foco en el visor, el avatar retrocede con S y el contador pasa a 1 de 2. |
| 6 | Vista previa docente | Conecta, aplica el caso (Hospital Central y Comisaría Sectorial), muestra los personajes y «Volver al panel docente» lleva a `/dashboard`. |
| 7 | Aislamiento entre casos e intentos | Solo automatizado: pruebas de `simulador-unreal-academico.spec.ts` y la prueba RV-11.3 de `e140ae9`, en verde. Sin prueba física con dos intentos distintos. |

No hay F5 automático ni persistencia nueva. Reiniciar el contexto visual no crea ningún intento.

## E. Limitaciones y defectos pendientes

1. Al volver al portal y reentrar se pierde el progreso de conversaciones de esa visita. La solución pertenece a A1 y queda fuera del alcance.
2. En EXPLORACION el título es «Caso situacional»: el portal todavía no tiene el título real (lo envía así desde antes). No se cambió.
3. Los mensajes de depuración de Unreal se ven sobre el vídeo. Fuera del alcance.
4. A 1920 px el visor llega a 896×504 por el contenedor global de 1280 px. Ampliarlo exige tocar el diseño global (coordinación con FE-UX-01).
5. Plegar el panel no agranda el vídeo cuando el alto de la ventana es el que lo limita (por ejemplo, 1366×768).
6. Tras `zona.salio` la ubicación pasa a «En recorrido», pero la barra inferior conserva «Ubicación confirmada: Plaza Central.» hasta la siguiente confirmación. Defecto menor (P3).
7. Las indicaciones del interior del Hospital mencionan al «paciente» de la demostración también en modo caso. Es texto existente de las fichas y no se cambió porque afecta a personajes.
8. «Finalizar investigación» sigue solo en el portal, con su confirmación R2. El simulador lo indica, pero no lo replica.
9. Auditoría formal de contraste y lectura con lector de pantalla: NO EJECUTADAS.
10. El CSS del componente está cerca del límite de error del presupuesto (7,81 de 8 kB).

## F. Validación humana (pendiente de Dirección Central)

- **Imagen desplegada** en `prisaly-narrativa-qa` (Frontend): `prisaly-alineacion-frontend:d88e6ece24d89c4e4e7c3c5fa011d0850e081129`.
- **URL**: http://localhost:18375 → acceso de estudiante con código (Mailpit en http://localhost:18330).
- **Correo sintético**: `estudiante.ux02.validacion@prisaly.test`, no usado en ninguna prueba.
- **Actividad**: «Validación UX-02 MUNDO-24: herida en urgencias». Sesión `83915ff9-1ad1-4633-a4c9-0ac29ef852dc`, intento
  `ec764f56-2715-4e34-9fd7-93ac4c544810` en EXPLORACION. Límite: 2026-12-02 05:15 UTC (00:15, hora de Colombia). El primer
  diálogo de la médica tiene 354 caracteres para revisar el overlay.
- **MUNDO-24**: en marcha (paquete `MUNDO-24-Win64-b79df26`, D3D11, Wilbur 8898/8899).
- La actividad `estudiante.manual02@prisaly.test` no se tocó.

**Recuperación (volver a la imagen protegida `e140ae9`):** en `C:\Users\Heiner\prisaly-narrativa-qa`, poner
`PRISALY_FRONTEND_SHA=e140ae9744dcb8807baf63729e9786ed759c30b9` en `.env` y ejecutar
`docker compose -p prisaly-narrativa-qa -f compose.yaml -f compose.narrativa.yaml -f compose.integracion.yaml up -d --no-deps frontend`.
La imagen `e140ae9` se conserva. El Backend, PostgreSQL, dc105 y Staging no cambiaron.

## Capturas

`antes/` (imagen `e140ae9`, 1366×768): 01 conexión · 02 conectado · 03 conversación con texto largo (55 %) · 04 última
intervención con «Siguiente diálogo».

`despues/` (imagen `d88e6ec`): 01 conexión · 02 conectado · 03 interior · 04 conversación con texto largo · 05
«Terminar conversación» · 06 control recuperado · 07 libreta vacía · 08 panel Caso · 09 panel Ayuda · 10 panel
plegado · 11 R1 · 12 R4 · 13 R6 · `R-<resolución>-conversacion` para las seis resoluciones.
