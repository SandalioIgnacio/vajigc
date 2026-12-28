(function () {
  'use strict';
  var V = window.VAJIGC;
  var datos = { paises: [], estados: [], feriados: [] };
  function $(id) { return document.getElementById(id); }

  function opciones(select, valores, todos, elegido) {
    select.textContent = '';
    (todos ? [todos] : []).concat(valores).forEach(function (v) {
      var o = document.createElement('option');
      o.textContent = v;
      o.value = v === todos ? '' : v;
      select.appendChild(o);
    });
    if (elegido !== undefined) select.value = elegido;
  }

  function celda(fila, texto, etiqueta) {
    var c = document.createElement(etiqueta || 'td');
    c.textContent = texto;
    fila.appendChild(c);
    return c;
  }

  function boton(donde, texto, accion) {
    var b = document.createElement('button');
    b.type = 'button';
    b.textContent = texto;
    b.className = 'pequeno';
    b.onclick = accion;
    donde.appendChild(b);
  }

  function fechaLatina(iso) { return iso.split('-').reverse().join('/'); }

  function cargar(aviso) {
    V.llamar('apiListarFeriados', [V.token()], null, function (r) {
      var primera = !datos.paises.length;
      var pais = primera ? 'Bolivia' : $('fPais').value;
      var anio = primera ? '2027' : $('fAnio').value;
      var estado = $('fEstado').value;
      datos = r;
      var anios = ['2027'];
      r.feriados.forEach(function (f) {
        var a = f.fecha.slice(0, 4);
        if (a && anios.indexOf(a) === -1) anios.push(a);
      });
      opciones($('fPais'), r.paises, 'Todos', pais);
      opciones($('fAnio'), anios.sort(), 'Todos', anio);
      opciones($('fEstado'), r.estados, 'Todos', estado);
      opciones($('fPaisForm'), r.paises);
      opciones($('fEstadoForm'), r.estados);
      pintar();
      if (aviso) V.avisar(aviso, true);
    });
  }

  function pintar() {
    var pais = $('fPais').value, anio = $('fAnio').value, estado = $('fEstado').value;
    var grupo = datos.feriados.filter(function (f) {
      return (!pais || f.pais === pais) && (!anio || f.fecha.slice(0, 4) === anio);
    });
    function cuantos(e) { return grupo.filter(function (f) { return f.estado === e; }).length; }
    $('fTotales').textContent = 'Total: ' + grupo.length + ' · Activos: ' + cuantos('ACTIVO') +
      ' · Inactivos: ' + cuantos('INACTIVO') + ' · Pendientes de validación: ' + cuantos('PENDIENTE DE VALIDACIÓN');
    $('fVacio').hidden = grupo.length > 0;
    var tabla = $('fTabla');
    tabla.textContent = '';
    var lista = grupo.filter(function (f) { return !estado || f.estado === estado; })
      .sort(function (a, b) { return (a.fecha + a.pais).localeCompare(b.fecha + b.pais); });
    if (!lista.length) return;
    var cab = tabla.insertRow();
    ['Fecha', 'País', 'Feriado', 'Estado', 'Observaciones', 'Acciones'].forEach(function (t) { celda(cab, t, 'th'); });
    lista.forEach(function (f) {
      var tr = tabla.insertRow();
      [fechaLatina(f.fecha), f.pais, f.nombre, f.estado, f.observaciones].forEach(function (t) { celda(tr, t); });
      var acc = celda(tr, '');
      boton(acc, 'Editar', function () { formulario(f); });
      var nuevo = f.estado === 'ACTIVO' ? 'INACTIVO' : 'ACTIVO';
      boton(acc, nuevo === 'ACTIVO' ? 'Activar' : 'Desactivar', function () {
        if (f.estado === 'PENDIENTE DE VALIDACIÓN' &&
            !confirm('¿Confirmó este feriado con una fuente oficial?')) return;
        V.llamar('apiCambiarEstadoFeriado', [V.token(), f.id, nuevo], null, function () { cargar('Estado actualizado.'); });
      });
      boton(acc, 'Eliminar', function () {
        if (!confirm('¿Eliminar "' + f.nombre + '" del ' + fechaLatina(f.fecha) + ' (' + f.pais + ')?')) return;
        V.llamar('apiEliminarFeriado', [V.token(), f.id], null, function () { cargar('Feriado eliminado.'); });
      });
    });
  }

  function formulario(f) {
    V.avisar('');
    $('fForm').reset();
    $('fId').value = f ? f.id : '';
    $('fTituloForm').textContent = f ? 'Modificando ' + f.id : 'Nuevo feriado (el ID se asigna automáticamente)';
    $('fFecha').value = f ? f.fecha : ($('fAnio').value ? $('fAnio').value + '-01-01' : '');
    $('fPaisForm').value = f ? f.pais : ($('fPais').value || 'Bolivia');
    $('fNombre').value = f ? f.nombre : '';
    $('fEstadoForm').value = f ? f.estado : 'ACTIVO';
    $('fObs').value = f ? f.observaciones : 'Nacional. ';
    $('fForm').hidden = false;
    $('fForm').scrollIntoView();
  }

  $('fPais').onchange = $('fAnio').onchange = $('fEstado').onchange = pintar;
  $('fNuevo').onclick = function () { formulario(null); };
  $('fCancelar').onclick = function () { $('fForm').hidden = true; };
  $('fForm').onsubmit = function (ev) {
    ev.preventDefault();
    var envio = { id: $('fId').value, fecha: $('fFecha').value, pais: $('fPaisForm').value,
      nombre: $('fNombre').value, estado: $('fEstadoForm').value, observaciones: $('fObs').value };
    V.llamar('apiGuardarFeriado', [V.token(), envio], this.querySelector('[type=submit]'), function () {
      $('fForm').hidden = true;
      $('fPais').value = envio.pais;
      var anio = envio.fecha.slice(0, 4);
      if (!$('fAnio').querySelector('option[value="' + anio + '"]')) opciones($('fAnio'), [anio], 'Todos');
      $('fAnio').value = anio;
      cargar('Feriado guardado correctamente.');
    });
  };
  $('fHistorial').onclick = function () {
    var tabla = $('fTablaHistorial');
    if (!tabla.hidden) { tabla.hidden = true; return; }
    V.llamar('apiHistorialFeriados', [V.token()], null, function (lista) {
      tabla.textContent = '';
      var cab = tabla.insertRow();
      ['Fecha y hora', 'Usuario', 'Operación', 'Registro', 'Valor anterior y nuevo'].forEach(function (t) { celda(cab, t, 'th'); });
      lista.forEach(function (h) {
        var tr = tabla.insertRow();
        [h.fecha, h.usuario, h.accion, h.id, h.detalle].forEach(function (t) { celda(tr, t); });
      });
      tabla.hidden = false;
    });
  };

  V.alAbrir['Administración de Feriados'] = { vista: 'vistaFeriados', cargar: cargar };
}());
