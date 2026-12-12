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

## Publicar una versión (con GitHub Actions)
1. Cambia `"homepage"`, `"author"` y `build.publish` (owner/repo) en `package.json`.
2. Sube el número de `"version"` en `package.json` y haz push a `main`.
3. **Crear tag**: crea solo el tag (por ejemplo `v1.0.1`) si no existe.
4. **Compilar (prueba)**: se ejecuta después y compila Windows y Linux sin publicar nada.
   Los archivos se pueden descargar desde la ejecución durante 3 días.
5. Cuando la prueba salga bien: Actions -> **Publicar release** -> Run workflow.
   Compila todo y lo sube al release del último tag (lo crea si no existe).
   Si ese release ya tiene archivos, no hace nada.

## Cómo se actualiza cada versión
- .exe (instalador), .AppImage, .deb: se actualizan solos al abrir la app (sale el splash).
- .zip (Windows y Linux): no se pueden actualizar solos; la app avisa y abre la página de descarga.

## Icono
La ventana y el instalador Linux usan `assets/discord.png`; Windows usa `assets/discord.ico`.
Ambos se generan a partir de `assets/discord.webp` y deben actualizarse si cambia.
