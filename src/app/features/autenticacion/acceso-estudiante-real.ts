import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, Injectable, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { AccesoMarco } from './acceso-marco';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, map, Observable, of } from 'rxjs';
import { API_CONFIG, construirUrlApi } from '../../core/config/api.config';

/**
 * DC-FE-60. Cliente del contrato DD-02 alternativa B (`EstudianteCuentaController`, Backend
 * `origin/develop` 5d61972; sin cambios de contrato en DC-99 32922bb, revisado en FE-61). Rutas
 * públicas/por cookie: el interceptor académico nunca les añade Bearer. `POST /v1/acceso-estudiante/solicitar` `{correo}` → 202
 * `{challengeId, mensaje}`; `POST /v1/acceso-estudiante/validar` `{challengeId, codigo}` (8 dígitos)
 * → 204 con cookie de sesión estudiantil. Mientras DD-02 no esté activado el servidor responde 501
 * `ESTUDIANTE_ACCESS_PENDING_CONTRACT`. No hay identidad simulada: sin respuesta del servidor no
 * existe sesión estudiantil.
 */
export type ResultadoAcceso =
  | { readonly tipo: 'codigo-enviado'; readonly challengeId: string; readonly mensaje: string }
  | { readonly tipo: 'sesion-abierta' }
  | { readonly tipo: 'pendiente-dd02' }
  | { readonly tipo: 'datos-invalidos' }
  | { readonly tipo: 'denegado' }
  | { readonly tipo: 'demasiados-intentos' }
  /** FE-UX-03 (obs. 1 de DC-OPS-81): un 429 al SOLICITAR es la espera mínima entre códigos (D-B2.1). */
  | { readonly tipo: 'espera-reenvio'; readonly segundos: number | null }
  | { readonly tipo: 'no-disponible' };

export function clasificarErrorAcceso(error: unknown): ResultadoAcceso {
  if (!(error instanceof HttpErrorResponse)) return { tipo: 'no-disponible' };
  const codigo = (error.error as { code?: unknown } | null)?.code;
  if (error.status === 501 && codigo === 'ESTUDIANTE_ACCESS_PENDING_CONTRACT')
    return { tipo: 'pendiente-dd02' };
  if (error.status === 400) return { tipo: 'datos-invalidos' };
  if (error.status === 429) return { tipo: 'demasiados-intentos' };
  if (error.status === 401 || error.status === 403) return { tipo: 'denegado' };
  return { tipo: 'no-disponible' };
}

/**
 * Solicitud de código: el 429 es la espera de reenvío (no intentos agotados). Los segundos salen de
 * `Retry-After` cuando es un entero razonable; el cuerpo es el mismo para cualquier correo (D-B2.2).
 */
export function clasificarErrorSolicitud(error: unknown): ResultadoAcceso {
  const r = clasificarErrorAcceso(error);
  if (r.tipo !== 'demasiados-intentos' || !(error instanceof HttpErrorResponse)) return r;
  const s = Number(error.headers?.get('Retry-After'));
  return { tipo: 'espera-reenvio', segundos: Number.isInteger(s) && s > 0 && s <= 3600 ? s : null };
}

const UUID =/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable({ providedIn: 'root' })
export class AccesoEstudianteApi {
  private readonly http = inject(HttpClient);
  private readonly config = inject(API_CONFIG);

  solicitar(correo: string): Observable<ResultadoAcceso> {
    return this.http
      .post<unknown>(
        construirUrlApi(this.config, 'v1/acceso-estudiante/solicitar'),
        { correo: correo.trim() },
        // Sin credenciales: la solicitud no usa cookie (el Backend QA no permite CORS con credenciales).
        {},
      )
      .pipe(
        map((r): ResultadoAcceso => {
          const c = r as { challengeId?: unknown; mensaje?: unknown } | null;
          return typeof c?.challengeId === 'string' && UUID.test(c.challengeId)
            ? {
                tipo: 'codigo-enviado',
                challengeId: c.challengeId,
                mensaje: typeof c.mensaje === 'string' ? c.mensaje : '',
              }
            : { tipo: 'no-disponible' };
        }),
        catchError((e) => of(clasificarErrorSolicitud(e))),
      );
  }

