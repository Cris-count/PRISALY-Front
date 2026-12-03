import { FalloPortal } from './portal-estudiante.api';

/**
 * Mensaje claro para cada código tipado del servidor; el resto, mensaje genérico sin detalles técnicos.
 * `plazoVencido`: la acción se pidió sobre una convocatoria cuyo plazo ya terminó (RF-22).
 */
export function mensajePortal(e: unknown, plazoVencido = false): string {
  const f = e instanceof FalloPortal ? e : null;
  if (f?.estado === 401)
    return 'Tu sesión estudiantil terminó. Vuelve a ingresar con un nuevo código.';
  switch (f?.codigo) {
    case 'INICIO_NO_AUTORIZADO':
      // M5 no distingue el motivo (elegibilidad o plazo): solo se precisa cuando el plazo ya venció.
      return plazoVencido
        ? 'El plazo de esta sesión terminó: ya no se pueden iniciar intentos nuevos.'
        : 'No es posible iniciar el intento: la sesión no lo permite en este momento o tu convocatoria no está autorizada. Consulta con tu docente.';
    case 'REPETICION_NO_HABILITADA':
      return 'Ya realizaste esta actividad y tu docente no ha habilitado un nuevo intento.';
    case 'REVISION_OBSOLETA':
      return 'Tu respuesta cambió en otra ventana. Recargamos el intento para que continúes.';
    case 'INTENTO_NO_ENCONTRADO':
      return 'No encontramos ese intento entre los tuyos.';
    case 'TIEMPO_VENCIDO':
    case 'LIMITE_TEMPORAL_VENCIDO':
      return 'El tiempo máximo del intento terminó.';
    case 'INTENTO_FINALIZADO':
      return 'Este intento ya fue finalizado.';
    case 'CUESTIONARIO_NO_INICIADO':
      return 'Primero finaliza la investigación para poder responder el cuestionario.';
    case 'EXPLORACION_CERRADA':
      return 'La investigación de este intento ya terminó; continúa con el cuestionario.';
  }
  if (f?.estado === 403) return 'No tienes acceso a esta sesión.';
  if (f?.estado === 409) return 'La operación no es posible en el estado actual del intento.';
  return 'El servicio no está disponible en este momento. Inténtalo de nuevo.';
}
