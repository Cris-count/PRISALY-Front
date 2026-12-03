import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Aviso } from '../../app/shared/ui/aviso';
import { Avatar, inicialesDe } from '../../app/shared/ui/avatar';
import { EstadoCarga } from '../../app/shared/ui/estado-carga';

/** DC-UX-LIVING-02 (V2): biblioteca `lx-` y componentes compartidos consolidados sobre ella. */
describe('PRISALY Living Experience — componentes V2', () => {
  const montados: HTMLElement[] = [];
  const montar = (html: string): HTMLElement => {
    const c = document.createElement('div');
    c.innerHTML = html;
    document.body.appendChild(c);
    montados.push(c);
    return c;
  };
  afterEach(() => montados.splice(0).forEach((m) => m.remove()));

  const luminancia = (rgb: string): number => {
    const [r, g, b] = (rgb.match(/[\d.]+/g) ?? []).slice(0, 3).map((v) => {
      const c = Number(v) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contraste = (a: string, b: string) => {
    const [x, y] = [luminancia(a), luminancia(b)].sort((m, n) => n - m);
    return (x + 0.05) / (y + 0.05);
  };

  it('botones y controles comparten altura (44 px) y el deshabilitado usa superficie neutra', () => {
    const c = montar(`
      <button class="lx-boton">Principal</button>
      <button class="lx-boton lx-boton--secundario">Secundario</button>
      <button class="lx-boton lx-boton--acento" disabled>Deshabilitado</button>
      <input class="lx-control" />
      <select class="lx-control"><option>a</option></select>`);
    const alturas = Array.from(c.querySelectorAll<HTMLElement>('.lx-boton, .lx-control')).map(
      (e) => e.getBoundingClientRect().height,
    );
    alturas.forEach((h) => expect(h).toBeCloseTo(44, 0));
    const deshabilitado = getComputedStyle(c.querySelector('[disabled]')!);
    expect(deshabilitado.backgroundColor).toBe('rgb(233, 238, 245)');
    expect(deshabilitado.cursor).toBe('not-allowed');
  });

  it('el foco y los colores se adaptan al contexto claro u oscuro', () => {
    const c = montar(`
      <div class="lx-superficie"><button class="lx-boton lx-boton--secundario">a</button></div>
      <div class="lx-escena"><button class="lx-boton lx-boton--secundario">b</button></div>`);
    const [claro, oscuro] = Array.from(c.querySelectorAll<HTMLElement>('button'));
    expect(getComputedStyle(claro).getPropertyValue('--lx-ctx-foco').trim()).toBe('#b45309');
    expect(getComputedStyle(oscuro).getPropertyValue('--lx-ctx-foco').trim()).toBe('#ffa126');
    expect(getComputedStyle(claro).color).toBe('rgb(6, 22, 43)');
    expect(getComputedStyle(oscuro).color).toBe('rgb(255, 255, 255)');
  });

  it('avisos, insignias y botones mantienen contraste AA', () => {
    const c = montar(`
      <div class="lx-aviso lx-aviso--info">a</div><div class="lx-aviso lx-aviso--exito">b</div>
      <div class="lx-aviso lx-aviso--advertencia">c</div><div class="lx-aviso lx-aviso--error">d</div>
      <span class="lx-insignia lx-insignia--neutra">e</span><span class="lx-insignia lx-insignia--acento">f</span>
      <button class="lx-boton">g</button><button class="lx-boton lx-boton--acento">h</button>
      <button class="lx-boton lx-boton--peligro">i</button>`);
    for (const e of Array.from(c.querySelectorAll<HTMLElement>('div, span, button'))) {
      const s = getComputedStyle(e);
      const valor = contraste(s.color, s.backgroundColor);
      expect(valor)
        .withContext(`${e.className}: ${valor.toFixed(2)}`)
        .toBeGreaterThanOrEqual(4.5);
    }
  });

  it('la superficie de lectura y las tablas son opacas (sin cristal bajo el texto)', () => {
    const c = montar(`<div class="lx-escena"><div class="lx-superficie-lectura">
      <div class="lx-tabla-contenedor"><table class="lx-tabla"><tr><td>x</td></tr></table></div></div></div>`);
    expect(getComputedStyle(c.querySelector('.lx-superficie-lectura')!).backgroundColor).toBe(
      'rgb(243, 246, 250)',
    );
    expect(getComputedStyle(c.querySelector('.lx-tabla-contenedor')!).backgroundColor).toBe(
      'rgb(255, 255, 255)',
    );
    expect(getComputedStyle(c.querySelector('td')!).color).toBe('rgb(6, 22, 43)');
  });

  it('las pestañas activas se distinguen por peso y subrayado, no solo por color', () => {
    const c = montar(
      `<nav class="lx-pestanas"><a class="lx-pestana" aria-current="page">A</a><a class="lx-pestana">B</a></nav>`,
    );
    const [activa, normal] = Array.from(c.querySelectorAll<HTMLElement>('.lx-pestana'));
    expect(getComputedStyle(activa).fontWeight).toBe('700');
    expect(getComputedStyle(activa, '::after').transform).toBe('matrix(1, 0, 0, 1, 0, 0)');
    expect(getComputedStyle(normal, '::after').transform).toBe('matrix(0, 0, 0, 1, 0, 0)');
  });

  @Component({
    imports: [Aviso, EstadoCarga, Avatar],
    template: `
      <app-aviso tipo="error" titulo="No se pudo guardar" detalle="HTTP 409 · CONTENT_CONFLICT">
        Otra persona modificó el caso.
      </app-aviso>
      <app-aviso tipo="exito">Guardado.</app-aviso>
      <app-estado-carga mensaje="Consultando…" />
      <app-avatar nombre="María José López Ruiz" />
      <app-avatar [nombre]="''" tamano="grande" />
    `,
  })
  class Anfitrion {}

  it('consolida app-aviso, app-estado-carga y app-avatar sobre la biblioteca', () => {
    const f = TestBed.createComponent(Anfitrion);
    f.detectChanges();
    const raiz = f.nativeElement as HTMLElement;
    const [error, exito] = Array.from(raiz.querySelectorAll<HTMLElement>('.lx-aviso'));
    expect(error.classList).toContain('lx-aviso--error');
    expect(error.getAttribute('role')).toBe('alert');
    expect(exito.getAttribute('role')).toBe('status');
    expect(error.querySelector('.lx-aviso__titulo')?.textContent).toContain('No se pudo guardar');
    // El dato técnico se conserva, plegado, para diagnóstico.
    const detalle = error.querySelector('details.lx-detalle-tecnico')!;
    expect(detalle.hasAttribute('open')).toBeFalse();
    expect(detalle.textContent).toContain('CONTENT_CONFLICT');
    expect(exito.querySelector('details')).toBeNull();

    const carga = raiz.querySelector('.lx-carga')!;
    expect(carga.getAttribute('role')).toBe('status');
    expect(carga.textContent).toContain('Consultando…');

    const [avatar, vacio] = Array.from(raiz.querySelectorAll<HTMLElement>('app-avatar'));
    expect(avatar.textContent?.trim()).toBe('MR');
    expect(avatar.getAttribute('aria-hidden')).toBe('true');
    expect(vacio.querySelector('svg')).not.toBeNull();
    expect(vacio.classList).toContain('lx-avatar--lg');
  });

  it('inicialesDe no inventa identidades', () => {
    expect(inicialesDe('Administrador QA DC106')).toBe('AD');
    expect(inicialesDe('  ángela  ')).toBe('Á');
    expect(inicialesDe('')).toBe('');
    expect(inicialesDe(null)).toBe('');
  });
});
