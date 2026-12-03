import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { environment } from '../../../environments/environment';
import { AccesoMarco } from './acceso-marco';
import { AccesoRapidoQa } from './acceso-rapido-qa';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { computed } from '@angular/core';
import { M1_PERSONAL_LOCAL } from './m1-personal-http';
import { SesionPersonalM1 } from './m1-personal-sesion';
import { VigilanciaAccesoPersonal } from './vigilancia-acceso-personal';

@Component({
  selector: 'app-login-page',
  imports: [ReactiveFormsModule, RouterLink, AccesoMarco, AccesoRapidoQa],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './login-page.html',
  // La escena y el formulario usan `styles/living/estructura.css` y la biblioteca `lx-`.
})
export class LoginPage {
  protected readonly qaPersonal = inject(M1_PERSONAL_LOCAL);
  private readonly sesion = this.qaPersonal ? inject(SesionPersonalM1) : null;
  private readonly router = inject(Router);
  protected readonly enviando = computed(() => {
    const tipo = this.sesion?.estado().tipo;
    return tipo === 'autenticando' || tipo === 'identidad-pendiente';
  });
  private readonly destroyRef = inject(DestroyRef);
  protected readonly segundosRestantes = signal(0);
  private finEspera = 0;
  private cuentaRegresiva?: ReturnType<typeof setInterval>;
  /** Acceso rápido QA: solo builds locales que lo declaren (el Backend también lo tiene apagado). */
  protected readonly accesoRapidoQa =
    (environment as { accesoRapidoQa?: boolean }).accesoRapidoQa === true;

  constructor() {
    // DC-UX-LIVING-02 (V3): sin presentación bloqueante del logotipo; el formulario está disponible
    // de inmediato y la escena solo usa una entrada breve que respeta el movimiento reducido.
    this.destroyRef.onDestroy(() => clearInterval(this.cuentaRegresiva));
  }

  protected readonly mostrarClave = signal(false);
  /** I-08: llegada desde una sesión de personal vencida (aviso fijado por `VigilanciaAccesoPersonal`). */
  private readonly sesionVencida =
    this.qaPersonal &&
    inject(ActivatedRoute).snapshot.queryParamMap.get('aviso') === VigilanciaAccesoPersonal.AVISO_SESION_VENCIDA;
  protected readonly aviso = signal(
    this.sesionVencida ? 'Tu sesión venció o se cerró en el servidor. Inicia sesión nuevamente para continuar.' : '',
  );
  protected readonly formulario = new FormGroup({
    correo: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email],
    }),
    clave: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });

  private iniciarEspera(segundos: number): void {
    this.finEspera = Date.now() + segundos * 1000;
    this.segundosRestantes.set(segundos);
    clearInterval(this.cuentaRegresiva);
    this.cuentaRegresiva = setInterval(() => {
      const restantes = Math.max(0, Math.ceil((this.finEspera - Date.now()) / 1000));
      this.segundosRestantes.set(restantes);
      if (restantes === 0) {
        clearInterval(this.cuentaRegresiva);
        this.aviso.set('Ya puedes intentar iniciar sesión nuevamente.');
      }
    }, 1000);
  }

  protected enviar(): void {
    if (Date.now() < this.finEspera || this.enviando()) return;
    this.formulario.markAllAsTouched();
    this.aviso.set('');
    if (this.formulario.invalid || this.enviando()) return;
    if (this.sesion) {
      const datos = {
        correo: this.formulario.controls.correo.value,
        password: this.formulario.controls.clave.value,
      };
      this.formulario.controls.clave.reset();
      this.mostrarClave.set(false);
      this.sesion
        .autenticar(datos)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (estado) => {
            if (estado.tipo === 'valida') {
              void this.router.navigateByUrl('/dashboard');
            } else {
              const espera = estado.fallo?.reintentarEnSegundos;
              this.aviso.set(estado.fallo?.mensaje ?? 'No se pudo verificar la sesión.');
              if (espera) this.iniciarEspera(espera);
            }
          },
          error: () => this.aviso.set('No fue posible completar el acceso. Inténtalo nuevamente.'),
        });
      return;
    }
    this.aviso.set(
      'Esta pantalla es una demostración visual. La autenticación todavía no está conectada',
    );
  }
}
