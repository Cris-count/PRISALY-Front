import { environment as qa } from './environment.dc106-qa';
import { URL_SENALIZACION_LOCAL } from './senalizacion-unreal';
import type { ConfiguracionVisorUnreal } from '../app/features/simulador/unreal/configuracion-unreal';

/**
 * DC-DIA-INTEGRACION-04 · Solo el QA narrativo aislado `prisaly-narrativa-qa` (http://localhost:18375).
 * Visor 3D contra la señalización local Pixel Streaming 2 (Wilbur UE5.8, player ws://127.0.0.1:8898, streamer 8899,
 * ID `PRISALY-LAB-03`) y MUNDO-24 con `-PrisalySesion=ses-lab-ps2-0001`. Sin credenciales; no usar en dc105 ni Staging.
 * Los valores se escriben aquí (no se importa `SESION_VISUAL_LOCAL`): `configuracion-unreal.ts` importa este entorno
 * y el import circular dejaría la asignación sin definir.
 */
export const environment = {
  ...qa,
  /**
   * DC-CIERRE-DOCENTE-02: este QA es el candidato con correo real (Gmail). El Backend retira el endpoint de acceso
   * rápido (`PRISALY_QA_ACCESO_RAPIDO_ENABLED=false`) y el portal tampoco muestra el bloque «Acceso rápido QA».
   */
  accesoRapidoQa: false,
  /** DC-CIERRE-EVALUACION-FINAL-02: recuperación auditada de valores (Backend con V027 y su interruptor). */
  capacidadesBackend: { ...qa.capacidadesBackend, recuperacionValores: true },
  simuladorUnrealLocal: true,
  simuladorUnreal: {
    origenVisor: 'http://localhost:18375',
    asignacion: {
      urlSenalizacion: URL_SENALIZACION_LOCAL,
      streamerId: 'PRISALY-LAB-03',
      sesion: 'ses-lab-ps2-0001',
      casoId: 'caso-lab-demo',
    },
  } as ConfiguracionVisorUnreal,
};
