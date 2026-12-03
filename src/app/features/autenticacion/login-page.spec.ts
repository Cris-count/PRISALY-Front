import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { LoginPage } from './login-page';

describe('Login de demostración', () => {
  let fixture: ComponentFixture<LoginPage>;
  let elemento: HTMLElement;
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LoginPage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    fixture = TestBed.createComponent(LoginPage);
    fixture.detectChanges();
    elemento = fixture.nativeElement;
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.expectNone(() => true);
    http.verify();
  });

  function escribir(selector: string, valor: string): void {
    const input = elemento.querySelector<HTMLInputElement>(selector)!;
    input.value = valor;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function enviar(): void {
    elemento.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    fixture.detectChanges();
  }

  // DC-UX-LIVING-02 (V3): la presentación del logotipo (7,3 s) se sustituyó por la escena de acceso
  // unificada. Estas pruebas cubren el nuevo comportamiento: formulario inmediato, movimiento
  // ambiental discreto y controlado, accesibilidad y adaptación.
  function estilosDocumento(): string {
    return Array.from(document.styleSheets)
      .map((hoja) =>
        Array.from(hoja.cssRules)
          .map((regla) => regla.cssText)
          .join('\n'),
      )
      .join('\n');
  }

  function segundos(valor: string): number {
    return valor.endsWith('ms') ? parseFloat(valor) / 1000 : parseFloat(valor);
  }

  it('presenta el formulario de inmediato, sin presentación bloqueante ni botón de omitir', () => {
    expect(getComputedStyle(elemento.querySelector('.tarjeta-login')!).visibility).toBe('visible');
    expect(elemento.querySelector('.omitir, .presentacion')).toBeNull();
    expect(elemento.classList.contains('intro-lista')).toBeFalse();
    expect(elemento.querySelector<HTMLInputElement>('#correo')!.disabled).toBeFalse();
  });

  it('mantiene la escena decorativa fuera del recorrido de teclado y de los lectores', () => {
    const ambiente = elemento.querySelector('.acceso-ambiente')!;
    expect(ambiente.getAttribute('aria-hidden')).toBe('true');
    expect(ambiente.querySelector('a, button, input, [tabindex]')).toBeNull();
    expect(getComputedStyle(ambiente).pointerEvents).toBe('none');
  });

  it('usa el logotipo oficial una sola vez y nombra la región con el título visible', () => {
    const logos = elemento.querySelectorAll('img[src="images/prisaly-logo.png"]');
    expect(logos.length).toBe(1);
    expect(logos[0].getAttribute('alt')).toBe('PRISALY');
    expect(elemento.querySelector('.login')!.getAttribute('aria-labelledby')).toBe('titulo-login');
    expect(elemento.querySelector('#titulo-login')?.textContent).toContain('Bienvenido a PRISALY');
  });

  it('la entrada del panel es breve y usa la curva del sistema', () => {
    const panel = getComputedStyle(elemento.querySelector('.acceso-panel')!);
    expect(panel.animationName).toBe('lx-entrada');
    expect(segundos(panel.animationDuration)).toBeLessThanOrEqual(0.3);
  });

  it('el movimiento ambiental es lento y se limita a las luces de la escena de acceso', () => {
    const orbes = Array.from(elemento.querySelectorAll<HTMLElement>('.acceso-orbe'));
    expect(orbes.length).toBe(2);
    for (const orbe of orbes) {
      const estilo = getComputedStyle(orbe);
      expect(estilo.animationName).toBe('acceso-deriva');
      expect(segundos(estilo.animationDuration)).toBeGreaterThanOrEqual(20);
    }
    expect(getComputedStyle(elemento.querySelector('.acceso-trazos')!).animationName).toBe('none');
  });

  it('pausa las luces ambientales mientras la pestaña está oculta', () => {
    document.documentElement.classList.add('lx-pausa');
    try {
      for (const orbe of elemento.querySelectorAll('.acceso-orbe'))
        expect(getComputedStyle(orbe).animationPlayState).toBe('paused');
    } finally {
      document.documentElement.classList.remove('lx-pausa');
    }
  });

  it('en ahorro gráfico las luces quedan estáticas', () => {
    document.documentElement.classList.add('lx-ahorro');
    try {
      for (const orbe of elemento.querySelectorAll('.acceso-orbe'))
        expect(getComputedStyle(orbe).animationName).toBe('none');
    } finally {
      document.documentElement.classList.remove('lx-ahorro');
    }
  });

  it('declara la detención de toda animación de la escena con movimiento reducido', () => {
    const reglas = Array.from(document.styleSheets).flatMap((hoja) =>
      Array.from(hoja.cssRules).filter(
        (r): r is CSSMediaRule =>
          r instanceof CSSMediaRule && r.conditionText.includes('prefers-reduced-motion: reduce'),
      ),
    );
    const texto = reglas.map((r) => r.cssText).join('\n');
    expect(texto).toContain('.acceso-orbe');
    expect(texto).toContain('.acceso-panel');
    expect(texto).toMatch(/\.acceso-orbe[^{]*\{[^}]*animation:[^;}]*none/);
  });

  it('el panel del formulario es un cristal claro de alta opacidad', () => {
    const panel = elemento.querySelector<HTMLElement>('.acceso-panel')!;
    expect(panel.classList).toContain('lx-cristal-claro');
    const fondo = getComputedStyle(panel)
      .backgroundColor.match(/[\d.]+/g)!
      .map(Number);
    expect(fondo.length === 3 || fondo[3] >= 0.9).toBeTrue();
  });

  it('sin acceso estudiantil habilitado no ofrece una pestaña vacía', () => {
    expect(elemento.querySelector('.acceso-selector')).toBeNull();
    expect(elemento.querySelector('[data-prueba="elegir-acceso"]')).toBeNull();
  });

  it('el botón principal comunica el estado de verificación sin cambiar de tamaño', () => {
    const boton = elemento.querySelector<HTMLButtonElement>('.iniciar')!;
    expect(boton.classList).toContain('lx-boton');
    expect(boton.getBoundingClientRect().height).toBeCloseTo(44, 0);
    expect(boton.hasAttribute('aria-busy')).toBeFalse();
  });

  it('el aviso vacío no ocupa espacio y se anuncia al cambiar', () => {
    const aviso = elemento.querySelector<HTMLElement>('[role="status"]')!;
    expect(aviso.getAttribute('aria-live')).toBe('polite');
    expect(getComputedStyle(aviso).display).toBe('none');
  });

  for (const ancho of [390, 768, 1440]) {
    it(`adapta la escena de acceso a ${ancho}px sin desbordar, también con texto al 200%`, () => {
      const frame = document.createElement('iframe');
      frame.style.cssText = `position:absolute;left:-10000px;width:${ancho}px;height:900px;border:0`;
      document.body.appendChild(frame);
      try {
        const doc = frame.contentDocument!;
        const style = doc.createElement('style');
        style.textContent = estilosDocumento() + '\nbody { margin: 0; }';
        doc.head.appendChild(style);
        const copia = elemento.cloneNode(true) as HTMLElement;
        doc.body.appendChild(copia);
        const ventana = frame.contentWindow!;
        const marca = copia.querySelector('.acceso-marca')!.getBoundingClientRect();
        const panel = copia.querySelector('.acceso-panel')!.getBoundingClientRect();
        // Dos columnas en escritorio; en tableta y móvil, la marca encima del formulario.
        if (ancho > 900) expect(marca.right).toBeLessThanOrEqual(panel.left);
        else expect(marca.bottom).toBeLessThanOrEqual(panel.top);
        expect(panel.left).toBeGreaterThanOrEqual(0);
        expect(panel.right).toBeLessThanOrEqual(ventana.innerWidth);
        for (const control of copia.querySelectorAll<HTMLElement>('input, .iniciar')) {
          const caja = control.getBoundingClientRect();
          expect(caja.width).toBeGreaterThan(0);
          expect(caja.height).toBeGreaterThanOrEqual(44);
          expect(caja.right).toBeLessThanOrEqual(ventana.innerWidth);
        }
        expect(doc.documentElement.scrollWidth).toBeLessThanOrEqual(ventana.innerWidth);
        doc.documentElement.style.fontSize = '200%';
        expect(doc.documentElement.scrollWidth).toBeLessThanOrEqual(ventana.innerWidth);
        for (const control of copia.querySelectorAll<HTMLElement>('input, .iniciar')) {
          const caja = control.getBoundingClientRect();
          expect(caja.left).toBeGreaterThanOrEqual(0);
          expect(caja.right).toBeLessThanOrEqual(ventana.innerWidth);
        }
      } finally {
        frame.remove();
      }
    });
  }

  it('mantiene contraste de texto normal en campos, etiquetas y mensajes sobre el formulario claro', () => {
    function luminancia(color: string): number {
      const canales = color
        .match(/[\d.]+/g)!
        .slice(0, 3)
        .map(Number)
        .map((valor) => {
          const canal = valor / 255;
          return canal <= 0.04045 ? canal / 12.92 : ((canal + 0.055) / 1.055) ** 2.4;
        });
      return canales[0] * 0.2126 + canales[1] * 0.7152 + canales[2] * 0.0722;
    }
    function contraste(texto: string, fondo: string): number {
      const a = luminancia(texto),
        b = luminancia(fondo);
      return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    }
    for (const selector of ['label', '.nota', '.subtitulo', '.explorar-demo']) {
      expect(
        contraste(getComputedStyle(elemento.querySelector(selector)!).color, 'rgb(255, 255, 255)'),
      ).toBeGreaterThanOrEqual(4.5);
    }
    const input = elemento.querySelector('input')!;
    expect(
      contraste(getComputedStyle(input).color, getComputedStyle(input).backgroundColor),
    ).toBeGreaterThanOrEqual(4.5);
    expect(
      contraste(
        getComputedStyle(input, '::placeholder').color,
        getComputedStyle(input).backgroundColor,
      ),
    ).toBeGreaterThanOrEqual(4.5);
    const iniciar = getComputedStyle(elemento.querySelector('.iniciar')!);
    expect(iniciar.color).toBe('rgb(255, 255, 255)');
    expect(contraste(iniciar.color, iniciar.backgroundColor)).toBeGreaterThanOrEqual(4.5);
  });

  it('aumenta la jerarquía tipográfica con controles de la biblioteca de 16 px', () => {
    expect(getComputedStyle(elemento.querySelector('h1')!).fontWeight).toBe('700');
    expect(
      parseFloat(getComputedStyle(elemento.querySelector('h1')!).fontSize),
    ).toBeGreaterThanOrEqual(26.4);
    for (const selector of ['.subtitulo', 'input', '.iniciar']) {
      expect(getComputedStyle(elemento.querySelector(selector)!).fontSize).toBe('16px');
    }
    expect(
      parseFloat(getComputedStyle(elemento.querySelector('label')!).fontSize),
    ).toBeGreaterThanOrEqual(14);
    expect(getComputedStyle(elemento.querySelector('label')!).fontWeight).toBe('600');
    expect(getComputedStyle(elemento.querySelector('input')!).height).toBe('44px');
  });

  it('presenta el logo original y los controles etiquetados', () => {
    expect(elemento.querySelector('img')?.getAttribute('src')).toBe('images/prisaly-logo.png');
    expect(elemento.querySelector('label[for="correo"]')).not.toBeNull();
    expect(elemento.querySelector('input[type="email"]')).not.toBeNull();
    expect(elemento.querySelector('label[for="clave"]')).not.toBeNull();
    expect(elemento.querySelector('input[type="password"]')).not.toBeNull();
    expect(elemento.querySelector('button[type="submit"]')?.textContent).toContain(
      'Iniciar sesión',
    );
    expect(elemento.querySelector('#nota-demo')?.textContent).toContain('no está disponible');
  });

  it('permite mostrar y ocultar la contraseña sin enviar el formulario', () => {
    const boton = elemento.querySelector<HTMLButtonElement>('.mostrar')!;
    boton.click();
    fixture.detectChanges();
    expect(elemento.querySelector<HTMLInputElement>('#clave')!.type).toBe('text');
    expect(boton.getAttribute('aria-pressed')).toBe('true');
    expect(boton.getAttribute('aria-label')).toBe('Ocultar contraseña');
    boton.click();
    fixture.detectChanges();
    expect(elemento.querySelector<HTMLInputElement>('#clave')!.type).toBe('password');
    expect(elemento.querySelector('[role="status"]')!.textContent).toBe('');
  });

  it('rechaza campos vacíos y correo inválido con errores asociados', () => {
    enviar();
    expect(elemento.querySelectorAll('[aria-invalid="true"]').length).toBe(2);
    expect(elemento.querySelector('#error-correo')?.textContent).toContain('Ingresa tu correo');
    expect(elemento.querySelector('#error-clave')).not.toBeNull();
    escribir('#correo', 'correo-invalido');
    escribir('#clave', 'solo-demostracion');
    enviar();
    expect(elemento.querySelector('#error-correo')?.textContent).toContain('válido');
    expect(elemento.querySelector('[role="status"]')!.textContent).toBe('');
  });

  it('muestra únicamente el aviso de demostración al enviar datos válidos, sin HTTP', () => {
    escribir('#correo', 'demo@example.org');
    escribir('#clave', 'solo-demostracion');
    enviar();
    expect(elemento.querySelectorAll('[aria-invalid="true"]').length).toBe(0);
    expect(elemento.querySelector('[role="status"]')!.textContent).toBe(
      'Esta pantalla es una demostración visual. La autenticación todavía no está conectada',
    );
    expect(elemento.querySelector('form')).not.toBeNull();
    expect(TestBed.inject(Router).url).toBe('/');
  });
});