  validar(challengeId: string, codigo: string): Observable<ResultadoAcceso> {
    return this.http
      .post<unknown>(
        construirUrlApi(this.config, 'v1/acceso-estudiante/validar'),
        { challengeId, codigo },
        { withCredentials: true, observe: 'response' },
      )
      .pipe(
        map((r): ResultadoAcceso =>
          r.status === 204 ? { tipo: 'sesion-abierta' } : { tipo: 'no-disponible' },
        ),
        catchError((e) => of(clasificarErrorAcceso(e))),
      );
  }
}

const MENSAJES: Readonly<Record<string, string>> = {
  'pendiente-dd02':
    'El acceso estudiantil todavía no está habilitado. No se creó ninguna sesión. Referencia: DD-02.',
  'datos-invalidos': 'Revisa los datos: el correo debe ser válido y el código tiene 8 dígitos.',
  denegado:
    'No fue posible validar el código. Puede ser incorrecto, haber caducado o haberse usado ya. Solicita uno nuevo.',
  'demasiados-intentos':
    'Se agotaron los intentos permitidos. Espera unos minutos y solicita un nuevo código.',
  'no-disponible': 'El servicio no está disponible en este momento. Inténtalo más tarde.',
};

/** Pantalla real de acceso estudiantil por código (DD-02 B). Solo en builds QA de integración. */
@Component({
  selector: 'app-acceso-estudiante-real',
  imports: [ReactiveFormsModule, RouterLink, AccesoMarco],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-acceso-marco modo="estudiante" etiqueta="titulo-acceso-real">
      <div class="acceso tarjeta-acceso">
        <h1 id="titulo-acceso-real">Acceso estudiantil</h1>
        <p class="descripcion">
          Recibirás un código temporal de 8 dígitos en tu correo institucional. El código caduca y
          solo puede usarse una vez.
        </p>
        @if (paso() === 'correo') {
          @if (sinSesion) {
            <p role="status" class="ok" data-prueba="aviso-sin-sesion">
              Para abrir tu portal necesitas una sesión activa. Solicita un código con tu correo institucional.
            </p>
          }
          <form class="lx-formulario" [formGroup]="formCorreo" (ngSubmit)="solicitar()" novalidate>
            <label class="lx-etiqueta" for="correo-acceso">Correo electrónico</label>
            <input class="lx-control" id="correo-acceso" type="email" formControlName="correo" autocomplete="email" />
            <button class="lx-boton lx-boton--bloque" type="submit" [disabled]="enviando()">
              {{ enviando() ? 'Enviando…' : 'Enviar código' }}
            </button>
          </form>
        } @else if (paso() === 'codigo') {
          <p role="status" class="ok">{{ mensajeServidor() }}</p>
          <form class="lx-formulario" [formGroup]="formCodigo" (ngSubmit)="validar()" novalidate>
            <label class="lx-etiqueta" for="codigo-acceso">Código de verificación</label>
            <input
              class="lx-control"
              id="codigo-acceso"
              inputmode="numeric"
              maxlength="8"
              formControlName="codigo"
              autocomplete="one-time-code"
            />
            <button class="lx-boton lx-boton--bloque" type="submit" [disabled]="enviando()">
              {{ enviando() ? 'Validando…' : 'Validar código' }}
            </button>
          </form>
          <button type="button" class="secundario lx-boton lx-boton--secundario lx-boton--bloque" (click)="reenviar()" [disabled]="enviando()">
            Reenviar código
          </button>
        } @else {
          <p role="status" class="ok" data-prueba="cuenta-activada">
            Código validado por el servidor. Tu sesión estudiantil está abierta.
          </p>
          <a routerLink="/estudiante/portal" class="ir-portal lx-boton lx-boton--bloque" data-prueba="ir-portal">Ir a mis convocatorias</a>
        }
        @if (error()) {
          <p role="alert" class="error" data-prueba="error-acceso">{{ error() }}</p>
        }
        <a routerLink="/login" class="volver">← Volver al inicio de sesión</a>
      </div>
    </app-acceso-marco>
  `,
  styles: `
    /* DC-UX-LIVING-02 (V3): escena de app-acceso-marco y controles de la biblioteca lx-. */
    .tarjeta-acceso h1 {
      margin: 0 0 var(--lx-espacio-2);
    }
    .descripcion {
      margin: 0 0 var(--lx-espacio-4);
      color: var(--lx-texto-sobre-claro-suave);
    }
    .lx-formulario {
      margin-bottom: var(--lx-espacio-3);
    }
    .ok {
      color: var(--lx-exito-oscuro, #1e6b3a);
    }
    .error {
      color: var(--lx-error-oscuro, #a11a1a);
    }
    .aviso {
      color: var(--lx-texto-sobre-claro);
    }
    .volver {
      display: inline-block;
      margin-top: var(--lx-espacio-3);
    }
  `,
})
export class AccesoEstudianteReal {
  private readonly api = inject(AccesoEstudianteApi);
  private readonly router = inject(Router);
  /** FE-UX-03: llegada desde el portal sin sesión estudiantil (401). */
  protected readonly sinSesion =
    inject(ActivatedRoute).snapshot.queryParamMap.get('aviso') === 'sesion-estudiante';
  protected readonly paso = signal<'correo' | 'codigo' | 'activa'>('correo');
  protected readonly enviando = signal(false);
  protected readonly error = signal('');
  protected readonly mensajeServidor = signal('');
  private challengeId = '';
  protected readonly formCorreo = new FormGroup({
    correo: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email],
    }),
  });
  protected readonly formCodigo = new FormGroup({
    codigo: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/^\d{8}$/)],
    }),
  });

  private tratar(r: ResultadoAcceso): void {
    this.enviando.set(false);
    if (r.tipo === 'codigo-enviado') {
      this.challengeId = r.challengeId;
      this.mensajeServidor.set(r.mensaje);
      this.formCodigo.reset();
      this.paso.set('codigo');
    } else if (r.tipo === 'sesion-abierta') {
      this.paso.set('activa');
      // DC-DEMO-112: con la sesión estudiantil abierta por el servidor, se continúa en el portal.
      void this.router.navigate(['/estudiante/portal']);
    } else if (r.tipo === 'espera-reenvio') {
      this.error.set(
        r.segundos
          ? `Ya enviamos un código a este correo. Podrás solicitar otro en ${r.segundos} segundos; mientras tanto, revisa tu bandeja de entrada.`
          : 'Ya enviamos un código a este correo. Espera un momento antes de solicitar otro y revisa tu bandeja de entrada.',
      );
    } else {
      this.error.set(MENSAJES[r.tipo]);
    }
  }

  protected solicitar(): void {
    this.error.set('');
    if (this.formCorreo.invalid) {
      this.error.set(MENSAJES['datos-invalidos']);
      return;
    }
    this.enviando.set(true);
    this.api.solicitar(this.formCorreo.getRawValue().correo).subscribe((r) => this.tratar(r));
  }

  protected reenviar(): void {
    this.paso.set('correo');
    this.solicitar();
  }

  protected validar(): void {
    this.error.set('');
    if (this.formCodigo.invalid) {
      this.error.set(MENSAJES['datos-invalidos']);
      return;
    }
    this.enviando.set(true);
    this.api
      .validar(this.challengeId, this.formCodigo.getRawValue().codigo)
      .subscribe((r) => this.tratar(r));
  }
}
