import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AmbienteVisual, debeAhorrar } from './ambiente-visual';

@Component({ template: '' })
class Vacia {}

/** DC-UX-LIVING-02 (V3): pausa con la pestaña oculta y ahorro gráfico (Pixel Streaming). */
describe('AmbienteVisual', () => {
  const raiz = document.documentElement;
  afterEach(() => raiz.classList.remove('lx-pausa', 'lx-ahorro'));

  it('debeAhorrar: simulador, ahorro de datos o transparencia reducida', () => {
    const base = { ahorroDatos: false, transparenciaReducida: false };
    expect(debeAhorrar({ ...base, url: '/dashboard' })).toBeFalse();
    expect(debeAhorrar({ ...base, url: '/simulador-unreal?sesion=1' })).toBeTrue();
    expect(debeAhorrar({ ...base, url: '/simulador-unreal-otro' })).toBeFalse();
    expect(
      debeAhorrar({ url: '/login', ahorroDatos: true, transparenciaReducida: false }),
    ).toBeTrue();
    expect(
      debeAhorrar({ url: '/login', ahorroDatos: false, transparenciaReducida: true }),
    ).toBeTrue();
  });

  it('activa el ahorro gráfico al abrir el simulador y lo retira al salir', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'simulador-unreal', component: Vacia },
          { path: 'login', component: Vacia },
        ]),
      ],
    });
    TestBed.inject(AmbienteVisual).iniciar();
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/login');
    expect(raiz.classList.contains('lx-ahorro')).toBeFalse();
    await router.navigateByUrl('/simulador-unreal');
    expect(raiz.classList.contains('lx-ahorro')).toBeTrue();
    await router.navigateByUrl('/login');
    expect(raiz.classList.contains('lx-ahorro')).toBeFalse();
  });

  it('pausa los efectos mientras la pestaña está oculta', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const visibilidad = spyOnProperty(document, 'visibilityState').and.returnValue('visible');
    TestBed.inject(AmbienteVisual).iniciar();
    expect(raiz.classList.contains('lx-pausa')).toBeFalse();
    visibilidad.and.returnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(raiz.classList.contains('lx-pausa')).toBeTrue();
    visibilidad.and.returnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(raiz.classList.contains('lx-pausa')).toBeFalse();
  });

  it('se inicia una sola vez y limpia sus clases al destruirse', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const escuchar = spyOn(document, 'addEventListener').and.callThrough();
    const ambiente = TestBed.inject(AmbienteVisual);
    ambiente.iniciar();
    ambiente.iniciar();
    expect(escuchar.calls.allArgs().filter(([tipo]) => tipo === 'visibilitychange').length).toBe(1);
    raiz.classList.add('lx-pausa', 'lx-ahorro');
    TestBed.resetTestingModule();
    expect(raiz.classList.contains('lx-pausa')).toBeFalse();
    expect(raiz.classList.contains('lx-ahorro')).toBeFalse();
  });
});
