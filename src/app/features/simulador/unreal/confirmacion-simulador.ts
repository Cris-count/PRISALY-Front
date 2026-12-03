import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, input, output, viewChild } from '@angular/core';

/**
 * DC-SIM-UX-03-R1 (OBS-04.7, OBS-04.8) · Confirmación sobre el simulador: centrada, con foco en la opción segura y Esc
 * para cancelar. No ejecuta nada por sí misma: la página decide qué operación existente llamar.
 */
@Component({
  selector: 'app-confirmacion-simulador',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="fondo" (keydown.escape)="cancelar.emit()">
      <section class="caja" role="alertdialog" aria-modal="true" [attr.aria-labelledby]="'conf-' + id()" [attr.aria-describedby]="'conf-txt-' + id()"
        [attr.data-prueba]="'confirmacion-' + id()">
        <h2 [id]="'conf-' + id()">{{ titulo() }}</h2>
        <div [id]="'conf-txt-' + id()" class="texto">
          @for (linea of lineas(); track $index) { <p>{{ linea }}</p> }
        </div>
        @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
        <div class="botones">
          <button type="button" #seguro (click)="cancelar.emit()" [disabled]="ocupado()">{{ textoCancelar() }}</button>
          <button type="button" class="principal" (click)="confirmar.emit()" [disabled]="ocupado()">{{ ocupado() ? textoOcupado() : textoConfirmar() }}</button>
        </div>
      </section>
    </div>
  `,
  styles: `
    .fondo { position: fixed; inset: 0; z-index: 50; display: grid; place-items: center; padding: 16px; background: rgb(6 22 43 / 0.55); }
    .caja { width: min(100%, 34rem); display: grid; gap: 12px; padding: 24px 28px; border-radius: 20px; background: #fff; color: #0f2440;
      box-shadow: 0 12px 32px rgb(0 0 0 / 0.3); }
    h2 { margin: 0; font-size: 1.25rem; white-space: normal; }
    .texto { display: grid; gap: 6px; font-size: 0.9375rem; line-height: 1.5; }
    p { margin: 0; }
    .error { padding: 8px 12px; border: 1px solid #f1b0a8; border-radius: 8px; background: #fdecea; color: #8a1c12; }
    .botones { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
    button { min-height: 2.5rem; padding: 8px 20px; border: 1px solid #8ea2bd; border-radius: 999px; background: #fff; color: #0b315e; font: inherit; font-weight: 600; cursor: pointer; }
    button.principal { border-color: #ffa126; background: #ffa126; color: #201000; font-weight: 700; }
    button:disabled { opacity: 0.55; cursor: default; }
    button:focus-visible { outline: 3px solid #b45309; outline-offset: 2px; }
  `,
})
export class ConfirmacionSimulador {
  readonly id = input.required<string>();
  readonly titulo = input.required<string>();
  readonly lineas = input<readonly string[]>([]);
  readonly textoConfirmar = input('Confirmar');
  readonly textoCancelar = input('Cancelar');
  readonly textoOcupado = input('Procesando…');
  readonly ocupado = input(false);
  readonly error = input<string | null>(null);
  readonly confirmar = output<void>();
  readonly cancelar = output<void>();
  private readonly seguro = viewChild<ElementRef<HTMLButtonElement>>('seguro');

  constructor() {
    afterNextRender(() => this.seguro()?.nativeElement.focus());
  }
}
