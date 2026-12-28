(function () {
  'use strict';
  var C = window.VAJIGC_CONFIG;
  function $(id) { return document.getElementById(id); }
  function cargar(src) {
    return new Promise(function (ok, mal) {
      var s = document.createElement('script');
      s.src = src; s.onload = ok; s.onerror = mal;
      document.head.appendChild(s);
    });
  }
  $('elegir').onclick = function () {
    if (!C.CLIENT_ID || !C.API_KEY || !C.NUMERO_PROYECTO) {
      $('estado').textContent = 'Complete CLIENT_ID, API_KEY y NUMERO_PROYECTO en js/config.js (ver la guía).';
      return;
    }
    Promise.all([cargar('https://apis.google.com/js/api.js'), cargar('https://accounts.google.com/gsi/client')])
      .then(function () { return new Promise(function (ok) { window.gapi.load('picker', ok); }); })
      .then(function () {
        window.google.accounts.oauth2.initTokenClient({
          client_id: C.CLIENT_ID, scope: 'https://www.googleapis.com/auth/drive.file',
          callback: function (t) {
            if (!t.access_token) { $('estado').textContent = 'No se concedió el permiso.'; return; }
            var vista = new window.google.picker.DocsView(window.google.picker.ViewId.FOLDERS)
              .setSelectFolderEnabled(true).setIncludeFolders(true).setMimeTypes('application/vnd.google-apps.folder');
            new window.google.picker.PickerBuilder().setOAuthToken(t.access_token).setDeveloperKey(C.API_KEY)
              .setAppId(C.NUMERO_PROYECTO).addView(vista).setCallback(function (d) {
                if (d.action !== 'picked') return;
                $('resultado').value = d.docs[0].id;
                $('resultado').select();
                $('estado').textContent = 'Copie el ID y péguelo en VAJIGC > Configuración > "Usar esta carpeta".';
              }).build().setVisible(true);
          }
        }).requestAccessToken();
      }).catch(function () { $('estado').textContent = 'No se pudo cargar el selector de Google.'; });
  };
}());
