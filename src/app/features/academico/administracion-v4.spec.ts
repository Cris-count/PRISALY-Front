import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideApiConfig } from '../../core/config/api.config';
import { EstadoSesionPersonal } from '../autenticacion/m1-personal.models';
import { SesionPersonalM1 } from '../autenticacion/m1-personal-sesion';
import { provideCapacidadesDc99 } from './capacidades-dc99';
import { inicialesNombre, PanelAdministracionM1 } from './panel-administracion-m1';
import { cifraDirectorio } from '../dashboard/dashboard-inicio';

/** DC-UX-LIVING-MASTER-01 (V4): directorio administrativo. Dobles HTTP con la forma real de M1. */
const B = '/api-prueba';
const YO = '11111111-1111-4111-8111-111111111111';
const usuario = (n: number, extra: Record<string, unknown> = {}) => ({
  idUsuario: `00000000-0000-4000-8000-00000000000${n}`,
  idEstudiante: null,
  nombre: `Docente Prueba ${n}`,
  correo: `docente${n}@example.invalid`,
  rol: 'DOCENTE',
  estado: 'Activo',
  credencialPersonalConfigurada: true,
  estadoInvitacion: 'CONSUMIDA',
  ...extra,
});

describe('V4 PanelAdministracionM1 · directorio', () => {
  let http: HttpTestingController;

  function montar(entradas: Record<string, unknown> = {}): ComponentFixture<PanelAdministracionM1> {
    const estado = signal({
      tipo: 'valida',
      identidad: {
        userId: YO,
        correo: 'admin@example.invalid',
        nombre: 'Admin QA',
        rol: 'ADMINISTRADOR',
        permisos: [],
        authPrototype: 'TD-M1-AUTH-PROVISIONAL',
      },
    } as EstadoSesionPersonal);
    TestBed.configureTestingModule({
      imports: [PanelAdministracionM1],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideApiConfig(B),
        provideCapacidadesDc99({ activacionDocente: true }),
        { provide: SesionPersonalM1, useValue: { estado } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const f = TestBed.createComponent(PanelAdministracionM1);
    for (const [k, v] of Object.entries(entradas)) f.componentRef.setInput(k, v);
    f.detectChanges();
    return f;
  }
  const raiz = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;
  const boton = (f: ComponentFixture<unknown>, texto: string) =>
    [...raiz(f).querySelectorAll('button')].find((b) => b.textContent?.trim() === texto);

  afterEach(() => http.verify());

  it('se abre ya cargado con `q` vacío y presenta avatar, nombre y correo sin UUID', () => {
    const f = montar({ cargarAlIniciar: true });
    const peticion = http.expectOne(
      (r) => r.url.startsWith(`${B}/v1/admin/usuarios?`) && r.method === 'GET',
    );
    expect(peticion.request.url).toContain('q=&rol=DOCENTE&limite=25&offset=0');
    peticion.flush({ items: [usuario(1), usuario(2)], hayMas: false });
    f.detectChanges();
    const filas = raiz(f).querySelectorAll('tbody tr');
    expect(filas.length).toBe(2);
    expect(filas[0].querySelector('.lx-avatar')?.textContent?.trim()).toBe('DP');
    expect(raiz(f).textContent).toContain('docente1@example.invalid');
    expect(raiz(f).textContent).not.toContain(usuario(1).idUsuario);
  });

  it('sin `cargarAlIniciar` no consulta hasta que se busca', () => {
    montar();
    http.expectNone(() => true);
  });

  it('filtra la página mostrada por estado sin nuevas consultas', () => {
    const f = montar({ cargarAlIniciar: true });
    http
      .expectOne((r) => r.url.startsWith(`${B}/v1/admin/usuarios?`))
      .flush({
        items: [
          usuario(1),
          usuario(2, { credencialPersonalConfigurada: false, estadoInvitacion: 'VIGENTE' }),
          usuario(3, { estado: 'Inactivo' }),
        ],
        hayMas: false,
      });
    f.detectChanges();
    const filtro = [...raiz(f).querySelectorAll<HTMLButtonElement>('.directorio-filtros button')];
    expect(filtro.map((b) => b.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
      'Todos 3',
      'Activos 2',
      'Pendientes de activación 1',
      'Otros estados 1',
    ]);
    filtro[2].click();
    f.detectChanges();
    expect(filtro[2].getAttribute('aria-pressed')).toBe('true');
    expect(raiz(f).querySelectorAll('tbody tr').length).toBe(1);
    expect(raiz(f).querySelector('tbody')?.textContent).toContain('Docente Prueba 2');
    http.expectNone(() => true);
  });

  it('el registro de docentes vive en un diálogo cerrado que se abre con la acción principal', () => {
    const f = montar();
    const dialogo = raiz(f).querySelector<HTMLDialogElement>('dialog.lx-modal')!;
    expect(dialogo.open).toBeFalse();
    expect(dialogo.querySelector('h2')?.textContent).toBe('Registrar docente');
    raiz(f).querySelector<HTMLButtonElement>('[data-prueba="abrir-registro-docente"]')!.click();
    expect(dialogo.open).toBeTrue();
    boton(f, 'Cancelar')!.click();
    expect(dialogo.open).toBeFalse();
  });

  it('revocar un permiso pide confirmación antes de llamar al servidor', () => {
    const f = montar();
    const d = usuario(4);
    (f.componentInstance as any).seleccionarUsuario(d);
    http
      .expectOne(`${B}/v1/admin/usuarios/${d.idUsuario}/permisos`)
      .flush({ items: [{ idPermiso: 7, codigo: 'CREAR_CASO', nombre: 'Crear caso' }] });
    f.detectChanges();
    boton(f, 'Cargar catálogo de permisos')!.click();
    http.expectOne(`${B}/v1/admin/roles`).flush({ items: [] });
    http
      .expectOne(`${B}/v1/admin/permisos`)
      .flush({ items: [{ idPermiso: 7, codigo: 'CREAR_CASO', nombre: 'Crear caso' }] });
    f.detectChanges();
    boton(f, 'Revocar')!.click();
    f.detectChanges();
    http.expectNone((r) => r.method === 'DELETE');
    boton(f, 'Confirmar revocación')!.click();
    http
      .expectOne({ method: 'DELETE', url: `${B}/v1/admin/usuarios/${d.idUsuario}/permisos/7` })
      .flush(null, { status: 204, statusText: 'No Content' });
    http.expectOne(`${B}/v1/admin/usuarios/${d.idUsuario}/permisos`).flush({ items: [] });
    f.detectChanges();
    expect(raiz(f).textContent).toContain('Permiso «Crear caso» revocado.');
  });

  it('en «Roles y permisos» el catálogo se presenta junto a los permisos efectivos', () => {
    const f = montar({ vista: 'permisos' });
    const d = usuario(5);
    (f.componentInstance as any).seleccionarUsuario(d);
    http.expectOne(`${B}/v1/admin/usuarios/${d.idUsuario}/permisos`).flush({ items: [] });
    http.expectOne(`${B}/v1/admin/roles`).flush({ items: [] });
    http
      .expectOne(`${B}/v1/admin/permisos`)
      .flush({ items: [{ idPermiso: 7, codigo: 'CREAR_CASO', nombre: 'Crear caso' }] });
    f.detectChanges();
    expect(raiz(f).querySelector('table.permisos')?.textContent).toContain('Sin asignar');
  });

  it('los errores muestran un mensaje comprensible y dejan el código HTTP plegado', () => {
    const f = montar({ cargarAlIniciar: true });
    http
      .expectOne((r) => r.url.startsWith(`${B}/v1/admin/usuarios?`))
      .flush({ code: 'ADMIN_REQUIRED' }, { status: 403, statusText: 'Forbidden' });
    f.detectChanges();
    const aviso = raiz(f).querySelector('app-aviso')!;
    expect(aviso.querySelector('.lx-aviso__contenido')?.textContent).not.toContain('HTTP');
    expect(aviso.querySelector('.lx-detalle-tecnico')?.textContent).toContain('HTTP 403');
  });
});

describe('V4 utilidades de presentación', () => {
  it('iniciales a partir del nombre real, ignorando signos', () => {
    expect(inicialesNombre('Ana María Torres')).toBe('AT');
    expect(inicialesNombre('Carla Méndez (simulado)')).toBe('CM');
    expect(inicialesNombre('Bruno')).toBe('B');
  });

  it('cifra honesta del directorio: exacta o «Más de N»', () => {
    expect(cifraDirectorio({ items: [usuario(1), usuario(2)] as never, hayMas: false })).toBe('2');
    expect(cifraDirectorio({ items: new Array(25).fill(usuario(1)) as never, hayMas: true })).toBe(
      'Más de 25',
    );
  });
});
