Título: feat(dialogos): diálogos dinámicos integrados — Case Builder, R2, MUNDO-24, overlay y RF-22
Base: `develop` ← `feature/dialogos-dinamicos-integrados` (`ea8ee65` o el SHA final de la rama). **Draft.** No fusionar todavía.
Enlace: https://github.com/Cris-count/PRISALY-Front/compare/develop...feature/dialogos-dinamicos-integrados?expand=1

## Relación
Backend compatible: PRISALY-Backen `develop` `e36827d` (PR #105 y #106 fusionados; contrato `bd0052-v013-integral-dc92-sim`, V025/V026).

## Resumen funcional
- **Case Builder:** guardar, recuperar y publicar el guion (`POST …/narrativa/publicar`).
- **Portal:** P2, P1 y «Finalizar investigación» (P3) con confirmación (R2). El recorrido tradicional `SIN_FASES` no cambia.
- **Visor MUNDO-24:** sobre Pixel Streaming 2, con el perfil `narrativa-qa-sim` (solo QA aislado).
- **Overlay:** conversación superpuesta al vídeo, con nombre, cargo, texto y contador. Bloquea el teclado del juego y devuelve el control al cerrar.
- **RF-22:** las sesiones vencidas se muestran como «Plazo vencido» con «Retomar mi intento», y los mensajes de error son veraces (403 y 409).

## Pruebas realmente ejecutadas
- `ng test`: 896/896.
- Pasos de `frontend-ci.yml` en local: `check:urls`, `tsc` de app y de pruebas, `ng build` de producción, sin errores.
- Recorridos reales en el QA aislado con MUNDO-24: `docs/integracion/evidencias/dc-sim-ux-04/` y `docs/integracion/evidencias/dc-cierre-integral-01/INFORME-CIERRE.md` (matriz DIA 28/28 acreditada).

## Limitaciones
- La validación física humana del overlay está pendiente.
- El progreso de las conversaciones del recorrido se guarda en memoria de la página.
- El reloj del navegador solo decide la presentación del plazo; el Backend decide la acción.

## Recuperación
Volver a `develop` `228b430`. Imágenes de respaldo en el QA: `dfe8f8d`, `d1c1a60`, `0f474cf`, `4ed5aa3`.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
