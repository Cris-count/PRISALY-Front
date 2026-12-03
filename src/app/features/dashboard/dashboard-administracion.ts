import { crearModoDocenteOperativo } from './navegacion-rol';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { PanelAdministracionM1 } from '../academico/panel-administracion-m1';
import { PanelEstudiantesM1 } from '../academico/panel-estudiantes-m1';
import { CAPACIDADES_DC99 } from '../academico/capacidades-dc99';

type Pestana = 'docentes' | 'estudiantes' | 'permisos';

/**
 * Gestión de usuarios del administrador. DC-UX-LIVING-MASTER-01 (V4): cada pestaña abre un
 * directorio ya cargado (`GET /v1/admin/usuarios`, `q` vacío); el registro de docentes y de
 * estudiantes vive en un diálogo y no permanece visible. Mismos contratos y permisos.
 */
@Component({
  selector: 'app-dashboard-administracion',
  imports: [RouterLink, PanelAdministracionM1, PanelEstudiantesM1],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './dashboard-administracion.html',
  styleUrl: './dashboard-administracion.css',
})
export class DashboardAdministracion {
  protected readonly pestanas: readonly { id: Pestana; etiqueta: string }[] = [
    { id: 'docentes', etiqueta: 'Docentes' },
    { id: 'estudiantes', etiqueta: 'Estudiantes' },
    { id: 'permisos', etiqueta: 'Roles y permisos' },
  ];
  /** FE-UX-04B: los accesos del Inicio abren directamente su pestaña con `?vista=`. Un valor desconocido se ignora. */
  protected readonly pestana = signal<Pestana>(
    this.pestanas.find((p) => p.id === inject(ActivatedRoute).snapshot.queryParamMap.get('vista'))
      ?.id ?? 'docentes',
  );
  /** DC-FE-UX-ROLES-24: solo el panel real con sesión verificada en `qa-navegacion`. */
  protected readonly operativo = crearModoDocenteOperativo();
  /** P-78: el registro de estudiantes solo se ofrece si el entorno lo habilita. */
  protected readonly registroEstudiantes = inject(CAPACIDADES_DC99).altaEstudiantes;
  protected readonly directorio = viewChild(PanelAdministracionM1);
  private readonly dialogoEstudiante =
    viewChild<ElementRef<HTMLDialogElement>>('dialogoEstudiante');

  protected abrirRegistroEstudiante(): void {
    const dialogo = this.dialogoEstudiante()?.nativeElement;
    if (dialogo && !dialogo.open) dialogo.showModal();
  }

  protected cerrarRegistroEstudiante(): void {
    const dialogo = this.dialogoEstudiante()?.nativeElement;
    if (dialogo?.open) dialogo.close();
  }
}
