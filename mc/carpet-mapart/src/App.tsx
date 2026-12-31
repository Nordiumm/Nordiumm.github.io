import { ChangeEvent, KeyboardEvent, useMemo, useRef, useState } from "react";
import { CARPET_PALETTE, convertPixels } from "./engine/palette";
import { exportLitematic } from "./engine/litematic";
import { createZip } from "./engine/zip";

type Project = { pixels: Uint8Array; sourceImageData: ImageData; width: number; height: number; sourceName: string };

export default function App() {
  const [project, setProject] = useState<Project | null>(null);
  const [mapsWide, setMapsWide] = useState(1);
  const [mapsTall, setMapsTall] = useState(1);
  const [mapsWideInput, setMapsWideInput] = useState("1");
  const [mapsTallInput, setMapsTallInput] = useState("1");
  const width = mapsWide * 128;
  const height = mapsTall * 128;
  const [mode, setMode] = useState<"monochrome" | "full-color">("monochrome");
  const [projectName, setProjectName] = useState("Carpet Map Art");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [materialsCopied, setMaterialsCopied] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Each standard Minecraft map covers 128 × 128 blocks.
  const totalMaps = mapsWide * mapsTall;

  const counts = useMemo(() => {
    if (!project) return [];
    return CARPET_PALETTE.map((color, index) => ({
      ...color,
      count: project.pixels.filter(pixel => pixel === index).length
    })).filter(color => color.count > 0);
  }, [project]);

  const materialTotals = useMemo(() => {
    const totalCarpets = counts.reduce((total, color) => total + color.count, 0);
    // Each colour is a separate item, so partial stacks of different colours cannot combine.
    const inventoryStacks = counts.reduce((total, color) => total + Math.ceil(color.count / 64), 0);
    return {
      totalCarpets,
      inventoryStacks,
      shulkerBoxes: Math.ceil(inventoryStacks / 27)
    };
  }, [counts]);

  async function copyMaterialList() {
    if (!project || counts.length === 0) return;
    const lines = [
      "Carpet material list",
      `Total: ${materialTotals.totalCarpets.toLocaleString("en-US")} carpets`,
      `Inventory: ${materialTotals.inventoryStacks} stacks`,
      `Shulker boxes: ${materialTotals.shulkerBoxes}`,
      "",
      ...counts.map(color => {
        const stacks = Math.floor(color.count / 64);
        const remainder = color.count % 64;
        return `${color.name} carpet: ${color.count.toLocaleString("en-US")} (${stacks} stacks + ${remainder})`;
      })
    ];
    try {
      await navigator.clipboard.writeText(lines.join("\\n"));
      setMaterialsCopied(true);
      window.setTimeout(() => setMaterialsCopied(false), 1800);
    } catch {
      setError("Could not copy the material list. Check clipboard permissions.");
    }
  }

  async function loadImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setError("");
    try {
      const url = URL.createObjectURL(file);
      const image = new Image();
      image.src = url;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) throw new Error("Could not create image canvas.");
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, width, height);
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = "high";
      const scale = Math.min(width / image.naturalWidth, height / image.naturalHeight);
      const fittedWidth = image.naturalWidth * scale;
      const fittedHeight = image.naturalHeight * scale;
      context.drawImage(
        image,
        (width - fittedWidth) / 2,
        (height - fittedHeight) / 2,
        fittedWidth,
        fittedHeight
      );
      const imageData = context.getImageData(0, 0, width, height);
      setProject({ pixels: convertPixels(imageData, width, height, mode), sourceImageData: imageData, width, height, sourceName: file.name });
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not read that image.");
    }
    event.target.value = "";
  }

  function resizeProject(nextWidth: number, nextHeight: number) {
    if (!project) return;

    const source = document.createElement("canvas");
    source.width = project.width;
    source.height = project.height;
    const sourceContext = source.getContext("2d");
    if (!sourceContext) return;
    sourceContext.putImageData(project.sourceImageData, 0, 0);

    const target = document.createElement("canvas");
    target.width = nextWidth;
    target.height = nextHeight;
    const context = target.getContext("2d", { willReadFrequently: true });
    if (!context) return;
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, nextWidth, nextHeight);
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    const scale = Math.min(nextWidth / project.width, nextHeight / project.height);
    const fittedWidth = project.width * scale;
    const fittedHeight = project.height * scale;
    context.drawImage(
      source,
      (nextWidth - fittedWidth) / 2,
      (nextHeight - fittedHeight) / 2,
      fittedWidth,
      fittedHeight
    );

    const sourceImageData = context.getImageData(0, 0, nextWidth, nextHeight);
    setProject({
      pixels: convertPixels(sourceImageData, nextWidth, nextHeight, mode),
      sourceImageData,
      width: nextWidth,
      height: nextHeight,
      sourceName: project.sourceName
    });
  }

  function changeMapSize(nextMapsWide: number, nextMapsTall: number) {
    const safeWide = Number.isSafeInteger(nextMapsWide) ? Math.min(9999, Math.max(1, nextMapsWide)) : 1;
    const safeTall = Number.isSafeInteger(nextMapsTall) ? Math.min(9999, Math.max(1, nextMapsTall)) : 1;
    setMapsWide(safeWide);
    setMapsTall(safeTall);
    setMapsWideInput(String(safeWide));
    setMapsTallInput(String(safeTall));
    if (project) resizeProject(safeWide * 128, safeTall * 128);
  }

  function applyMapSizeOnEnter(event: KeyboardEvent<HTMLInputElement>, axis: "wide" | "tall") {
    if (event.key !== "Enter") return;
    event.preventDefault();
    const parsed = Number(axis === "wide" ? mapsWideInput : mapsTallInput);
    const value = Number.isSafeInteger(parsed) ? Math.min(9999, Math.max(1, parsed)) : 1;
    if (axis === "wide") changeMapSize(value, mapsTall);
    else changeMapSize(mapsWide, value);
    event.currentTarget.blur();
  }

  function stepMapSize(axis: "wide" | "tall", amount: number) {
    if (axis === "wide") changeMapSize(mapsWide + amount, mapsTall);
    else changeMapSize(mapsWide, mapsTall + amount);
  }

  function changeMode(nextMode: "monochrome" | "full-color") {
    setMode(nextMode);
    if (!project) return;
    setProject({
      ...project,
      pixels: convertPixels(project.sourceImageData, project.width, project.height, nextMode)
    });
  }

  function downloadBlob(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function downloadIndividualMaps() {
    if (!project) return;
    setBusy(true);
    setError("");
    try {
      const files: { name: string; data: Blob }[] = [];
      const safeName = projectName.trim().replace(/[^a-z0-9-_]+/gi, "-").replace(/^-+|-+$/g, "") || "carpet-map-art";
      const columns = Math.ceil(project.width / 128);
      const rows = Math.ceil(project.height / 128);

      for (let mapY = 0; mapY < rows; mapY++) {
        for (let mapX = 0; mapX < columns; mapX++) {
          const tile = new Uint8Array(128 * 128);
          for (let y = 0; y < 128; y++) {
            for (let x = 0; x < 128; x++) {
              const sourceX = mapX * 128 + x;
              const sourceY = mapY * 128 + y;
              tile[y * 128 + x] = sourceX < project.width && sourceY < project.height
                ? project.pixels[sourceY * project.width + sourceX]
                : 0;
            }
          }
          const mapName = `Map-${mapX + 1}-${mapY + 1}`;
          files.push({
            name: `${safeName}/${mapName}.litematic`,
            data: await exportLitematic(tile, 128, 128, `${projectName} - ${mapName}`)
          });
        }
      }

      const archive = await createZip(files);
      downloadBlob(archive, `${safeName}-individual-maps.zip`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Individual map export failed.");
    } finally {
      setBusy(false);
    }
  }
  async function download() {
    if (!project) return;
    setBusy(true);
    setError("");
    try {
      const blob = await exportLitematic(project.pixels, project.width, project.height, projectName);
      const safeName = projectName.trim().replace(/[^a-z0-9-_]+/gi, "-").replace(/^-+|-+$/g, "") || "carpet-map-art";
      downloadBlob(blob, `${safeName}.litematic`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Export failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="shell">
      <section className="intro">
        <h1>Carpet Mapart</h1>
        <p>Turn an image into a Minecraft carpet layout. Preview the result, check the materials, and export a Litematica schematic.</p>
      </section>

      <section className="workspace">
        <aside className="panel controls">
          <div className="panel-heading"><h2>Image</h2></div>
          <button className="upload" onClick={() => inputRef.current?.click()}>
            <span className="upload-symbol">↑</span>
            <strong>{project ? "Choose another image" : "Choose an image"}</strong>
            <small>PNG, JPG or WEBP</small>
          </button>
          <input ref={inputRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={loadImage} />

          <div className="panel-heading settings-heading"><h2>Map size</h2></div>
          <div className="dimension-grid map-size-inputs">
            <label><span>Wide</span><span className="number-control"><input aria-label="Maps wide" type="number" min="1" max="9999" value={mapsWideInput} onChange={e => { const value = e.target.value; if (/^\d{0,4}$/.test(value)) setMapsWideInput(value); }} onKeyDown={e => applyMapSizeOnEnter(e, "wide")} /><span className="number-arrows"><button type="button" aria-label="Increase map width" onClick={() => stepMapSize("wide", 1)}><span className="arrow-shape arrow-up" /></button><button type="button" aria-label="Decrease map width" onClick={() => stepMapSize("wide", -1)}><span className="arrow-shape arrow-down" /></button></span></span></label>
            <span className="dimension-separator">×</span>
            <label><span>Tall</span><span className="number-control"><input aria-label="Maps tall" type="number" min="1" max="9999" value={mapsTallInput} onChange={e => { const value = e.target.value; if (/^\d{0,4}$/.test(value)) setMapsTallInput(value); }} onKeyDown={e => applyMapSizeOnEnter(e, "tall")} /><span className="number-arrows"><button type="button" aria-label="Increase map height" onClick={() => stepMapSize("tall", 1)}><span className="arrow-shape arrow-up" /></button><button type="button" aria-label="Decrease map height" onClick={() => stepMapSize("tall", -1)}><span className="arrow-shape arrow-down" /></button></span></span></label>
          </div>
          <p className="hint">{totalMaps} {totalMaps === 1 ? "map" : "maps"} total · {width} × {height} carpet blocks. Each map covers 128 × 128 blocks.</p>

          <div className="panel-heading settings-heading"><h2>Color mode</h2></div>
          <label className="field-label">Conversion
            <select className="text-input" value={mode} onChange={e => changeMode(e.target.value as "monochrome" | "full-color")}>
              <option value="monochrome">Black &amp; white only</option>
              <option value="full-color">All 16 carpet colors</option>
            </select>
          </label>
          <p className="hint">{mode === "monochrome" ? "Every pixel becomes either white or black. Anti-aliased grey edges are thresholded, never converted to other carpet colors." : "Each pixel is matched to the nearest available carpet color."}</p>

          <div className="panel-heading settings-heading"><h2>Export</h2></div>
          <label className="field-label">Schematic name
            <input className="text-input" value={projectName} maxLength={64} onChange={e => setProjectName(e.target.value)} />
          </label>
          <button className="primary" disabled={!project || busy} onClick={download}>
            {busy ? "Creating schematic…" : "Export .litematic"}
            <span>↗</span>
          </button>          <button className="secondary-export" disabled={!project || busy} onClick={downloadIndividualMaps}>
            {busy ? "Preparing export…" : "Export individual maps (.zip)"}
            <span>↗</span>
          </button>
          <p className="hint export-hint">Creates one 128 × 128 schematic per map, grouped in a ZIP folder.</p>
          {error && <p className="error">{error}</p>}
          <p className="privacy">Images are processed locally in your browser. Nothing is uploaded.</p>
        </aside>

        <section className="panel preview-panel">
          <div className="preview-head">
            <div className="panel-heading"><h2>Preview</h2></div>
            {project && <span className="dimensions">{project.width} × {project.height} BLOCKS</span>}
          </div>
          <div className="preview-stage">
            {project ? (
              <div className="pixel-preview" style={{ aspectRatio: `${project.width} / ${project.height}`, gridTemplateColumns: `repeat(${project.width}, 1fr)` }}>
                {Array.from(project.pixels, (pixel, index) => <i key={index} style={{ backgroundColor: CARPET_PALETTE[pixel].hex }} title={CARPET_PALETTE[pixel].name} />)}
              </div>
            ) : (
              <div className="empty-preview"><div className="empty-icon">▦</div><strong>Your map art appears here</strong><span>Choose an image to generate a carpet layout.</span></div>
            )}
          </div>
          <div className="palette-section">
            <div className="palette-title"><h3>Carpet palette</h3><span>{counts.length} / {mode === "monochrome" ? 2 : 16} COLORS USED</span></div>
            <div className="swatches">
              {(project ? counts : CARPET_PALETTE.map(color => ({ ...color, count: 0 }))).map(color => (
                <div className="swatch" key={color.id} title={color.name}>
                  <i style={{ backgroundColor: color.hex }} />
                  <span>{color.name}</span>
                  {project && <small>{color.count}</small>}
                </div>
              ))}
            </div>
          </div>
          {project && (
            <div className="materials-section">
              <div className="materials-heading">
                <div className="palette-title"><h3>Material planner</h3><span>CARPETS NEEDED</span></div>
                <button className="copy-materials" type="button" onClick={copyMaterialList}>
                  {materialsCopied ? "Copied" : "Copy list"}
                </button>
              </div>
              <div className="material-summary">
                <div><span>Total carpets</span><strong>{materialTotals.totalCarpets.toLocaleString("en-US")}</strong></div>
                <div><span>Inventory stacks</span><strong>{materialTotals.inventoryStacks.toLocaleString("en-US")}</strong></div>
                <div><span>Shulker boxes</span><strong>{materialTotals.shulkerBoxes.toLocaleString("en-US")}</strong></div>
              </div>
              <p className="material-note">Shulker estimate assumes 27 slots per box and 64 carpets per stack. Different colours use separate slots.</p>
              <div className="material-list">
                {counts.map(color => {
                  const stacks = Math.floor(color.count / 64);
                  const remainder = color.count % 64;
                  return (
                    <div className="material-row" key={color.id}>
                      <div className="material-name"><i style={{ backgroundColor: color.hex }} /><strong>{color.name} carpet</strong></div>
                      <div className="material-amount">
                        <strong>{color.count.toLocaleString("en-US")}</strong>
                        <span>{stacks} {stacks === 1 ? "stack" : "stacks"} &amp; {remainder}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      </section>

    </main>
  );
}