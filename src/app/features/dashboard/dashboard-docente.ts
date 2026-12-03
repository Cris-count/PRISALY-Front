import { crearModoDocenteOperativo } from './navegacion-rol';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { DashboardSeccion } from './dashboard-secciones';
import { VISTAS_DOCENTES } from './docente-vistas';
import { DashboardSesiones } from './dashboard-sesiones';
import { DashboardConvocatorias } from './dashboard-convocatorias';
import { EstadoPanel } from './estado-panel';
import { EstructuraDocente } from './estructura-docente';
import { ConstructorCasoEtapas } from '../academico/constructor-caso-etapas';
import { PanelRubricaM3 } from '../academico/panel-rubrica-m3';
import { RecorridoDocente } from '../academico/recorrido-docente';
import { CabeceraModulo } from './cabecera-modulo';

@Component({
  selector: 'app-dashboard-docente',
  imports: [
    RouterLink,
    EstadoPanel,
    EstructuraDocente,
    DashboardSesiones,
    DashboardConvocatorias,
    ConstructorCasoEtapas,
    PanelRubricaM3,
    RecorridoDocente,
    CabeceraModulo,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './dashboard-docente.html',
  styleUrls: [
    './dashboard-docente.css',
    './dashboard-modulos.css',
    './dashboard-casos.css',
    './dashboard-casos-paneles.css',
    './dashboard-casos-responsive.css',
    './dashboard-rubricas.css',
    './dashboard-rubricas-paneles.css',
    './dashboard-rubricas-estados.css',
  ],
})
export class DashboardDocente {
  /** DC-FE-UX-ROLES-24: solo paneles reales con sesión docente verificada. */
  protected readonly operativo = crearModoDocenteOperativo();
  private readonly ruta = inject(ActivatedRoute);
  protected readonly seccion = toSignal(
    this.ruta.data.pipe(map((data) => data['seccion'] as DashboardSeccion)),
    { initialValue: this.ruta.snapshot.data['seccion'] as DashboardSeccion },
  );
  protected readonly vista = computed(() => VISTAS_DOCENTES[this.seccion().ruta]);
}
