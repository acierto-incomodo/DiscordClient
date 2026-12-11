const { webFrame, ipcRenderer } = require('electron');

// Solo en Discord
if (location.hostname.endsWith('discord.com')) {
  const { code, css } = ipcRenderer.sendSync('vencord:get');

  // Vencord.user.js está hecho para Tampermonkey y usa dos cosas suyas:
  // "unsafeWindow" y "GM_xmlhttpRequest". Aquí las simulamos.
  const compat = `
    window.unsafeWindow = window;
    function GM_xmlhttpRequest(o) {
      fetch(o.url, { method: o.method || 'GET', headers: o.headers, body: o.data })
        .then(async (r) => {
          const blob = await r.blob();
          const headers = [...r.headers].map(([k, v]) => k + ': ' + v).join('\\r\\n');
          o.onload && o.onload({
            status: r.status,
            statusText: r.statusText,
            response: blob,
            responseHeaders: headers,
            finalUrl: r.url,
          });
        })
        .catch(() => o.onerror && o.onerror());
    }
  `;

  // Se ejecuta en la página, antes de que cargue Discord
  if (code) webFrame.executeJavaScript(compat + '\n' + code);
  if (css) webFrame.insertCSS(css);
}
