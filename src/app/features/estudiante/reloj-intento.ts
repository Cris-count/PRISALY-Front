import { DestroyRef, Injectable, NgZone, computed, inject, signal } from '@angular/core';

/**
 * DC-SIM-UX-03-R1 (OBS-03.2, OBS-04.5) · Reloj informativo del intento académico.
 *
 * Una sola fuente para el portal, el simulador y el modo inmersivo: el vencimiento es el `limiteTemporal` que M5 fijó
 * en el intento (inicio + tiempo máximo, acotado por la sesión), nunca una cuenta que empiece al abrir un componente.
 * La diferencia entre el reloj del navegador y el del servidor se corrige con `ahoraServidor` de la misma respuesta,
 * así que recargar, navegar, reconectar o cambiar a pantalla completa no reinicia nada: cada lectura del servidor
 * vuelve a anclar el mismo límite. Es solo informativo: el Backend sigue decidiendo (p. ej. 409
 * LIMITE_TEMPORAL_VENCIDO al entrar al cuestionario después del límite).
 */
export interface DatosRelojIntento {
  readonly idIntento: string;
  /** Instante del límite (ms desde epoch, UTC). */
  readonly limite: number;
  /** ms que hay que sumar a `Date.now()` para obtener la hora del servidor. */
  readonly desfase: number;
}

/** Umbrales de aviso (minutos). Solo se usan los menores que la duración total del intento (límite − inicio). */
export const UMBRALES_AVISO_MIN = [10, 5, 1] as const;

export function leerDatosReloj(
  idIntento: string,
  limiteTemporal: string | null | undefined,
  ahoraServidor: string | null | undefined,
  ahoraCliente = Date.now(),
): DatosRelojIntento | null {
  const limite = limiteTemporal ? Date.parse(limiteTemporal) : NaN;
  if (Number.isNaN(limite)) return null;
  const servidor = ahoraServidor ? Date.parse(ahoraServidor) : NaN;
  return { idIntento, limite, desfase: Number.isNaN(servidor) ? 0 : servidor - ahoraCliente };
}

/** «1:05:09» o «24:18». Nunca negativo. */
export function formatoRestante(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const dos = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${dos(m)}:${dos(s)}` : `${dos(m)}:${dos(s)}`;
}

/** Aviso vigente para el tiempo restante; null si no corresponde ninguno. */
export function avisoTiempo(restante: number, umbrales: readonly number[]): string | null {
  if (restante <= 0) return 'El tiempo máximo del intento terminó.';
  const vigente = [...umbrales].sort((a, b) => a - b).find((u) => restante <= u * 60_000);
  if (vigente === undefined) return null;
  return vigente === 1 ? 'Queda menos de 1 minuto del intento.' : `Quedan menos de ${vigente} minutos del intento.`;
}

@Injectable({ providedIn: 'root' })
export class RelojIntento {
  private readonly zona = inject(NgZone);
  private readonly datos = signal<DatosRelojIntento | null>(null);
  private readonly umbrales = signal<readonly number[]>([]);
  readonly ahora = signal(Date.now());
  private temporizador: ReturnType<typeof setInterval> | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.detener());
  }

  readonly intento = computed(() => this.datos()?.idIntento ?? null);
  /** ms restantes según la hora del servidor; null sin intento registrado. */
  readonly restante = computed(() => {
    const d = this.datos();
    return d ? d.limite - (this.ahora() + d.desfase) : null;
  });
  readonly vencido = computed(() => {
    const r = this.restante();
    return r !== null && r <= 0;
  });
  readonly texto = computed(() => {
    const r = this.restante();
    return r === null ? null : formatoRestante(r);
  });
  readonly aviso = computed(() => {
    const r = this.restante();
    return r === null ? null : avisoTiempo(r, this.umbrales());
  });
  readonly limite = computed(() => {
    const d = this.datos();
    return d ? new Date(d.limite) : null;
  });

  /**
   * Ancla el reloj con una respuesta del servidor (intento o fase). Ignora datos sin límite válido. `inicio` (inicio del
   * intento o de su exploración) adapta los avisos a la duración real: un intento de 8 minutos no anuncia «menos de
   * 10». Sin inicio se usan todos los umbrales.
   */
  registrar(
    idIntento: string,
    limiteTemporal: string | null | undefined,
    ahoraServidor: string | null | undefined,
    inicio?: string | null,
  ): void {
    const nuevos = leerDatosReloj(idIntento, limiteTemporal, ahoraServidor);
    if (!nuevos) return;
    const desde = inicio ? Date.parse(inicio) : NaN;
    const duracion = Number.isNaN(desde) ? Infinity : nuevos.limite - desde;
    const umbrales = UMBRALES_AVISO_MIN.filter((u) => u * 60_000 < duracion);
    const previo = this.datos();
    if (!previo || previo.idIntento !== idIntento || !Number.isNaN(desde)) this.umbrales.set(umbrales);
    this.datos.set(nuevos);
    this.ahora.set(Date.now());
    this.iniciar();
  }

  /** Al cerrar sesión o salir del intento: sin reloj residual de otro intento. */
  limpiar(): void {
    this.datos.set(null);
    this.umbrales.set([]);
    this.detener();
  }

  private iniciar(): void {
    if (this.temporizador) return;
    this.temporizador = this.zona.runOutsideAngular(() =>
      setInterval(() => this.zona.run(() => this.ahora.set(Date.now())), 1000),
    );
  }

  private detener(): void {
    if (this.temporizador) clearInterval(this.temporizador);
    this.temporizador = null;
  }
}
