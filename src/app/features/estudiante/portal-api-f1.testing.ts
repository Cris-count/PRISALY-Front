import { of, throwError } from 'rxjs';

import { FalloPortal, IntentosPropios } from './portal-estudiante.api';

/**
 * DC-CIERRE-F1-01 · respuestas por defecto de C3, C2a y C1 para las pruebas que simulan solo una parte del API del
 * portal: sin perfil (texto genérico), sin intentos propios y sin expediente (título genérico).
 */
export const API_F1_POR_DEFECTO = {
  perfil: () => throwError(() => new FalloPortal(501, 'ESTUDIANTE_ACCESS_PENDING_CONTRACT')),
  intentosPropios: () => of<IntentosPropios>({ ahoraServidor: new Date().toISOString(), intentos: [] }),
  expediente: () => throwError(() => new FalloPortal(404, 'EXPEDIENTE_NO_DISPONIBLE')),
};
