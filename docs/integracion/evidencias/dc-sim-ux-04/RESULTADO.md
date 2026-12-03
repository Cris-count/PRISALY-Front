# DC-SIM-UX-04 · Validación del overlay de conversación con MUNDO-24 real

Fecha: 2026-12-01. QA narrativo aislado (http://localhost:18375), MUNDO-24 paquete autónomo `b79df26` en D3D11, señalización Wilbur en 127.0.0.1. Backend desplegado sin cambios: solo se consumió, sin operaciones Git sobre él.

**Versiones**
- `dfe8f8d`: overlay original (respaldo).
- `d1c1a60`: candidato validado.
- `0f474cf`: corrección de un defecto encontrado en esta validación.

**Actividad:** estudiante `estudiante.manual02@prisaly.test`, caso «Prueba manual MUNDO-24: herida en urgencias» (`f914ffd0…`), guion v1 `8ad57ac4…`, sesión `484ca2de…`. La sesión estaba creada y convocada pero sin abrir; solo se abrió (`PATCH …/estado` → `EnCurso`).

## Resultados (prueba automatizada en el navegador integrado, no manual)

| Comprobación | Resultado | Evidencia |
|---|---|---|
| Diálogo superpuesto sobre el vídeo | Sí: panel dentro de la escena del visor, encima del vídeo de Pixel Streaming | `1-…`, `2-…`, `4-…` |
| Personaje visible | Sí: la médica y el oficial quedan por encima del panel (ocupa el tercio inferior) | `1-…`, `4-…` |
| Nombre, cargo y texto | «Dra. Lucía Campos · Médica de urgencias · Hospital Central» y «Agente Marcos Gil · Oficial de guardia · Comisaría Sectorial», con los textos del guion publicado | capturas y DOM |
| Contador | «Conversación · 1 de 2» → «2 de 2» → «Completada» | `1-…`, `2-…`, `3-…` |
| Cámara y animación | Unreal: `Camara: Exploracion -> Conversacion`, animación `hablar`; al cerrar `idle`, `camara.liberar`, `Conversacion -> Exploracion` | `unreal-extracto.log` |
| Bloqueo del movimiento | Con el panel abierto, W mantenida 2 s y 15 pulsaciones: 0 registros `PrisalyVelocidadTeclado` | `unreal-extracto.log` |
| Recuperación del control | Al cerrar, el foco vuelve al visor y el avatar se mueve (`PrisalyVelocidadTeclado recto 264.0 cm/s`) | `unreal-extracto.log` |
| Panel único | 1 panel abierto, 0 tras cerrar | DOM |
| Guion autorizado | Mismo guion fijado en el intento (P1, versión 1, `8ad57ac4`) | portal y overlay |

## Defecto corregido (`0f474cf`)

Con MUNDO-24 real, el aviso del visor «Continúa el diálogo en el panel de conversación» aparecía debajo del panel superpuesto, como una franja visible bajo el overlay en `1-…`. Con la conversación abierta ya no se muestra: el diálogo está sobre el vídeo. Verificado en la Comisaría: aviso vacío y un único panel (`4-…`). Pruebas: 889/889.

## Incidencia de entorno (no del overlay)

A las 11:50 el primer intento de conexión cerró MUNDO-24 con `DXGI_ERROR_DEVICE_REMOVED` (D3D11, informe `ReportGPUCrash`; `incidencia-gpu-1150.log`). Antes, el equipo se había reiniciado sin apagado limpio (11:08) y había cambiado dos veces de fuente de alimentación (11:22). Relanzado con el mismo lanzador, funcionó sin errores durante toda la validación.

## Limitaciones

- El teclado se simuló desde el navegador integrado (W mantenida mediante `keydown`/`keyup`). La validación física con teclado y ratón queda pendiente.
- El progreso de las conversaciones del recorrido se guarda en memoria de la página y se reinicia al recargar (comportamiento previo).
