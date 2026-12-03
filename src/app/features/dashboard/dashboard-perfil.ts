import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Avatar } from '../../shared/ui/avatar';
import { Aviso } from '../../shared/ui/aviso';
import { SesionEstudianteDemo } from '../autenticacion/acceso-estudiante-demo';
import { M1_PERSONAL_LOCAL } from '../autenticacion/m1-personal-http';
import { SesionPersonalM1 } from '../autenticacion/m1-personal-sesion';

/**
 * DC-FE-60. Capacidades legibles a partir de los permisos efectivos de `/v1/personal/me`.
 * Solo presentación: distingue lectura, creación, edición y publicación; no concede nada.
 */
export const CAPACIDADES_PERSONAL: readonly { readonly permiso: string; readonly texto: string }[] =
  [
    { permiso: 'CONSULTAR_CASO', texto: 'Lectura de casos académicos' },
    { permiso: 'CREAR_CASO', texto: 'Creación de casos académicos' },
    { permiso: 'MODIFICAR_CASO', texto: 'Edición de casos, contenido y rúbricas' },
    { permiso: 'PUBLICAR_CASO', texto: 'Publicación de casos' },
    { permiso: 'ARCHIVAR_CASO', texto: 'Archivo de casos' },
    { permiso: 'GESTIONAR_SESION', texto: 'Programación de sesiones y convocatorias' },
  ];

export function capacidadesDe(permisos: readonly string[]): readonly string[] {
  return CAPACIDADES_PERSONAL.filter((c) => permisos.includes(c.permiso)).map((c) => c.texto);
}

/**
 * «Mi perfil»: identidad confirmada por el servidor, o perfil demostrativo claramente marcado.
 * DC-UX-LIVING-02 (V3): la identidad se vuelve a consultar automáticamente al entrar (sin botón
 * «Actualizar desde el servidor»); si la consulta falla se ofrece reintentar con un mensaje claro.
 * No hay edición de datos ni cambio de contraseña: el contrato M1 no los ofrece.
 */
