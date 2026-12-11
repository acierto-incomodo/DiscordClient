# Mi Discord (Electron + Vencord)

## Probar
1. `npm install`
2. `npm start`

Vencord ya viene incluido en la carpeta `vencord/`.
Para actualizarlo: `npm run actualizar-vencord`.

## Crear los instaladores
- `npm run dist` -> crea los archivos en la carpeta `dist/`
  - En Windows: instalador .exe y .zip
  - En Linux: .AppImage, .deb y .zip
- Construye cada sistema en su propio sistema (Windows en Windows, Linux en Linux).

## Publicar una versión (para que la app se actualice sola)
1. Cambia `"homepage"`, `"author"` y `build.publish` (owner/repo) en `package.json`.
2. Sube el número de `"version"` en `package.json`.
3. Crea un token de GitHub con permiso de "repo" y ponlo en la variable `GH_TOKEN`.
4. `npm run publicar` (en Windows y en Linux, cada uno sube sus archivos).
5. Entra en GitHub -> Releases y publica el borrador (draft) que se ha creado.

## Cómo se actualiza cada versión
- .exe (instalador), .AppImage, .deb: se actualizan solos al abrir la app (sale el splash).
- .zip (Windows y Linux): no se pueden actualizar solos; la app avisa y abre la página de descarga.

## Icono
Pon `build/icon.png` (512x512) y `build/icon.ico` para cambiar el icono de Electron.
