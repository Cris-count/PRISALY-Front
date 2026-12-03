import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/**
 * Iniciales a partir del nombre confirmado por el servidor (máximo dos: primera y última palabra).
 * Nunca inventa una identidad: sin nombre devuelve cadena vacía y el avatar muestra un icono neutro.
 */
export function inicialesDe(nombre: string | null | undefined): string {
  const palabras = (nombre ?? '').trim().split(/\s+/u).filter(Boolean);
  if (palabras.length === 0) return '';
  const primera = Array.from(palabras[0])[0] ?? '';
  const ultima = palabras.length > 1 ? (Array.from(palabras[palabras.length - 1])[0] ?? '') : '';
  return (primera + ultima).toLocaleUpperCase('es');
}

/** Avatar con iniciales (DC-UX-LIVING-02, V2). Decorativo: el nombre se presenta siempre como texto aparte. */
@Component({
  selector: 'app-avatar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'lx-avatar',
    '[class.lx-avatar--lg]': "tamano() === 'grande'",
    'aria-hidden': 'true',
  },
  template: `@if (iniciales()) {
      {{ iniciales() }}
    } @else {
      <svg
        viewBox="0 0 24 24"
        width="55%"
        height="55%"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
      >
        <path d="M20 21a8 8 0 0 0-16 0M12 13a5 5 0 1 0 0-10 5 5 0 0 0 0 10" />
      </svg>
    }`,
})
export class Avatar {
  readonly nombre = input<string | null | undefined>('');
  readonly tamano = input<'normal' | 'grande'>('normal');
  protected readonly iniciales = computed(() => inicialesDe(this.nombre()));
}
