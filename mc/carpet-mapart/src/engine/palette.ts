export type CarpetColor = {
  id: string;
  name: string;
  hex: string;
};

// Approximate carpet texture colors. Final in-game map shades can differ by version and lighting.
export const CARPET_PALETTE: CarpetColor[] = [
  { id: "white", name: "White", hex: "#E9ECEC" },
  { id: "light_gray", name: "Light Gray", hex: "#8E9393" },
  { id: "gray", name: "Gray", hex: "#41494A" },
  { id: "black", name: "Black", hex: "#1D1D21" },
  { id: "brown", name: "Brown", hex: "#835432" },
  { id: "red", name: "Red", hex: "#B02E26" },
  { id: "orange", name: "Orange", hex: "#F07613" },
  { id: "yellow", name: "Yellow", hex: "#FED83D" },
  { id: "lime", name: "Lime", hex: "#80C71F" },
  { id: "green", name: "Green", hex: "#5E7C16" },
  { id: "cyan", name: "Cyan", hex: "#169C9C" },
  { id: "light_blue", name: "Light Blue", hex: "#3AB3DA" },
  { id: "blue", name: "Blue", hex: "#3C44AA" },
  { id: "purple", name: "Purple", hex: "#8932B8" },
  { id: "magenta", name: "Magenta", hex: "#C74EBD" },
  { id: "pink", name: "Pink", hex: "#F38BAA" }
];

export function hexToRgb(hex: string): [number, number, number] {
  return [
    Number.parseInt(hex.slice(1, 3), 16),
    Number.parseInt(hex.slice(3, 5), 16),
    Number.parseInt(hex.slice(5, 7), 16)
  ];
}

export function nearestCarpet(r: number, g: number, b: number): number {
  let bestIndex = 0;
  let bestDistance = Number.POSITIVE_INFINITY;

  // Neutral pixels (including anti-aliased edges in QR codes and logos) must
  // only match neutral carpets. Otherwise brown can win against mid greys.
  const chroma = Math.max(r, g, b) - Math.min(r, g, b);
  const candidateColors = chroma <= 24
    ? CARPET_PALETTE.slice(0, 4)
    : CARPET_PALETTE;

  candidateColors.forEach((color, index) => {
    const [cr, cg, cb] = hexToRgb(color.hex);
    // Weighted RGB distance gives green a little more influence.
    const distance = 0.30 * (r - cr) ** 2 + 0.59 * (g - cg) ** 2 + 0.11 * (b - cb) ** 2;
    if (distance < bestDistance) {
      bestDistance = distance;
      bestIndex = index;
    }
  });
  return bestIndex;
}

export type ConversionMode = "monochrome" | "full-color";

export function convertPixels(imageData: ImageData, width: number, height: number, mode: ConversionMode = "full-color"): Uint8Array {
  const result = new Uint8Array(width * height);
  for (let i = 0; i < result.length; i++) {
    const offset = i * 4;
    const r = imageData.data[offset];
    const g = imageData.data[offset + 1];
    const b = imageData.data[offset + 2];

    if (mode === "monochrome") {
      // Hard threshold: anti-aliased greys become either white or black.
      // Monochrome mode can only output palette index 0 (white) or 3 (black).
      const brightness = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      result[i] = brightness >= 128 ? 0 : 3;
    } else {
      result[i] = nearestCarpet(r, g, b);
    }
  }
  return result;
}