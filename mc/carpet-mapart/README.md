# Carpet Mapart

A browser-based Minecraft carpet map art converter. Images are processed locally; no backend or account is required.

## Development

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
npm run preview
```

The Vite build writes to the repository-level `dist/mc/carpet-mapart` directory so GitHub Pages can serve this app at:

`https://nordiumm.github.io/mc/carpet-mapart/`

## Current scope

- 2D carpet layout only.
- 16 standard carpet colors.
- Image conversion and browser preview.
- Litematica `.litematic` export.
- All image processing happens in the browser.

## Palette note

The first palette uses representative carpet texture RGB values and nearest-color matching. Minecraft map rendering applies its own map-color and shade rules, so the preview is a useful starting point rather than a guarantee of exact in-game map colors. Version-specific map-color calibration and dithering are planned improvements.