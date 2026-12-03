import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, inject } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';

/** Condiciones que activan el modo de ahorro gráfico (`lx-ahorro`). */
export interface CondicionesAhorro {
  readonly url: string;
  /** `navigator.connection.saveData` (preferencia del usuario de ahorrar datos). */
  readonly ahorroDatos: boolean;
  /** `prefers-reduced-transparency: reduce`. */
  readonly transparenciaReducida: boolean;
}

/**
 * Ahorro gráfico: el visor de MUNDO-24 (Pixel Streaming) necesita la GPU y la red, así que mientras
 * está abierto no se desenfoca ni se anima nada detrás; también si el usuario pide ahorrar datos o
 * reducir transparencias.
 */
export function debeAhorrar(c: CondicionesAhorro): boolean {
  const ruta = c.url.split(/[?#]/)[0];
  return ruta === '/simulador-unreal' || c.ahorroDatos || c.transparenciaReducida;
}

/**
 * DC-UX-LIVING-02 (V3). Coordina los efectos ambientales de la interfaz desde un único punto:
 * `lx-pausa` en `<html>` mientras la pestaña está oculta (las animaciones ambientales se detienen) y
 * `lx-ahorro` según `debeAhorrar`. El movimiento reducido lo resuelve CSS con `prefers-reduced-motion`.
 * No altera datos, sesión ni navegación.
 */
@Injectable({ providedIn: 'root' })
export class AmbienteVisual {
  private readonly doc = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private iniciado = false;

  iniciar(): void {
    if (this.iniciado) return;
    this.iniciado = true;
    const raiz = this.doc.documentElement;
    const ventana = this.doc.defaultView;
    const pausar = () => raiz.classList.toggle('lx-pausa', this.doc.visibilityState === 'hidden');
    this.doc.addEventListener('visibilitychange', pausar);
    this.destroyRef.onDestroy(() => {
      this.doc.removeEventListener('visibilitychange', pausar);
      raiz.classList.remove('lx-pausa', 'lx-ahorro');
    });
    pausar();

    const transparencia = ventana?.matchMedia?.('(prefers-reduced-transparency: reduce)');
    const conexion = (ventana?.navigator as { connection?: { saveData?: boolean } } | undefined)
      ?.connection;
    const evaluar = () =>
      raiz.classList.toggle(
        'lx-ahorro',
        debeAhorrar({
          url: this.router.url,
          ahorroDatos: conexion?.saveData === true,
          transparenciaReducida: transparencia?.matches === true,
        }),
      );
    transparencia?.addEventListener?.('change', evaluar);
    this.destroyRef.onDestroy(() => transparencia?.removeEventListener?.('change', evaluar));
    const sub = this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe(evaluar);
    this.destroyRef.onDestroy(() => sub.unsubscribe());
    evaluar();
  }
}
