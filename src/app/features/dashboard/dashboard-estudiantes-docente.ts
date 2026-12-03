import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PanelEstudiantesDocente } from '../academico/panel-estudiantes-docente';
import { crearModoDocenteOperativo } from './navegacion-rol';
import { CabeceraModulo } from './cabecera-modulo';
import { DASHBOARD_SECCIONES } from './dashboard-secciones';

/**
 * DC-CIERRE-DOCENTE-01 · Sección «Estudiantes» del espacio docente: buscar por nombre o correo y
 * registrar estudiantes con el contrato `/v1/personal/estudiantes`. Misma identidad visual que las
 * demás secciones docentes; sin datos simulados.
 */
@Component({
  selector: 'app-dashboard-estudiantes-docente',
  imports: [RouterLink, PanelEstudiantesDocente, CabeceraModulo],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (operativo()) {
      <main class="lx-modulo espacio-docente" data-modulo="estudiantes">
        <app-cabecera-modulo
          titulo="Estudiantes"
          descripcion="Busca a tus estudiantes por nombre o correo y registra a los que aún no tienen cuenta."
          [icono]="icono"
        />
        <app-panel-estudiantes-docente />
      </main>
    } @else {
      <div class="convocatorias" data-modulo="estudiantes">
        <a class="regreso" routerLink="/dashboard">← Volver al dashboard</a>
        <header class="banner-convocatorias">
          <div class="texto-banner">
            <p class="ceja">GESTIÓN DOCENTE</p>
            <h1>Estudian<span>tes</span></h1>
            <p>Consulta y registra a los estudiantes que convocarás a tus sesiones.</p>
            <span class="trazo" aria-hidden="true"></span>
          </div>
          @if (operativo()) {
            <p class="identidad">Sesión docente verificada por el servidor</p>
          } @else {
            <p class="identidad">Sin sesión docente autenticada</p>
          }
        </header>
        <app-panel-estudiantes-docente />
      </div>
    }
  `,
  styleUrls: ['./dashboard-convocatorias.css'],
})
export class DashboardEstudiantesDocente {
  protected readonly operativo = crearModoDocenteOperativo();
  protected readonly icono =
    DASHBOARD_SECCIONES.find((s) => s.ruta === 'estudiantes')?.icono ?? null;
}
