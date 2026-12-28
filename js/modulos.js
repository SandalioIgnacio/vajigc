(function () {
  'use strict';
  var V = window.VAJIGC;
  var vista = document.getElementById('vistaModulo');
  var turno = 0;       // descarta respuestas de un módulo que ya se cerró
  var opciones = null; // listas y permisos que entrega el servidor

  /* ---------- Ayudas: los datos se insertan siempre como texto ---------- */

  function el(etiqueta, atributos, hijos) {
    var n = document.createElement(etiqueta);
    Object.keys(atributos || {}).forEach(function (k) {
      if (k === 'texto') n.textContent = atributos[k];
      else if (k.indexOf('on') === 0) n[k] = atributos[k];
      else if (atributos[k] !== false && atributos[k] !== undefined) n.setAttribute(k, atributos[k]);
    });
    (hijos || []).forEach(function (h) { if (h) n.appendChild(typeof h === 'string' ? document.createTextNode(h) : h); });
    return n;
  }
  function boton(texto, accion, clase) {
    return el('button', { type: 'button', texto: texto, onclick: accion, class: clase || 'pequeno' });
  }
  function select(valores, elegido, vacio) {
    var s = el('select');
    if (vacio !== undefined) s.appendChild(el('option', { value: '', texto: vacio }));
    var lista = valores.map(function (v) { return typeof v === 'string' ? [v, v] : v; });
    // Un valor ya guardado que no está en la lista se conserva.
    if (elegido && !lista.some(function (v) { return v[0] === elegido; })) lista.push([elegido, elegido]);
    lista.forEach(function (v) { s.appendChild(el('option', { value: v[0], texto: v[1] })); });
    s.value = elegido || (vacio !== undefined ? '' : (lista[0] || [''])[0]);
    return s;
  }
  function campo(rotulo, control, ayuda) {
    return el('label', {}, [el('span', { texto: rotulo }), control, ayuda ? el('small', { texto: ayuda }) : null]);
  }
  function tabla(encabezados, filas) {
    if (!filas.length) return el('p', { class: 'nota', texto: 'No hay datos para mostrar.' });
    return el('div', { class: 'tabla' }, [el('table', {}, [el('thead', {}, [el('tr', {},
      encabezados.map(function (t) { return el('th', { texto: t }); }))]),
    el('tbody', {}, filas.map(function (f) {
      return el('tr', {}, f.map(function (c) {
        return c && c.nodeType ? el('td', {}, [c]) : el('td', { texto: c === undefined ? '' : String(c) });
      }));
    }))])]);
  }
  function fecha(iso) { return iso ? iso.split('-').reverse().join('/') : ''; }
  function estado(texto) {
    var clase = { 'EN PLAZO': 'e-ok', 'POR VENCER': 'e-aviso', 'PLAZO VENCIDO': 'e-mal', 'CERRADO': 'e-fin' }[texto] || '';
    return el('span', { class: 'estado ' + clase, texto: texto });
  }
  function titulo(texto) { return el('h1', { texto: texto }); }
  function limpiar() { vista.textContent = ''; }
  function mostrar() { limpiar(); Array.prototype.forEach.call(arguments, function (n) { if (n) vista.appendChild(n); }); }

  /** Llama al servidor e ignora la respuesta si el usuario ya cambió de pantalla. */
  function pedir(funcion, argumentos, alTerminar, control) {
    var mio = turno;
    V.llamar(funcion, [V.token()].concat(argumentos), control, function (r) {
      if (mio === turno) alTerminar(r);
    });
  }

  function descargar(nombre, blob, contenedor) {
    var url = URL.createObjectURL(blob);
    var enlace = el('a', { href: url, download: nombre, texto: 'Descargar ' + nombre, class: 'enlace' });
    contenedor.textContent = '';
    contenedor.appendChild(enlace);
    contenedor.appendChild(el('a', { href: url, target: '_blank', rel: 'noopener', texto: 'Abrir en otra pestaña', class: 'enlace' }));
    enlace.click();
  }
  function deBase64(base64, tipo) {
    var binario = atob(base64);
    var bytes = new Uint8Array(binario.length);
    for (var i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
    return new Blob([bytes], { type: tipo });
  }
  function csv(lista, columnas, contenedor) {
    function celda(v) {
      v = String(v === undefined ? '' : v);
      if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; // evita fórmulas al abrir en Excel
      return '"' + v.replace(/"/g, '""') + '"';
    }
    var lineas = [columnas.map(celda).join(';')].concat(lista.map(function (r) {
      return columnas.map(function (c) { return celda(r[c]); }).join(';');
    }));
    descargar('VAJIGC_reporte.csv', new Blob(['\ufeff' + lineas.join('\r\n')], { type: 'text/csv;charset=utf-8' }), contenedor);
  }

  /* ---------- Lista de expedientes ---------- */

  var COLUMNAS = ['ID', 'Hoja de ruta', 'Origen', 'Ingreso', 'Remitente', 'Asunto', 'Área', 'Límite', 'Días', 'Estado', ''];

  function filasExpedientes(lista, volver) {
    return lista.map(function (r) {
      return [r.ID_Registro, r.Nro_Hoja_Ruta, r.Origen, fecha(r.Fecha_Ingreso), r.Remitente, r.Asunto,
        r.Area_Destino, fecha(r.Fecha_Limite), r.Dias_Habiles_Restantes,
        r.Estado_Registro === 'ANULADO' ? 'ANULADO' : estado(r.Estado_Alerta),
        boton('Ver', function () { detalle(r.ID_Registro, volver); })];
    });
  }

  function pendiente(r) { return r.Estado_Registro !== 'ANULADO' && r.Estado_Alerta !== 'CERRADO'; }

  function urgencia(a, b) {
    var x = a.Fecha_Limite || '9999', y = b.Fecha_Limite || '9999';
    return x.localeCompare(y) || a.ID_Registro.localeCompare(b.ID_Registro);
  }

  function avisoFeriados(lista) {
    var faltan = {};
    lista.forEach(function (r) {
      if (pendiente(r)) (r.sinFeriados || []).forEach(function (s) { faltan[s] = true; });
    });
    var t = Object.keys(faltan);
    return t.length ? el('p', { class: 'aviso', texto: 'Atención: no hay feriados cargados para ' + t.join(', ') +
      '. Esos plazos solo descuentan sábados, domingos y los feriados disponibles.' }) : null;
  }

  /** Lista con buscador y filtros. opcion: {titulo, nota, base, orden} */
  function listado(opcion) {
    mostrar(titulo(opcion.titulo), el('p', { texto: 'Cargando…' }));
    pedir('apiListarRegistros', [], function (todos) {
      var lista = todos.filter(opcion.base).sort(opcion.orden || function (a, b) { return b.ID_Registro.localeCompare(a.ID_Registro); });
      var busca = el('input', { type: 'search', placeholder: 'ID, hoja de ruta, cite, remitente, asunto…', maxlength: 100 });
      var fOrigen = select(['SERVICIO CENTRAL', 'SERVICIO EXTERIOR'], '', 'Todos');
      var fEstado = select(['EN PLAZO', 'POR VENCER', 'PLAZO VENCIDO', 'CERRADO', 'SIN FECHA LÍMITE'], opcion.estado || '', 'Todos');
      var resultado = el('div');
      function pintar() {
        var q = busca.value.toLowerCase();
        var f = lista.filter(function (r) {
          return (!fOrigen.value || r.Origen === fOrigen.value) && (!fEstado.value || r.Estado_Alerta === fEstado.value) &&
            (!q || [r.ID_Registro, r.Nro_Hoja_Ruta, r.Cite, r.Remitente, r.Asunto, r.Derivado_A, r.Area_Destino]
              .join(' ').toLowerCase().indexOf(q) !== -1);
        });
        resultado.textContent = '';
        resultado.appendChild(el('p', { class: 'nota', texto: f.length + ' expediente(s)' }));
        resultado.appendChild(tabla(COLUMNAS, filasExpedientes(f, function () { listado(opcion); })));
      }
      busca.oninput = pintar;
      fOrigen.onchange = fEstado.onchange = pintar;
      mostrar(titulo(opcion.titulo), opcion.nota ? el('p', { class: 'nota', texto: opcion.nota }) : null,
        avisoFeriados(lista),
        el('div', { class: 'filtros' }, [campo('Buscar', busca), campo('Origen', fOrigen), campo('Estado', fEstado)]), resultado);
      pintar();
    });
  }

  /* ---------- Dashboard ---------- */

  function dashboard() {
    mostrar(titulo('Dashboard'), el('p', { texto: 'Cargando…' }));
    pedir('apiListarRegistros', [], function (todos) {
      var vigentes = todos.filter(function (r) { return r.Estado_Registro !== 'ANULADO'; });
      var detalleTarjeta = el('div');
      function tarjeta(nombre, lista, clase) {
        return el('button', { type: 'button', class: 'indicador ' + (clase || ''), onclick: function () {
          detalleTarjeta.textContent = '';
          detalleTarjeta.appendChild(el('h2', { texto: nombre }));
          detalleTarjeta.appendChild(tabla(COLUMNAS, filasExpedientes(lista.slice().sort(urgencia), dashboard)));
        } }, [el('strong', { texto: String(lista.length) }), el('span', { texto: nombre })]);
      }
      function por(estadoBuscado) { return vigentes.filter(function (r) { return r.Estado_Alerta === estadoBuscado; }); }
      function barras(nombre, clave) {
        var cuenta = {};
        vigentes.forEach(function (r) { var k = r[clave] || '(sin dato)'; cuenta[k] = (cuenta[k] || 0) + 1; });
        var claves = Object.keys(cuenta).sort(function (a, b) { return cuenta[b] - cuenta[a]; });
        var max = claves.length ? cuenta[claves[0]] : 1;
        return el('div', { class: 'grafico' }, [el('h2', { texto: nombre })].concat(claves.map(function (k) {
          var barra = el('i');
          barra.style.width = (100 * cuenta[k] / max) + '%';
          return el('div', { class: 'barra' }, [el('span', { texto: k }), el('div', {}, [barra]), el('b', { texto: String(cuenta[k]) })]);
        })));
      }
      mostrar(titulo('Dashboard'), avisoFeriados(vigentes),
        el('div', { class: 'indicadores' }, [
          tarjeta('Total', vigentes), tarjeta('Pendientes', vigentes.filter(pendiente)),
          tarjeta('En plazo', por('EN PLAZO'), 'e-ok'), tarjeta('Por vencer', por('POR VENCER'), 'e-aviso'),
          tarjeta('Vencidos', por('PLAZO VENCIDO'), 'e-mal'), tarjeta('Cerrados', por('CERRADO'), 'e-fin'),
          tarjeta('Sin fecha límite', por('SIN FECHA LÍMITE'))
        ]),
        opciones.permisos.verReportes ? el('div', { class: 'graficos' },
          [barras('Por área destino', 'Area_Destino'), barras('Por origen', 'Origen')]) : null,
        detalleTarjeta);
    });
  }

  /* ---------- Formulario de registro y modificación ---------- */

  function formulario(registro, volver) {
    turno++;
    var r = registro || {};
    var nuevo = !r.ID_Registro;
    var p = opciones.permisos;
    var puedeAsignar = nuevo ? p.asignarAlRegistrar : p.asignar;
    function texto(nombre, max, extra) {
      var n = el('input', Object.assign({ maxlength: max, name: nombre }, extra || {}));
      n.value = r[nombre] || '';
      return n;
    }
    function dia(nombre) { return texto(nombre, 10, { type: 'date', min: '1900-01-01', max: '2199-12-31' }); }
    function area(nombre, max) {
      var n = el('textarea', { name: nombre, maxlength: max, rows: 3 });
      n.value = r[nombre] || '';
      return n;
    }
    function sugerencias(id, valores) {
      return el('datalist', { id: id }, valores.map(function (v) { return el('option', { value: v }); }));
    }
    var personas = opciones.personal.concat(opciones.usuarios.map(function (u) { return u.nombre; }))
      .filter(function (v, i, a) { return a.indexOf(v) === i; }).sort();

    var c = {
      Origen: select(opciones.origenes, r.Origen, 'Seleccione…'),
      Nro_Hoja_Ruta: texto('Nro_Hoja_Ruta', 50, { required: true }),
      Cite: texto('Cite', 100),
      Fecha_Ingreso: dia('Fecha_Ingreso'),
      Pais_Remitente: select(opciones.paises, r.Pais_Remitente, 'Seleccione…'),
      Consulado_Embajada: texto('Consulado_Embajada', 150, { list: 'lConsulados' }),
      Remitente: texto('Remitente', 200, { required: true }),
      Asunto: area('Asunto', 1000),
      Area_Destino: select(opciones.areas, r.Area_Destino, 'Sin asignar'),
      Derivado_A: texto('Derivado_A', 150, { list: 'lPersonas', autocomplete: 'off' }),
      ID_Responsable: select(opciones.usuarios.map(function (u) { return [u.id, u.nombre]; }), r.ID_Responsable, 'Sin responsable'),
      Se_Encuentra_Con: texto('Se_Encuentra_Con', 150, { list: 'lPersonas', autocomplete: 'off' }),
      Providencia: area('Providencia', 2000),
      Fecha_Limite: dia('Fecha_Limite'),
      Fecha_Respuesta: dia('Fecha_Respuesta'),
      Observaciones: area('Observaciones', 2000)
    };
    c.Origen.required = c.Fecha_Ingreso.required = c.Asunto.required = true;
    if (nuevo) {
      var hoy = new Date();
      c.Fecha_Ingreso.value = new Date(hoy.getTime() - hoy.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    }
    if (!puedeAsignar) c.Area_Destino.disabled = c.Derivado_A.disabled = c.ID_Responsable.disabled = true;
    function exterior() { c.Pais_Remitente.required = c.Origen.value === 'SERVICIO EXTERIOR'; }
    c.Origen.onchange = exterior;
    exterior();

    var pdf = el('input', { type: 'file', accept: 'application/pdf,.pdf' });
    var guardar = el('button', { type: 'submit', texto: nuevo ? 'Registrar expediente' : 'Guardar cambios' });
    var form = el('form', { class: 'rejilla' }, [
      campo('Origen *', c.Origen), campo('Nro. de hoja de ruta *', c.Nro_Hoja_Ruta), campo('Cite', c.Cite),
      campo('Fecha de ingreso *', c.Fecha_Ingreso), campo('País remitente', c.Pais_Remitente, 'Obligatorio en Servicio Exterior'),
      campo('Consulado / Embajada', c.Consulado_Embajada), campo('Remitente *', c.Remitente),
      el('div', { class: 'entero' }, [campo('Asunto *', c.Asunto)]),
      campo('Área destino', c.Area_Destino), campo('Derivado a', c.Derivado_A), campo('Responsable en el sistema', c.ID_Responsable),
      campo('Se encuentra con', c.Se_Encuentra_Con), campo('Fecha límite', c.Fecha_Limite), campo('Fecha de respuesta', c.Fecha_Respuesta, 'Al llenarla el expediente queda CERRADO'),
      el('div', { class: 'entero' }, [campo('Providencia', c.Providencia)]),
      el('div', { class: 'entero' }, [campo('Observaciones', c.Observaciones)]),
      nuevo && p.adjuntarDocumentos ? el('div', { class: 'entero' }, [campo('Documento PDF (opcional, máximo 10 MB)', pdf)]) : null,
      el('div', { class: 'entero acciones' }, [guardar,
        boton(nuevo ? 'Limpiar' : 'Cancelar', function () { if (nuevo) formulario(null); else volver(); }, 'secundario oscuro')])
    ]);

    form.onsubmit = function (ev) {
      ev.preventDefault();
      var datos = { ID_Registro: r.ID_Registro || '', Version: r.Version };
      Object.keys(c).forEach(function (k) { datos[k] = c[k].value; });
      var archivo = pdf.files && pdf.files[0];
      if (archivo && archivo.size > 10 * 1024 * 1024) return V.avisar('El PDF supera 10 MB.');
      if (!confirm((nuevo ? '¿Registrar el expediente' : '¿Guardar los cambios del expediente') + ' con hoja de ruta ' +
        datos.Nro_Hoja_Ruta + '?')) return;
      enviar(datos, archivo);
    };

    function enviar(datos, archivo) {
      pedir('apiGuardarRegistro', [datos], function (res) {
        if (!res.ok) {
          if (confirm('La hoja de ruta ya está registrada en el expediente ' + res.repetido + '. ¿Guardar de todas formas?')) {
            datos.permitirRepetida = true;
            enviar(datos, archivo);
          }
          return;
        }
        function terminar(aviso, correcto) {
          detalle(res.id, volver || function () { formulario(null); }, function () { V.avisar(aviso, correcto); });
        }
        if (!archivo) return terminar(res.mensaje, true);
        // El expediente ya existe: se bloquea el formulario para no duplicarlo.
        guardar.disabled = true;
        leerPdf(archivo, function (base64) {
          V.llamar('apiSubirPdf', [V.token(), res.id, base64, false], null,
            function (s) { terminar(res.mensaje + ' ' + s.mensaje, true); },
            function (error) { terminar(res.mensaje + ' Pero el PDF no se guardó: ' + error, false); });
        });
      }, guardar);
    }

    mostrar(titulo(nuevo ? 'Registrar expediente' : 'Modificar expediente ' + r.ID_Registro),
      el('p', { class: 'nota', texto: 'Los campos con * son obligatorios.' + (nuevo ? ' El ID se asigna al guardar.' : '') }),
      form, sugerencias('lPersonas', personas), sugerencias('lConsulados', opciones.consulados));
  }

  function leerPdf(archivo, listo) {
    var lector = new FileReader();
    lector.onload = function () { listo(String(lector.result).split(',')[1]); };
    lector.onerror = function () { V.avisar('No se pudo leer el archivo.'); };
    lector.readAsDataURL(archivo);
  }

  /* ---------- Detalle ---------- */

  function detalle(id, volver, despues) {
    turno++;
    mostrar(el('p', { texto: 'Cargando expediente ' + id + '…' }));
    pedir('apiDetalleRegistro', [id], function (d) {
      var r = d.registro, p = opciones.permisos;
      var anulado = r.Estado_Registro === 'ANULADO';
      function nombreUsuario(u) {
        var x = opciones.usuarios.filter(function (y) { return y.id === u; })[0];
        return x ? x.nombre : u;
      }
      var campos = [['Origen', r.Origen], ['Hoja de ruta', r.Nro_Hoja_Ruta], ['Cite', r.Cite],
        ['Fecha de ingreso', fecha(r.Fecha_Ingreso)], ['País remitente', r.Pais_Remitente],
        ['Consulado / Embajada', r.Consulado_Embajada], ['Remitente', r.Remitente], ['Asunto', r.Asunto],
        ['Área destino', r.Area_Destino], ['Derivado a', r.Derivado_A], ['Responsable', nombreUsuario(r.ID_Responsable)],
        ['Se encuentra con', r.Se_Encuentra_Con], ['Providencia', r.Providencia], ['Fecha límite', fecha(r.Fecha_Limite)],
        ['Fecha de respuesta', fecha(r.Fecha_Respuesta)], ['Días hábiles restantes', r.Dias_Habiles_Restantes],
        ['Antigüedad (días hábiles)', r.Antiguedad_Pendiente], ['Observaciones', r.Observaciones],
        ['Actualizado', r.Fecha_Actualizacion]];

      var salida = el('div', { class: 'descargas' });
      var documento = [el('h2', { texto: 'Documento PDF' })];
      documento.push(el('p', { texto: r.tienePdf ? r.Nombre_Archivo_PDF : 'Sin documento adjunto.' }));
      if (r.tienePdf && p.verDocumentos) {
        documento.push(boton('Obtener PDF', function () {
          var b = this;
          pedir('apiVerPdf', [id], function (pdf) { descargar(pdf.nombre, deBase64(pdf.base64, pdf.tipo), salida); }, b);
        }), salida);
      }
      if (p.adjuntarDocumentos && !anulado) {
        var archivo = el('input', { type: 'file', accept: 'application/pdf,.pdf' });
        documento.push(campo(r.tienePdf ? 'Reemplazar (la versión anterior se conserva)' : 'Adjuntar PDF (máximo 10 MB)', archivo),
          boton('Guardar PDF', function () {
            var b = this, f = archivo.files && archivo.files[0];
            if (!f) return V.avisar('Seleccione un archivo PDF.');
            if (f.size > 10 * 1024 * 1024) return V.avisar('El PDF supera 10 MB.');
            if (!confirm((r.tienePdf ? '¿Reemplazar el documento' : '¿Adjuntar el documento') + ' del expediente ' + id + '?')) return;
            b.disabled = true;
            leerPdf(f, function (base64) {
              b.disabled = false;
              pedir('apiSubirPdf', [id, base64, r.tienePdf], function (s) {
                detalle(id, volver, function () { V.avisar(s.mensaje, true); });
              }, b);
            });
          }));
      }

      var acciones = el('div', { class: 'acciones' }, [
        volver ? boton('← Volver', volver, 'secundario oscuro') : null,
        p.modificar && !anulado ? boton('Modificar', function () {
          formulario(r, function () { detalle(id, volver); });
        }) : null,
        p.anular && !anulado ? boton('Anular', function () {
          var motivo = prompt('Motivo de la anulación (el expediente no se borra):');
          if (motivo === null) return;
          pedir('apiAnularRegistro', [id, motivo], function (res) {
            detalle(id, volver, function () { V.avisar(res.mensaje, true); });
          }, this);
        }) : null
      ]);

      mostrar(titulo('Expediente ' + id),
        el('p', {}, [anulado ? el('span', { class: 'estado e-mal', texto: 'ANULADO' }) : estado(r.Estado_Alerta)]),
        avisoFeriados([r]), acciones,
        el('dl', {}, campos.reduce(function (a, x) {
          return a.concat([el('dt', { texto: x[0] }), el('dd', { texto: x[1] === '' ? '—' : String(x[1]) })]);
        }, [])),
        el('div', {}, documento),
        d.historial ? el('h2', { texto: 'Historial del expediente' }) : null,
        d.historial ? tabla(['Fecha y hora', 'Usuario', 'Acción', 'Campo', 'Antes', 'Después', 'Nota'],
          d.historial.map(function (h) { return [h.fecha, h.usuario, h.accion, h.campo, h.antes, h.despues, h.nota]; })) : null);
      vista.scrollIntoView();
      if (despues) despues();
    });
  }

  /* ---------- Historial y Auditoría ---------- */

  function bitacora(nombre, funcion, encabezados, fila) {
    mostrar(titulo(nombre), el('p', { texto: 'Cargando…' }));
    pedir(funcion, [], function (lista) {
      var busca = el('input', { type: 'search', maxlength: 100 });
      var resultado = el('div');
      function pintar() {
        var q = busca.value.toLowerCase();
        resultado.textContent = '';
        resultado.appendChild(tabla(encabezados, lista.map(fila).filter(function (f) {
          return !q || f.join(' ').toLowerCase().indexOf(q) !== -1;
        })));
      }
      busca.oninput = pintar;
      mostrar(titulo(nombre), el('p', { class: 'nota', texto: 'Últimos 300 eventos. Solo lectura.' }),
        el('div', { class: 'filtros' }, [campo('Buscar', busca)]), resultado);
      pintar();
    });
  }

  /* ---------- Catálogos ---------- */

  function catalogos(categoria) {
    mostrar(titulo('Catálogos'), el('p', { texto: 'Cargando…' }));
    pedir('apiListarCatalogos', [], function (d) {
      var filtro = select(d.categorias, categoria || d.categorias[0]);
      var resultado = el('div'), zona = el('div');
      function editar(x) {
        var codigo = el('input', { maxlength: 30 }), desc = el('input', { maxlength: 150, required: true });
        codigo.value = x.codigo || '';
        desc.value = x.descripcion || '';
        var est = select(['ACTIVO', 'INACTIVO'], x.estado || 'ACTIVO');
        var form = el('form', { class: 'rejilla' }, [campo('Descripción *', desc), campo('Código', codigo), campo('Estado', est),
          el('div', { class: 'entero acciones' }, [el('button', { type: 'submit', texto: 'Guardar' }),
            boton('Cancelar', function () { zona.textContent = ''; }, 'secundario oscuro')])]);
        form.onsubmit = function (ev) {
          ev.preventDefault();
          pedir('apiGuardarCatalogo', [{ id: x.id || '', categoria: filtro.value, codigo: codigo.value,
            descripcion: desc.value, estado: est.value }], function () {
            opciones = null;
            recargarOpciones(function () { catalogos(filtro.value); V.avisar('Guardado.', true); });
          }, form.querySelector('[type=submit]'));
        };
        zona.textContent = '';
        zona.appendChild(el('h2', { texto: (x.id ? 'Modificar' : 'Nuevo') + ' en ' + filtro.value }));
        zona.appendChild(form);
      }
      function pintar() {
        resultado.textContent = '';
        zona.textContent = '';
        resultado.appendChild(tabla(['Descripción', 'Código', 'Estado', ''],
          d.elementos.filter(function (x) { return x.categoria === filtro.value; }).map(function (x) {
            return [x.descripcion, x.codigo, x.estado, boton('Editar', function () { editar(x); })];
          })));
      }
      filtro.onchange = pintar;
      mostrar(titulo('Catálogos'), el('div', { class: 'filtros' }, [campo('Categoría', filtro),
        boton('Agregar', function () { editar({}); })]), zona, resultado);
      pintar();
    });
  }

  /* ---------- Usuarios ---------- */

  function usuarios(entrega) {
    mostrar(titulo('Usuarios'), el('p', { texto: 'Cargando…' }));
    pedir('apiListarUsuarios', [], function (d) {
      var zona = el('div');
      function entregar(res) {
        opciones = null;
        recargarOpciones(function () { usuarios(res); });
      }
      function editar(u) {
        var nombre = el('input', { maxlength: 120, required: true }), nick = el('input', { maxlength: 30, autocomplete: 'off' });
        var obs = el('input', { maxlength: 500 });
        nombre.value = u.nombre || '';
        obs.value = u.observaciones || '';
        nick.value = u.nickname || '';
        nick.disabled = !!u.id;
        nick.required = !u.id;
        var rol = select(d.roles, u.rol || 'REGISTRADOR'), est = select(d.estados, u.estado || 'ACTIVO');
        var areaUsuario = select(d.areas, u.area, 'Sin área');
        var form = el('form', { class: 'rejilla' }, [campo('Nombre y apellidos *', nombre),
          campo(u.id ? 'Usuario' : 'Usuario provisional *', nick), campo('Rol', rol), campo('Área', areaUsuario),
          campo('Estado', est), campo('Observaciones', obs),
          el('div', { class: 'entero acciones' }, [el('button', { type: 'submit', texto: 'Guardar' }),
            boton('Cancelar', function () { zona.textContent = ''; }, 'secundario oscuro')])]);
        form.onsubmit = function (ev) {
          ev.preventDefault();
          if (!confirm('¿Guardar el usuario ' + nombre.value + ' con rol ' + rol.value + '?')) return;
          pedir('apiGuardarUsuario', [{ id: u.id || '', nombre: nombre.value, nickname: nick.value, rol: rol.value,
            area: areaUsuario.value, estado: est.value, observaciones: obs.value }], function (res) {
            entregar(res.temporal ? res : null);
          }, form.querySelector('[type=submit]'));
        };
        zona.textContent = '';
        zona.appendChild(el('h2', { texto: u.id ? 'Modificar usuario' : 'Nuevo usuario' }));
        zona.appendChild(form);
        zona.scrollIntoView();
      }
      mostrar(titulo('Usuarios'),
        entrega ? el('div', { class: 'aviso' }, [
          el('p', { texto: 'Entregue estos datos a la persona. La contraseña se muestra una sola vez.' }),
          el('p', {}, ['Usuario: ', el('code', { texto: entrega.nickname })]),
          el('p', {}, ['Contraseña temporal: ', el('code', { texto: entrega.temporal })])]) : null,
        el('div', { class: 'acciones' }, [boton('Nuevo usuario', function () { editar({}); })]), zona,
        tabla(['Nombre', 'Usuario', 'Rol', 'Área', 'Estado', 'Último acceso', ''], d.usuarios.map(function (u) {
          return [u.nombre, u.nickname, u.rol, u.area, u.estado, u.ultimoAcceso, el('div', {}, [
            boton('Editar', function () { editar(u); }),
            u.id === opciones.yo.id ? null : boton('Restablecer contraseña', function () {
              if (!confirm('¿Restablecer la contraseña de ' + u.nombre + '? Se cerrarán sus sesiones.')) return;
              pedir('apiRestablecerPassword', [u.id], function (res) { usuarios(res); }, this);
            })])];
        })));
    });
  }

  /* ---------- Reportes ---------- */

  function reportes() {
    mostrar(titulo('Reportes'), el('p', { texto: 'Cargando…' }));
    pedir('apiListarRegistros', [], function (todos) {
      var f = {
        origen: select(opciones.origenes, '', 'Todos'),
        estado: select(['EN PLAZO', 'POR VENCER', 'PLAZO VENCIDO', 'CERRADO', 'SIN FECHA LÍMITE'], '', 'Todos'),
        area: select(opciones.areas, '', 'Todas'),
        desde: el('input', { type: 'date' }), hasta: el('input', { type: 'date' })
      };
      var resultado = el('div'), salida = el('div', { class: 'descargas' }), actual = [];
      function valores() {
        var v = {};
        Object.keys(f).forEach(function (k) { v[k] = f[k].value; });
        return v;
      }
      function pintar() {
        var v = valores();
        actual = todos.filter(function (r) {
          return r.Estado_Registro !== 'ANULADO' && (!v.origen || r.Origen === v.origen) &&
            (!v.estado || r.Estado_Alerta === v.estado) && (!v.area || r.Area_Destino === v.area) &&
            (!v.desde || r.Fecha_Ingreso >= v.desde) && (!v.hasta || r.Fecha_Ingreso <= v.hasta);
        });
        salida.textContent = '';
        resultado.textContent = '';
        resultado.appendChild(el('p', { class: 'nota', texto: actual.length + ' expediente(s)' }));
        resultado.appendChild(tabla(COLUMNAS, filasExpedientes(actual, reportes)));
      }
      Object.keys(f).forEach(function (k) { f[k].onchange = pintar; });
      mostrar(titulo('Reportes'),
        el('div', { class: 'filtros' }, [campo('Origen', f.origen), campo('Estado', f.estado), campo('Área', f.area),
          campo('Ingreso desde', f.desde), campo('Ingreso hasta', f.hasta)]),
        el('div', { class: 'acciones' }, [
          boton('Generar PDF', function () {
            pedir('apiReportePdf', [valores()], function (p) { descargar(p.nombre, deBase64(p.base64, p.tipo), salida); }, this);
          }),
          boton('Descargar CSV (Excel)', function () {
            csv(actual, ['ID_Registro', 'Origen', 'Nro_Hoja_Ruta', 'Cite', 'Fecha_Ingreso', 'Pais_Remitente', 'Remitente',
              'Asunto', 'Area_Destino', 'Derivado_A', 'Fecha_Limite', 'Fecha_Respuesta', 'Estado_Alerta'], salida);
          })]), salida, resultado);
      pintar();
    });
  }

  /* ---------- Configuración institucional ---------- */

  function configuracion(informe) {
    turno++;
    mostrar(titulo('Configuración institucional'), el('p', { texto: 'Cargando…' }));
    pedir('apiIntegraciones', [], function (c) {
      function ejecutar(nombre, valor, control, despues) {
        pedir('apiIntegracion', [nombre, valor === undefined ? '' : valor], function (r) {
          if (despues) despues(r); else configuracion(r.mensaje);
        }, control);
      }
      function accion(nombre, rotulo, valor, pregunta) {
        return boton(rotulo, function () {
          if (pregunta && !confirm(pregunta)) return;
          ejecutar(nombre, typeof valor === 'function' ? valor() : valor, this);
        });
      }
      function autorizar(modo, rotulo) {
        var zona = el('div');
        var b = boton(rotulo, function () {
          ejecutar('autorizar', modo, b, function (r) {
            zona.textContent = '';
            zona.appendChild(el('a', { href: r.url, target: '_blank', rel: 'noopener', class: 'enlace', texto: 'Continuar en la pantalla oficial de Google →' }));
            var texto = el('textarea', { rows: 3, readonly: 'readonly', 'aria-label': 'Enlace de autorización' });
            texto.value = r.url;
            zona.appendChild(el('p', { class: 'nota', texto: 'Si la cuenta responsable está en otro equipo, envíele este enlace (vale 30 minutos). Nadie debe escribir su contraseña de Google en VAJIGC.' }));
            zona.appendChild(texto);
          });
        });
        return el('div', {}, [b, zona]);
      }
      function datos(filas) {
        return el('dl', {}, filas.reduce(function (a, x) { return a.concat([el('dt', { texto: x[0] }), el('dd', { texto: x[1] })]); }, []));
      }
      function momento(t) {
        var d = new Date(t);
        return isNaN(d) ? String(t) : d.toLocaleString('es-BO', { timeZone: 'America/La_Paz' });
      }
      function estadoCuenta(a) {
        if (!a) return 'Sin conectar';
        return a.cuenta + ' (desde ' + fecha(a.desde) + ')' + (a.error ? ' — ' + a.error : '');
      }
      function bloque(nombre, hijos) { return el('fieldset', {}, [el('legend', { texto: nombre })].concat(hijos)); }

      /* Almacenamiento */
      var drive = [
        el('p', { class: 'nota', texto: 'La persona propietaria autoriza a VAJIGC a crear y administrar sus propios archivos en su Google Drive (permiso "drive.file"): no puede ver el resto. Los PDF y la hoja de copia usan su espacio de almacenamiento.' }),
        datos([['Cuenta conectada', estadoCuenta(c.drive)], ['Estructura de carpetas', c.estructura ? 'Creada' : 'Pendiente'],
          ['Última sincronización', momento(c.sincronizacion)], ['Resultado', c.resultado]]),
        autorizar('drive', c.drive ? 'Volver a autorizar Google Drive' : 'Autorizar Google Drive')
      ];
      if (c.drive) {
        drive.push(el('div', { class: 'acciones' }, [
          accion('crearEstructura', c.estructura ? 'Revisar estructura' : 'Crear carpetas nuevas', ''),
          el('a', { href: 'picker.html', target: '_blank', class: 'enlace', texto: 'Elegir una carpeta existente' })]));
        var carpeta = el('input', { maxlength: 100, id: 'idCarpeta' });
        drive.push(campo('ID de la carpeta elegida en el selector', carpeta),
          el('div', { class: 'acciones' }, [accion('crearEstructura', 'Usar esta carpeta', function () { return carpeta.value.trim(); },
            '¿Usar esta carpeta como carpeta institucional?'),
            accion('verificarDrive', 'Verificar propiedad y escritura'), accion('sincronizarHoja', 'Sincronizar copia ahora'),
            accion('recuperarPdf', 'Recuperar PDF sin referencia'),
            accion('desconectar', 'Desconectar Google Drive', 'drive', '¿Desconectar Drive? No se podrán guardar ni ver PDF ni actualizar la copia. No se borra ningún archivo.')]));
      }

      /* Calendario */
      var propio = !c.calendar || c.calendar.modo === 'calendar';
      var calendario = [
        el('p', { class: 'nota', texto: 'VAJIGC registra y actualiza fechas de vencimiento. Los títulos solo llevan el número de registro. Los recordatorios llegan a la cuenta que autoriza.' }),
        datos([['Cuenta conectada', estadoCuenta(c.calendar)],
          ['Modo', !c.calendar ? '—' : (propio ? 'Calendario propio de VAJIGC (permiso mínimo)' : 'Calendario existente')],
          ['Calendario', c.calendario ? c.calendarioNombre + ' · ' + c.zona : 'Sin seleccionar']]),
        autorizar('calendar', 'Autorizar Google Calendar (calendario nuevo)'),
        autorizar('calendarExistente', 'Autorizar para usar un calendario existente')
      ];
      if (c.calendar) {
        var idCal = el('input', { maxlength: 500 });
        idCal.value = c.calendario;
        if (propio) calendario.push(el('div', { class: 'acciones' }, [accion('crearCalendario', 'Crear o usar "VAJIGC Vencimientos"')]));
        else {
          var lista = el('div');
          calendario.push(el('div', { class: 'acciones' }, [boton('Ver mis calendarios', function () {
            ejecutar('listarCalendarios', '', this, function (r) {
              var s = select(r.calendarios.map(function (x) { return [x.id, x.nombre]; }), '', 'Seleccione…');
              s.onchange = function () { idCal.value = s.value; };
              lista.textContent = '';
              lista.appendChild(campo('Calendarios con permiso de escritura', s));
            });
          })]), lista);
        }
        calendario.push(campo('ID o enlace del calendario', idCal, 'En Google Calendar: Configuración del calendario > Integrar el calendario > ID del calendario.'),
          el('div', { class: 'acciones' }, [accion('elegirCalendario', 'Verificar calendario', function () { return idCal.value; }),
            accion('sincronizarCalendario', 'Sincronizar ahora'),
            accion('desconectar', 'Desconectar Google Calendar', 'calendar', '¿Desconectar Calendar? Las alertas dejarán de actualizarse. Los eventos existentes se conservan.')]));
        var e = c.estadoCalendario;
        calendario.push(datos([['Última sincronización', e ? momento(e.fecha) : 'ninguna'],
          ['Expedientes actualizados', e ? String(e.actualizados) : '0'],
          ['Errores pendientes', e && e.errores.length ? e.errores.join(', ') : 'ninguno'],
          ['Próxima operación', c.automatica ? 'En menos de una hora' : 'Tarea automática detenida']]));
      }

      /* Colores y recordatorios */
      var p = c.preferencias;
      var hora = el('input', { type: 'time', required: 'required' }), dias = el('input', { type: 'number', min: 1, max: 15 });
      var minutos = el('input', { type: 'number', min: 0, max: 40320 });
      var correo = el('input', { type: 'checkbox' }), seguir = el('input', { type: 'checkbox' });
      hora.value = p.hora; dias.value = p.diasAviso; minutos.value = p.minutosAntes;
      correo.checked = p.correo; seguir.checked = p.seguimientoVencidos;
      var colores = {};
      var filasColor = Object.keys(p.colores).map(function (nombre) {
        var s = select(Object.keys(c.colores).map(function (k) { return [k, c.colores[k]]; }), p.colores[nombre]);
        var muestra = el('i', { class: 'muestra color-' + p.colores[nombre] });
        s.onchange = function () { muestra.className = 'muestra color-' + s.value; };
        colores[nombre] = s;
        return el('label', {}, [el('span', {}, [muestra, nombre]), s]);
      });
      var preferencias = [
        el('div', { class: 'rejilla' }, [campo('Hora de los eventos', hora), campo('Aviso anticipado (días hábiles)', dias),
          campo('Recordatorio (minutos antes de la hora)', minutos)].concat(filasColor)),
        el('label', { class: 'casilla' }, [correo, 'Enviar también recordatorio por correo']),
        el('label', { class: 'casilla' }, [seguir, 'Avisar cada día hábil mientras un registro siga vencido']),
        el('div', { class: 'acciones' }, [boton('Guardar preferencias', function () {
          var v = { hora: hora.value, diasAviso: Number(dias.value), minutosAntes: Number(minutos.value),
            correo: correo.checked, seguimientoVencidos: seguir.checked, colores: {} };
          Object.keys(colores).forEach(function (k) { v.colores[k] = colores[k].value; });
          ejecutar('guardarPreferencias', v, this);
        })])
      ];

      mostrar(titulo('Configuración institucional'),
        el('div', { class: 'acciones' }, [boton('Actualizar estado', function () { configuracion(); }, 'secundario oscuro')]),
        informe ? el('pre', { class: 'aviso', texto: informe }) : null,
        c.listo ? null : el('p', { class: 'aviso', texto: 'Falta completar CLIENT_ID, CLIENT_SECRET y URL_APP en las propiedades del script (ver la guía de instalación).' }),
        bloque('Almacenamiento (Google Drive)', drive), bloque('Calendario (Google Calendar)', calendario),
        bloque('Colores y recordatorios', preferencias),
        bloque('Sincronización automática', [datos([['Tarea cada hora', c.automatica ? 'Activada' : 'Detenida']]),
          el('div', { class: 'acciones' }, [accion('programar', 'Activar'), accion('detener', 'Detener')])]));
    });
  }

  /* ---------- Registro de módulos ---------- */

  function recargarOpciones(listo) {
    var mio = turno;
    V.llamar('apiOpciones', [V.token()], null, function (o) {
      opciones = o;
      if (mio === turno) listo();
    });
  }

  var modulos = {
    'Dashboard': dashboard,
    'Registrar expediente': function () { formulario(null); },
    'Bandeja de entrada': function () {
      var asigna = opciones.permisos.asignar;
      listado({ titulo: 'Bandeja de entrada', orden: urgencia,
        nota: 'Pendientes donde usted es responsable' + (asigna ? ' y pendientes sin responsable.' : '.'),
        base: function (r) { return pendiente(r) && (r.ID_Responsable === opciones.yo.id || (asigna && !r.ID_Responsable)); } });
    },
    'Todos los registros': function () {
      listado({ titulo: 'Todos los registros', base: function () { return true; } });
    },
    'Seguimiento': function () {
      listado({ titulo: 'Seguimiento', nota: 'Expedientes pendientes, del plazo más urgente al más lejano.',
        base: pendiente, orden: urgencia });
    },
    'Historial': function () {
      bitacora('Historial', 'apiHistorial', ['Fecha y hora', 'ID', 'Hoja de ruta', 'Usuario', 'Acción', 'Campo', 'Antes', 'Después', 'Nota'],
        function (h) { return [h.fecha, h.idRegistro, h.hojaRuta, h.usuario, h.accion, h.campo, h.antes, h.despues, h.nota]; });
    },
    'Auditoría': function () {
      bitacora('Auditoría', 'apiAuditoria', ['Fecha y hora', 'Usuario', 'Acción', 'Entidad', 'ID', 'Resultado', 'Detalle'],
        function (a) { return [a.fecha, a.usuario, a.accion, a.entidad, a.id, a.resultado, a.detalle]; });
    },
    'Catálogos': function () { catalogos(); },
    'Usuarios': function () { usuarios(); },
    'Reportes': reportes,
    'Configuración': function () { configuracion(); }
  };

  Object.keys(modulos).forEach(function (nombre) {
    V.alAbrir[nombre] = { vista: 'vistaModulo', cargar: function () {
      turno++;
      mostrar(el('p', { texto: 'Cargando…' }));
      recargarOpciones(modulos[nombre]);
    } };
  });

  V.alSalir.push(function () { turno++; opciones = null; limpiar(); });
}());
