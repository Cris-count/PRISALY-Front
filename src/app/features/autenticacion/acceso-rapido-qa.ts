import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { API_CONFIG, construirUrlApi } from '../../core/config/api.config';
import { CredencialPersonalMemoria } from './m1-personal-memoria';

type RolQa = 'administrador' | 'docente' | 'estudiante';

/**
 * DC-UX-LIVING-02 (V3). Atajo de QA local extraído de la antigua pantalla de selección de rol (que se
 * retiró: `/acceso` redirige a la escena unificada de `/login`). Solo existe en builds que declaran
 * `accesoRapidoQa`; el servidor usa el login y el código oficiales con cuentas ficticias de QA y
 * además lo mantiene desactivado por defecto. No hay contraseñas incrustadas ni permisos en cliente.
 */
@Component({
  selector: 'app-acceso-rapido-qa',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<section
    class="acceso-rapido-qa"
    aria-labelledby="titulo-qa"
    data-prueba="acceso-rapido-qa"
  >
    <h2 id="titulo-qa" class="lx-ceja">Acceso rápido de pruebas</h2>
    <div class="lx-grupo-acciones">
      <button
        type="button"
        class="lx-boton lx-boton--secundario lx-boton--sm"
        (click)="entrarQa('administrador')"
        [disabled]="enCurso() !== null"
        data-prueba="qa-administrador"
      >
        {{ enCurso() === 'administrador' ? 'Ingresando…' : 'Administrador' }}
      </button>
      <button
        type="button"
        class="lx-boton lx-boton--secundario lx-boton--sm"
        (click)="entrarQa('docente')"
        [disabled]="enCurso() !== null"
        data-prueba="qa-docente"
      >
        {{ enCurso() === 'docente' ? 'Ingresando…' : 'Docente' }}
      </button>
      <button
        type="button"
        class="lx-boton lx-boton--secundario lx-boton--sm"
        (click)="entrarQa('estudiante')"
        [disabled]="enCurso() !== null"
        data-prueba="qa-estudiante"
      >
        {{ enCurso() === 'estudiante' ? 'Ingresando…' : 'Estudiante' }}
      </button>
    </div>
    @if (errorQa()) {
      <p class="lx-error-campo" role="alert" data-prueba="qa-error">{{ errorQa() }}</p>
    }
  </section>`,
})
export class AccesoRapidoQa {
  private readonly http = inject(HttpClient);
  private readonly api = inject(API_CONFIG);
  private readonly memoria = inject(CredencialPersonalMemoria);
  private readonly router = inject(Router);

  protected readonly enCurso = signal<RolQa | null>(null);
  protected readonly errorQa = signal('');

  protected entrarQa(rol: RolQa): void {
    this.enCurso.set(rol);
    this.errorQa.set('');
    if (rol === 'estudiante') {
      // Si el navegador ya tiene una sesión estudiantil válida (cookie M1), no se pide otro código.
      this.http
        .get(construirUrlApi(this.api, 'v1/estudiantes/convocatorias'), { withCredentials: true })
        .subscribe({
          next: () => void this.router.navigate(['/estudiante/portal']),
          error: () =>
            this.http
              .post(construirUrlApi(this.api, 'v1/qa/acceso-rapido/estudiante'), null, {
                withCredentials: true,
              })
              .subscribe({
                next: () => void this.router.navigate(['/estudiante/portal']),
                error: (e: { status?: number }) => this.fallo(e?.status),
              }),
        });
      return;
    }
    this.http
      .post<{ accessToken?: unknown }>(
        construirUrlApi(this.api, `v1/qa/acceso-rapido/personal/${rol}`),
        null,
      )
      .subscribe({
        next: (r) => {
          if (typeof r?.accessToken !== 'string') return this.fallo();
          // El token lo emitió el login oficial; la sesión se confirma con GET /v1/personal/me al navegar.
          this.memoria.guardar(r.accessToken);
          void this.router.navigate(['/dashboard']);
        },
        error: (e: { status?: number }) => this.fallo(e?.status),
      });
  }

  private fallo(estado?: number): void {
    this.enCurso.set(null);
    this.errorQa.set(
      estado === 429
        ? 'Se alcanzó el límite oficial de códigos para esta cuenta (5 cada 15 minutos). Espera unos minutos y vuelve a intentarlo.'
        : estado === 503
          ? 'Esta cuenta de pruebas no está configurada en el servidor.'
          : 'No fue posible iniciar el acceso de pruebas. Inténtalo de nuevo en unos minutos.',
    );
  }
}
