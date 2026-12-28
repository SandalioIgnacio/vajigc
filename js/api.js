(function () {
  'use strict';
  function identificador() {
    var b = new Uint8Array(16);
    window.crypto.getRandomValues(b);
    return Array.prototype.map.call(b, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
  }

  /**
   * Llamada al servidor. Se envía como text/plain para que el navegador no haga la
   * consulta previa (preflight), que Apps Script no atiende. El token va en el cuerpo.
   */
  window.VAJIGC_API = function (funcion, argumentos) {
    var url = window.VAJIGC_CONFIG.API_URL;
    if (!url) return Promise.reject(new Error('Falta configurar la dirección del servidor en js/config.js.'));
    var sinRed = 'No se pudo comunicar con el servidor. Revise la conexión; si acaba de guardar, compruebe la lista antes de repetir.';
    return fetch(url, {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ accion: funcion, args: argumentos, id: identificador() })
    }).then(function (r) {
      if (!r.ok) throw new Error(sinRed + ' (HTTP ' + r.status + ')');
      return r.json().catch(function () {
        throw new Error('El servidor no respondió como se esperaba. Revise API_URL y el acceso «Cualquier usuario».');
      });
    }, function () { throw new Error(sinRed); }).then(function (r) {
      if (!r.ok) throw new Error(r.error);
      return r.datos;
    });
  };
}());
