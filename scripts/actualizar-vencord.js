// Descarga la última versión de Vencord: npm run actualizar-vencord
const fs = require('fs');
const path = require('path');

const BASE = 'https://github.com/Vendicated/Vencord/releases/download/devbuild/';
const DIR = path.join(__dirname, '..', 'vencord');

(async () => {
  fs.mkdirSync(DIR, { recursive: true });
  for (const f of ['Vencord.user.js', 'Vencord.user.css']) {
    const res = await fetch(BASE + f);
    if (!res.ok) throw new Error(`No se pudo descargar ${f} (${res.status})`);
    fs.writeFileSync(path.join(DIR, f), await res.text());
    console.log('OK', f);
  }
})().catch((e) => { console.error(e.message); process.exit(1); });
