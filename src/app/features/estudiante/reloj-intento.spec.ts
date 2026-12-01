import { TestBed } from '@angular/core/testing';
import { RelojIntento, avisoTiempo, formatoRestante, leerDatosReloj } from './reloj-intento';

/** DC-SIM-UX-03-R1 · reloj informativo del intento (OBS-03.2, OBS-04.5). */
describe('RelojIntento', () => {
  const I = '11111111-1111-4111-8111-111111111111';

  it('ancla el límite del servidor y corrige el desfase del reloj del navegador', () => {
    const cliente = Date.parse('2026-12-01T20:00:00Z');
    const d = leerDatosReloj(I, '2026-12-01T21:00:00Z', '2026-12-01T20:00:30Z', cliente)!;
    expect(d.limite).toBe(Date.parse('2026-12-01T21:00:00Z'));
    expect(d.desfase).toBe(30_000); // el servidor va 30 s por delante
    expect(leerDatosReloj(I, null, null)).toBeNull(); // sin límite no hay reloj inventado
    expect(leerDatosReloj(I, 'no-es-fecha', null)).toBeNull();
  });

  it('formatea el tiempo restante y nunca muestra negativos', () => {
    expect(formatoRestante(24 * 60_000 + 18_000)).toBe('24:18');
    expect(formatoRestante(3_909_000)).toBe('1:05:09');
    expect(formatoRestante(-5_000)).toBe('00:00');
  });

  it('avisos de 10, 5 y 1 minutos y de tiempo agotado, uno a la vez', () => {
    const u = [10, 5, 1];
    expect(avisoTiempo(11 * 60_000, u)).toBeNull();
    expect(avisoTiempo(9 * 60_000, u)).toBe('Quedan menos de 10 minutos del intento.');
    expect(avisoTiempo(4 * 60_000, u)).toBe('Quedan menos de 5 minutos del intento.');
    expect(avisoTiempo(30_000, u)).toBe('Queda menos de 1 minuto del intento.');
    expect(avisoTiempo(0, u)).toBe('El tiempo máximo del intento terminó.');
  });

  it('adapta los avisos a la duración real y no reinicia la cuenta al volver a registrar el mismo intento', () => {
    const reloj = TestBed.inject(RelojIntento);
    const ahora = Date.now();
    const limite = new Date(ahora + 8 * 60_000).toISOString();
    // Intento de 8 minutos en total: el aviso «menos de 10» no corresponde.
    reloj.registrar(I, limite, new Date(ahora).toISOString(), new Date(ahora).toISOString());
    expect(reloj.aviso()).toBeNull();
    const antes = reloj.restante()!;
    reloj.registrar(I, limite, new Date(ahora).toISOString()); // recarga / reconexión: mismo límite
    expect(Math.abs(reloj.restante()! - antes)).toBeLessThan(1000);
    expect(reloj.vencido()).toBeFalse();
    reloj.limpiar();
    expect(reloj.texto()).toBeNull();
  });

  it('quien abre un intento largo con menos de 10 minutos restantes ve el aviso', () => {
    const reloj = TestBed.inject(RelojIntento);
    const ahora = Date.now();
    reloj.registrar(I, new Date(ahora + 7 * 60_000).toISOString(), new Date(ahora).toISOString(), new Date(ahora - 60 * 60_000).toISOString());
    expect(reloj.aviso()).toBe('Quedan menos de 10 minutos del intento.');
    reloj.limpiar();
  });

  it('marca vencido cuando la hora del servidor alcanza el límite', () => {
    const reloj = TestBed.inject(RelojIntento);
    const ahora = Date.now();
    reloj.registrar(I, new Date(ahora - 1000).toISOString(), new Date(ahora).toISOString());
    expect(reloj.vencido()).toBeTrue();
    expect(reloj.aviso()).toBe('El tiempo máximo del intento terminó.');
    reloj.limpiar();
  });
});
