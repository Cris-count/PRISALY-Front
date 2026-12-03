/**
 * DC-UX-LIVING-01 (V1): el sistema visual Living se carga de forma global, cumple contraste
 * WCAG AA en los pares de uso declarados y conserva los tokens vigentes de PRISALY.
 */
describe('PRISALY Living Experience — tokens V1', () => {
  const raiz = () => getComputedStyle(document.documentElement);
  const token = (nombre: string) => raiz().getPropertyValue(nombre).trim().toLowerCase();

  const luminancia = (hex: string): number => {
    const v = hex.replace('#', '');
    const canal = (i: number) => {
      const c = parseInt(v.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * canal(0) + 0.7152 * canal(2) + 0.0722 * canal(4);
  };
  const contraste = (a: string, b: string): number => {
    const [x, y] = [luminancia(a), luminancia(b)].sort((m, n) => n - m);
    return (x + 0.05) / (y + 0.05);
  };

  const montados: HTMLElement[] = [];
  const montar = (html: string): HTMLElement => {
    const contenedor = document.createElement('div');
    contenedor.innerHTML = html;
    document.body.appendChild(contenedor);
    montados.push(contenedor);
    return contenedor;
  };
  afterEach(() => montados.splice(0).forEach((m) => m.remove()));

  it('expone la paleta aprobada por Dirección Central', () => {
    expect(token('--lx-color-profundidad')).toBe('#06162b');
    expect(token('--lx-color-institucional')).toBe('#0b315e');
    expect(token('--lx-color-digital')).toBe('#1557a5');
    expect(token('--lx-color-luz')).toBe('#53c7ff');
    expect(token('--lx-color-naranja')).toBe('#ffa126');
    expect(token('--lx-color-superficie-clara')).toBe('#f3f6fa');
    expect(token('--lx-color-blanco')).toBe('#ffffff');
  });

  it('cumple contraste AA (4,5:1) en los pares de texto declarados', () => {
    const pares: [string, string][] = [
      ['--lx-texto-sobre-oscuro', '--lx-color-profundidad'],
      ['--lx-texto-sobre-oscuro', '--lx-color-institucional'],
      ['--lx-texto-sobre-oscuro-suave', '--lx-color-profundidad'],
      ['--lx-texto-sobre-digital', '--lx-color-digital'],
      ['--lx-texto-sobre-naranja', '--lx-color-naranja'],
      ['--lx-color-luz', '--lx-color-profundidad'],
      ['--lx-color-naranja', '--lx-color-profundidad'],
      ['--lx-texto-sobre-claro', '--lx-color-superficie-clara'],
      ['--lx-texto-sobre-claro-suave', '--lx-color-superficie-clara'],
      ['--lx-color-digital', '--lx-color-blanco'],
      ['--lx-foco-claro', '--lx-color-blanco'],
      ['--lx-texto-sobre-oscuro', '--lx-cristal-fondo-opaco'],
    ];
    for (const [texto, fondo] of pares) {
      const valor = contraste(token(texto), token(fondo));
      expect(valor)
        .withContext(`${texto} sobre ${fondo}: ${valor.toFixed(2)}`)
        .toBeGreaterThanOrEqual(4.5);
    }
    // El blanco sobre naranja no alcanza AA: por eso el token de texto sobre naranja es oscuro.
    expect(contraste('#ffffff', token('--lx-color-naranja'))).toBeLessThan(4.5);
  });

  it('define transiciones habituales entre 150 y 300 ms', () => {
    for (const nombre of ['--lx-duracion-rapida', '--lx-duracion-media', '--lx-duracion-lenta']) {
      const ms = parseFloat(token(nombre));
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) expect(ms).toBe(0);
      else {
        expect(ms).withContext(nombre).toBeGreaterThanOrEqual(150);
        expect(ms).withContext(nombre).toBeLessThanOrEqual(300);
      }
    }
  });

  it('el cristal usa translucidez solo con backdrop-filter y vuelve a opaco en modo ahorro', () => {
    const c = montar(
      '<div class="lx-cristal">a</div><div class="lx-ahorro"><div class="lx-cristal">b</div></div>',
    );
    const [normal, ahorro] = Array.from(c.querySelectorAll<HTMLElement>('.lx-cristal'));
    const admite = CSS.supports('backdrop-filter', 'blur(1px)');
    expect(getComputedStyle(normal).backgroundColor).toBe(
      admite ? 'rgba(16, 48, 92, 0.55)' : 'rgb(16, 48, 92)',
    );
    expect(getComputedStyle(ahorro).backgroundColor).toBe('rgb(16, 48, 92)');
    expect(getComputedStyle(ahorro).backdropFilter).toBe('none');
  });

  it('es opt-in: no altera los tokens vigentes ni el fondo del documento', () => {
    expect(token('--color-primario')).toBe('#0755d9');
    expect(token('--color-foco')).toBe('#b45309');
    expect(token('--color-fondo')).toBe('#f4f6fa');
    expect(getComputedStyle(document.body).backgroundColor).toBe('rgb(244, 246, 250)');
  });
});
