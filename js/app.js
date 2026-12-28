(function () {
  'use strict';
  // El token vive solo en memoria: al recargar la página se vuelve a ingresar.
  var token = '';
  var obligatorio = false;
  var pideNickname = false;

  function $(id) { return document.getElementById(id); }

  // Los módulos se registran en alAbrir y usan estas funciones comunes.
  var V = window.VAJIGC = { alAbrir: {}, alSalir: [], token: function () { return token; } };

  function avisar(texto, correcto) {
    var m = $('mensaje');
    m.textContent = texto || '';
    m.className = correcto ? 'ok' : '';
    m.hidden = !texto;
  }

  function mostrar(vista) {
    if (vista === 'vistaIngreso' || vista === 'vistaSalida') { // al salir no quedan datos en pantalla
      Array.prototype.forEach.call(document.querySelectorAll('#vistaPanel table'), function (t) { t.textContent = ''; });
    }
    ['vistaBienvenida', 'vistaIngreso', 'vistaCambio', 'vistaPanel', 'vistaSalida'].forEach(function (v) { $(v).hidden = v !== vista; });
    $('sesion').hidden = vista !== 'vistaPanel';
  }

  function salirAlIngreso(texto) {
    token = '';
    V.alSalir.forEach(function (f) { f(); });
    $('formIngreso').reset();
    $('formCambio').reset();
    mostrar('vistaIngreso');
    avisar(texto);
  }

  /** Llama al servidor con fetch() y bloquea el botón mientras responde. */
  function llamar(funcion, argumentos, boton, alTerminar, alFallar) {
    if (boton) boton.disabled = true;
    avisar('');
    window.VAJIGC_API(funcion, argumentos).then(function (r) {
      if (boton) boton.disabled = false;
      alTerminar(r);
    }, function (e) {
      if (boton) boton.disabled = false;
      var texto = String(e.message || e);
      if (texto.indexOf('La sesión expiró') === 0) salirAlIngreso(texto);
      else if (alFallar) alFallar(texto);
      else avisar(texto);
    });
  }

  function abrirPanel() {
    llamar('apiPanel', [token], null, function (datos) {
      $('quien').textContent = datos.nombre + ' (' + datos.rol + ')';
      $('menu').textContent = '';
  
      // Módulos permitidos exclusivamente para SUPERVISOR
      var modulosSupervisor = [
        'Dashboard',
        'Registrar expediente',
        'Seguimiento',
        'Catálogos',
        'Reportes'
      ];
  
      // Filtrar módulos según el rol
      var modulos = datos.modulos || [];
  
      if (datos.rol === 'SUPERVISOR') {
        modulos = modulos.filter(function (nombre) {
          return modulosSupervisor.indexOf(nombre) !== -1;
        });
      }
  
      // Construir el menú
      modulos.forEach(function (nombre, i) {
        var b = document.createElement('button');
        b.type = 'button';
        b.textContent = nombre;
  
        b.onclick = function () {
          abrirModulo(nombre, b);
        };
  
        $('menu').appendChild(b);
  
        if (i === 0) {
          abrirModulo(nombre, b);
        }
      });
  
      mostrar('vistaPanel');
    });
  }

  function abrirModulo(nombre, boton) {
    Array.prototype.forEach.call($('menu').children, function (b) { b.removeAttribute('aria-current'); });
    boton.setAttribute('aria-current', 'page');
    $('tituloModulo').textContent = nombre;
    $('textoModulo').textContent = 'Este módulo está en construcción.';
    avisar('');
    var modulo = V.alAbrir[nombre];
    $('vistaGeneral').hidden = !!modulo;
    // Varios módulos comparten contenedor: primero se ocultan todos.
    Object.keys(V.alAbrir).forEach(function (n) { $(V.alAbrir[n].vista).hidden = true; });
    if (modulo) $(modulo.vista).hidden = false;
    if (modulo) modulo.cargar();
  }
  /** Botón "Ver" en cada contraseña: se vuelve a ocultar solo a los 8 segundos. */
  Array.prototype.forEach.call(document.querySelectorAll('input[type=password]'), function (campo) {
    var caja = document.createElement('div');
    caja.className = 'clave';
    campo.parentNode.insertBefore(caja, campo);
    caja.appendChild(campo);
    var ojo = document.createElement('button');
    ojo.type = 'button';
    ojo.className = 'ojo';
    caja.appendChild(ojo);
    var reloj = 0;
    function ver(si) {
      clearTimeout(reloj);
      campo.type = si ? 'text' : 'password';
      ojo.textContent = si ? 'Ocultar' : 'Ver';
      ojo.setAttribute('aria-label', (si ? 'Ocultar' : 'Mostrar') + ' contraseña');
      if (si) reloj = setTimeout(function () { ver(false); }, 8000);
    }
    ojo.onclick = function () { ver(campo.type === 'password'); };
    campo.form.addEventListener('submit', function () { ver(false); });
    campo.form.addEventListener('reset', function () { ver(false); });
    ver(false);
  });

  V.llamar = llamar;
  V.avisar = avisar;

  function abrirCambio(esObligatorio) {
    obligatorio = esObligatorio;
    $('formCambio').reset();
    $('campoNickname').hidden = !pideNickname;
    $('nuevoNickname').required = pideNickname;
    $('cancelarCambio').textContent = esObligatorio ? 'Salir' : 'Cancelar';
    mostrar('vistaCambio');
  }

  $('formIngreso').onsubmit = function (ev) {
    ev.preventDefault();
    llamar('apiIniciarSesion', [$('nickname').value, $('password').value],
      this.querySelector('button'), function (r) {
        $('password').value = '';
        if (!r.ok) return avisar(r.mensaje);
        token = r.token;
        pideNickname = r.cambiarNickname;
        if (r.cambiarPassword) abrirCambio(true);
        else abrirPanel();
      });
  };

  $('formCambio').onsubmit = function (ev) {
    ev.preventDefault();
    if ($('nueva').value !== $('repetir').value) return avisar('Las contraseñas nuevas no coinciden.');
    llamar('apiCambiarPassword', [token, $('actual').value, $('nueva').value, $('nuevoNickname').value],
      this.querySelector('button'), function (r) {
        token = r.token;
        pideNickname = false;
        abrirPanel();
        avisar('Contraseña actualizada. Su usuario es ' + r.nickname + '.', true);
      });
  };

  // "Hasta luego" solo aparece cuando el servidor confirma que la sesión quedó invalidada.
  function cerrar() {
    llamar('apiCerrarSesion', [token], $('salir'), function () {
      salirAlIngreso('');
      mostrar('vistaSalida');
    });
  }
  $('continuar').onclick = function () { mostrar('vistaIngreso'); $('nickname').focus(); };
  $('volver').onclick = function () { mostrar('vistaIngreso'); $('nickname').focus(); };
  $('salir').onclick = cerrar;
  $('abrirCambio').onclick = function () { avisar(''); abrirCambio(false); };
  $('cancelarCambio').onclick = function () {
    if (obligatorio) cerrar();
    else { avisar(''); mostrar('vistaPanel'); }
  };
}());
