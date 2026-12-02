import { ConvocatoriaEstudiante, IntentoPropio } from './portal-estudiante.api';
import { estadoTarjeta, IntentosConvocatoria } from './portal-estudiante';

/** DC-CIERRE-FUNCIONAL-04: estados visibles de las tarjetas del portal (datos simulados). */
describe('DC-CIERRE-FUNCIONAL-04 estadoTarjeta', () => {
  const conv = (estadoSesion: string): ConvocatoriaEstudiante => ({
    idConvocatoria: 'c1',
    idSesion: '11111111-1111-4111-8111-111111111111',
    idCaso: 'k',
    estadoSesion,
    inicioPrevisto: null,
    finPrevisto: null,
    tiempoMaximoParticipacionSegundos: 1800,
  });
  const intentos = (estado: IntentosConvocatoria['estado']): IntentosConvocatoria => ({
    vigente: { numeroIntento: 1 } as IntentoPropio,
    estado,
    repeticion: false,
    total: 1,
  });

  it('presenta Programada, Disponible, En curso, Tiempo agotado, Finalizada y Cerrada', () => {
    expect(estadoTarjeta(conv('SinIniciar'), null, false)).toBe('Programada');
    expect(estadoTarjeta(conv('EnCurso'), null, false)).toBe('Disponible');
    expect(estadoTarjeta(conv('EnCurso'), intentos('EnCurso'), false)).toBe('En curso');
    expect(estadoTarjeta(conv('EnCurso'), intentos('TiempoAgotado'), false)).toBe('Tiempo agotado');
    expect(estadoTarjeta(conv('Finalizado'), intentos('Finalizada'), false)).toBe('Finalizada');
    expect(estadoTarjeta(conv('Finalizado'), null, false)).toBe('Cerrada');
    // Plazo vencido sin intento: ya no admite primeros inicios; con intento vigente se puede retomar.
    expect(estadoTarjeta(conv('EnCurso'), null, true)).toBe('Cerrada');
    expect(estadoTarjeta(conv('EnCurso'), intentos('EnCurso'), true)).toBe('En curso');
  });
});
