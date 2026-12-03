// Interacción mínima de la muestra (no forma parte del producto).
(function () {
  const colores = [
    ['Profundidad', '--lx-color-profundidad', 'Escenas inmersivas', '#ffffff'],
    ['Azul institucional', '--lx-color-institucional', 'Navegación y estructura', '#ffffff'],
    ['Azul digital', '--lx-color-digital', 'Acciones principales', '#ffffff'],
    ['Luz ambiental', '--lx-color-luz', 'Reflejos y detalles', '#06162b'],
    ['Naranja de identidad', '--lx-color-naranja', 'Identidad y selección', '#1b1003'],
    ['Superficie clara', '--lx-color-superficie-clara', 'Formularios y lectura', '#06162b'],
    ['Blanco', '--lx-color-blanco', 'Texto sobre oscuro', '#06162b'],
  ];
  const raiz = getComputedStyle(document.documentElement);
  const paleta = document.getElementById('paleta');
  for (const [nombre, token, uso, texto] of colores) {
    const valor = raiz.getPropertyValue(token).trim().toUpperCase();
    const tarjeta = document.createElement('div');
    tarjeta.className = 'muestra-color lx-cristal';
    tarjeta.innerHTML =
      '<div class="chip" style="background:var(' +
      token +
      ');color:' +
      texto +
      ';display:grid;place-items:center;font-weight:700">Aa</div>' +
      '<strong>' +
      nombre +
      '</strong><small class="lx-texto-suave">' +
      uso +
      '</small><code>' +
      valor +
      '</code>';
    paleta.appendChild(tarjeta);
  }

  document.getElementById('reproducir').addEventListener('click', function () {
    document.querySelectorAll('.lx-entrada').forEach(function (el) {
      el.classList.remove('lx-entrada');
      void el.offsetWidth;
      el.classList.add('lx-entrada');
    });
  });

  const ahorro = document.getElementById('ahorro');
  ahorro.addEventListener('click', function () {
    const activo = document.getElementById('muestra').classList.toggle('lx-ahorro');
    ahorro.setAttribute('aria-pressed', String(activo));
  });

  const modal = document.getElementById('modal');
  document.getElementById('abrir-modal').addEventListener('click', function () {
    modal.showModal();
  });
  ['cerrar-modal', 'confirmar-modal'].forEach(function (id) {
    document.getElementById(id).addEventListener('click', function () {
      modal.close();
    });
  });

  document.querySelectorAll('.lx-reflejo-cursor').forEach(function (el) {
    el.addEventListener('pointermove', function (e) {
      const r = el.getBoundingClientRect();
      el.style.setProperty('--lx-reflejo-x', ((e.clientX - r.left) / r.width) * 100 + '%');
      el.style.setProperty('--lx-reflejo-y', ((e.clientY - r.top) / r.height) * 100 + '%');
    });
  });

  const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const estado = document.getElementById('estado-movimiento');
  if (estado)
    estado.textContent = reducido
      ? 'Movimiento reducido activo en este equipo: sin desplazamientos.'
      : 'Con «reducir movimiento» del sistema, las duraciones pasan a 0 ms.';
})();