@Component({
  selector: 'app-dashboard-perfil',
  imports: [RouterLink, Avatar, Aviso],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="perfil-pagina">
      <a class="regreso" routerLink="/dashboard">← Volver al inicio</a>
      @if (identidad(); as id) {
        <header class="perfil-cabecera lx-superficie">
          <app-avatar [nombre]="id.nombre" tamano="grande" />
          <div class="perfil-identidad">
            <p class="lx-ceja" data-prueba="perfil-servidor">Información verificada de tu cuenta</p>
            <h1 data-prueba="perfil-nombre">{{ id.nombre }}</h1>
            <p class="perfil-resumen">
              <span class="lx-insignia lx-insignia--info" data-prueba="perfil-rol">{{
                rolVisible()
              }}</span>
              <span class="lx-insignia lx-insignia--exito">Sesión activa</span>
            </p>
          </div>
          <p class="perfil-sincronia" aria-live="polite" data-prueba="perfil-sincronia">
            @if (actualizando()) {
              <span class="lx-carga__indicador" aria-hidden="true"></span> Actualizando tus datos…
            }
          </p>
        </header>
        @if (falloActualizacion()) {
          <app-aviso tipo="advertencia" titulo="No pudimos actualizar tus datos">
            Mostramos la última información confirmada. Revisa tu conexión e inténtalo de nuevo.
            <button
              type="button"
              class="lx-boton lx-boton--secundario lx-boton--sm reintentar"
              data-prueba="perfil-reintentar"
              (click)="actualizar()"
            >
              Reintentar
            </button>
          </app-aviso>
        }
        <div class="perfil-rejilla">
          <section class="lx-superficie perfil-bloque" aria-labelledby="perfil-datos">
            <h2 id="perfil-datos">Datos de la cuenta</h2>
            <dl>
              <dt>Nombre</dt>
              <dd>{{ id.nombre }}</dd>
              <dt>Correo</dt>
              <dd>{{ id.correo }}</dd>
              <dt>Perfil</dt>
              <dd>{{ rolVisible() }}</dd>
              <dt>Estado</dt>
              <dd>Sesión activa</dd>
            </dl>
          </section>
          <section class="lx-superficie perfil-bloque" aria-labelledby="perfil-capacidades">
            <h2 id="perfil-capacidades">Lo que puedes hacer</h2>
            @if (esAdministrador()) {
              <p>Gestión de docentes y consulta del catálogo de roles y permisos.</p>
            }
            <ul class="capacidades" data-prueba="perfil-capacidades">
              @for (c of capacidades(); track c) {
                <li>{{ c }}</li>
              } @empty {
                @if (!esAdministrador()) {
                  <li>Tu cuenta no tiene capacidades académicas asignadas.</li>
                }
              }
            </ul>
          </section>
        </div>
      } @else if (estudianteDemo.activa(); as demo) {
        <header class="perfil-cabecera lx-superficie">
          <app-avatar tamano="grande" />
          <div class="perfil-identidad">
            <p class="lx-ceja demo" data-prueba="perfil-demo">
              Demostración · Datos ficticios · Sin cuenta estudiantil real
            </p>
            <h1>Mi perfil</h1>
          </div>
        </header>
        <section class="lx-superficie perfil-bloque" aria-labelledby="perfil-demo-datos">
          <h2 id="perfil-demo-datos">Perfil estudiantil de demostración</h2>
          <dl>
            <dt>Correo de demostración</dt>
            <dd>{{ demo.correo }}</dd>
            <dt>Estado</dt>
            <dd>Sin cuenta real: el registro estudiantil aún no está habilitado.</dd>
          </dl>
        </section>
      } @else {
        <header class="perfil-cabecera lx-superficie">
          <app-avatar tamano="grande" />
          <div class="perfil-identidad">
            <p class="lx-ceja demo">Perfil demostrativo · Sin sesión autenticada</p>
            <h1>Mi perfil</h1>
          </div>
        </header>
        <section class="lx-superficie perfil-bloque">
          <p>Inicia sesión para ver los datos de tu cuenta.</p>
        </section>
      }
    </div>
  `,
  styles: `
    .perfil-pagina {
      display: grid;
      gap: var(--lx-espacio-4);
      max-width: 56rem;
    }
    .regreso {
      justify-self: start;
      display: inline-flex;
      align-items: center;
      min-height: 1.5rem;
      color: var(--lx-color-institucional);
      font-weight: var(--lx-peso-semi);
    }
    .perfil-cabecera {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--lx-espacio-4) var(--lx-espacio-5);
      padding: var(--lx-espacio-5);
      border-radius: var(--lx-radio-banner);
      background:
        radial-gradient(circle at 100% 0, rgb(255 161 38 / 0.14), transparent 45%),
        linear-gradient(120deg, #fff, #eef4fb);
    }
    .perfil-identidad {
      flex: 1 1 16rem;
      min-width: 0;
    }
    .lx-ceja {
      margin: 0;
      color: var(--lx-color-institucional);
    }
    .lx-ceja.demo {
      color: #6b3e00;
    }
    h1 {
      margin: var(--lx-espacio-1) 0 var(--lx-espacio-2);
      font-family: var(--lx-fuente-titulos);
      font-size: clamp(1.75rem, 2.3vw, 2rem);
      line-height: var(--lx-interlinea-titulo);
      color: var(--lx-texto-sobre-claro);
      overflow-wrap: anywhere;
    }
    .perfil-resumen {
      display: flex;
      flex-wrap: wrap;
      gap: var(--lx-espacio-2);
      margin: 0;
    }
    .perfil-sincronia {
      display: flex;
      align-items: center;
      gap: var(--lx-espacio-2);
      margin: 0;
      font-size: var(--lx-texto-sm);
      color: var(--lx-texto-sobre-claro-suave);
    }
    .perfil-rejilla {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
      gap: var(--lx-espacio-4);
    }
    .perfil-bloque {
      padding: var(--lx-espacio-5);
    }
    h2 {
      margin: 0 0 var(--lx-espacio-3);
      font-size: var(--lx-texto-md);
      color: var(--lx-texto-sobre-claro);
    }
    dl {
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: var(--lx-espacio-2) var(--lx-espacio-5);
      margin: 0;
    }
    dt {
      font-weight: var(--lx-peso-semi);
      color: var(--lx-texto-sobre-claro-suave);
    }
    dd {
      margin: 0;
      overflow-wrap: anywhere;
    }
    .capacidades {
      display: grid;
      gap: var(--lx-espacio-2);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .capacidades li {
      display: flex;
      gap: var(--lx-espacio-2);
    }
    .capacidades li::before {
      content: '✓';
      color: var(--lx-exito);
      font-weight: var(--lx-peso-fuerte);
    }
    .reintentar {
      margin-top: var(--lx-espacio-2);
    }
  `,
})
export class DashboardPerfil {
  private readonly sesion = inject(M1_PERSONAL_LOCAL) ? inject(SesionPersonalM1) : null;
  private readonly destroyRef = inject(DestroyRef);
  protected readonly estudianteDemo = inject(SesionEstudianteDemo);
  protected readonly actualizando = signal(false);
  protected readonly falloActualizacion = signal(false);

  protected readonly identidad = computed(() => {
    const estado = this.sesion?.estado();
    return estado?.tipo === 'valida' ? estado.identidad : null;
  });
  protected readonly esAdministrador = computed(() => this.identidad()?.rol === 'ADMINISTRADOR');
  /** Rol legible desde el rol exacto de `/me`; nunca se infiere del nombre ni del correo. */
  protected readonly rolVisible = computed(() => {
    const rol = this.identidad()?.rol;
    return rol === 'ADMINISTRADOR'
      ? 'Administración'
      : rol === 'DOCENTE'
        ? 'Docente'
        : 'Personal académico';
  });
  protected readonly capacidades = computed(() => capacidadesDe(this.identidad()?.permisos ?? []));

  constructor() {
    // Al entrar se consulta de nuevo `/me` para mostrar datos al día.
    if (this.identidad()) this.actualizar();
  }

  protected actualizar(): void {
    if (!this.sesion || this.actualizando()) return;
    this.actualizando.set(true);
    this.falloActualizacion.set(false);
    this.sesion
      .actualizarIdentidad(true)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (v) => {
          this.actualizando.set(false);
          // `no-vigente`: la sesión ya no es válida y el layout presenta ese estado.
          this.falloActualizacion.set(v === 'no-disponible');
        },
        error: () => {
          this.actualizando.set(false);
          this.falloActualizacion.set(true);
        },
      });
  }
}
