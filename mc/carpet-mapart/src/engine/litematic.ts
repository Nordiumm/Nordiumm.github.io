import { CARPET_PALETTE } from "./palette";

type Tag = { type: number; name: string; payload: Uint8Array };

class NbtWriter {
  private encoder = new TextEncoder();

  private u8(value: number): Uint8Array {
    return Uint8Array.of(value & 255);
  }
  private i32(value: number): Uint8Array {
    const b = new Uint8Array(4);
    new DataView(b.buffer).setInt32(0, value, false);
    return b;
  }
  private i64(value: bigint): Uint8Array {
    const b = new Uint8Array(8);
    new DataView(b.buffer).setBigInt64(0, BigInt.asIntN(64, value), false);
    return b;
  }
  private string(value: string): Uint8Array {
    const bytes = this.encoder.encode(value);
    const length = new Uint8Array(2);
    new DataView(length.buffer).setUint16(0, bytes.length, false);
    return this.join([length, bytes]);
  }
  join(parts: Uint8Array[]): Uint8Array {
    const output = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
    let offset = 0;
    for (const part of parts) {
      output.set(part, offset);
      offset += part.length;
    }
    return output;
  }
  tag(type: number, name: string, payload: Uint8Array): Uint8Array {
    return this.join([this.u8(type), this.string(name), payload]);
  }
  compound(name: string, tags: Uint8Array[]): Uint8Array {
    return this.tag(10, name, this.join([...tags, this.u8(0)]));
  }
  int(name: string, value: number): Uint8Array {
    return this.tag(3, name, this.i32(value));
  }
  long(name: string, value: bigint): Uint8Array {
    return this.tag(4, name, this.i64(value));
  }
  stringTag(name: string, value: string): Uint8Array {
    return this.tag(8, name, this.string(value));
  }
  intArray(name: string, values: number[]): Uint8Array {
    return this.tag(11, name, this.join([this.i32(values.length), ...values.map(v => this.i32(v))]));
  }
  longArray(name: string, values: bigint[]): Uint8Array {
    return this.tag(12, name, this.join([this.i32(values.length), ...values.map(v => this.i64(v))]));
  }
  list(name: string, elementType: number, values: Uint8Array[]): Uint8Array {
    return this.tag(9, name, this.join([this.u8(elementType), this.i32(values.length), ...values]));
  }
  unnamedCompound(tags: Uint8Array[]): Uint8Array {
    return this.join([...tags, this.u8(0)]);
  }

  rootCompound(tags: Uint8Array[]): Uint8Array {
    return this.join([this.u8(10), this.string(""), this.unnamedCompound(tags)]);
  }
}

function packBlockStates(indices: Uint8Array, paletteSize: number): bigint[] {
  const bits = Math.max(2, Math.ceil(Math.log2(paletteSize)));
  const valuesPerLong = Math.floor(64 / bits);
  const mask = (1n << BigInt(bits)) - 1n;
  const longs = new Array<bigint>(Math.ceil(indices.length / valuesPerLong)).fill(0n);
  for (let i = 0; i < indices.length; i++) {
    const longIndex = Math.floor(i / valuesPerLong);
    const bitOffset = (i % valuesPerLong) * bits;
    longs[longIndex] |= (BigInt(indices[i]) & mask) << BigInt(bitOffset);
  }
  return longs;
}

export async function exportLitematic(
  pixels: Uint8Array,
  width: number,
  height: number,
  name: string
): Promise<Blob> {
  const nbt = new NbtWriter();
  const used = [...new Set(pixels)].sort((a, b) => a - b);

  // Litematica reserves palette index 0 for air, even when the schematic
  // contains no air blocks. Carpet entries must therefore start at index 1.
  const paletteIndex = new Map(used.map((color, index) => [color, index + 1]));
  const remapped = Uint8Array.from(pixels, color => paletteIndex.get(color)!);
  const palette = [
    nbt.unnamedCompound([nbt.stringTag("Name", "minecraft:air")]),
    ...used.map(colorIndex => {
      const color = CARPET_PALETTE[colorIndex];
      return nbt.unnamedCompound([
        nbt.stringTag("Name", `minecraft:${color.id}_carpet`)
      ]);
    })
  ];

  const now = BigInt(Date.now());
  const size = (x: number, y: number, z: number) => nbt.compound("EnclosingSize", [
    nbt.int("x", x), nbt.int("y", y), nbt.int("z", z)
  ]);
  const region = nbt.compound("MapArt", [
    nbt.compound("Position", [nbt.int("x", 0), nbt.int("y", 0), nbt.int("z", 0)]),
    nbt.compound("Size", [nbt.int("x", width), nbt.int("y", 1), nbt.int("z", height)]),
    nbt.list("BlockStatePalette", 10, palette),
    nbt.longArray("BlockStates", packBlockStates(remapped, used.length)),
    nbt.list("TileEntities", 10, []),
    nbt.list("Entities", 10, [])
  ]);
  // A named root TAG_Compound is required by the NBT format.
  // Previously only the compound payload was written, which produced a gzip
  // file with a .litematic extension that Litematica could not parse.
  const root = nbt.rootCompound([
    nbt.int("MinecraftDataVersion", 4189),
    nbt.int("Version", 6),
    nbt.int("SubVersion", 1),
    nbt.compound("Metadata", [
      nbt.stringTag("Name", name || "Carpet Map Art"),
      nbt.stringTag("Author", "Nordiumm Carpet Mapart"),
      nbt.stringTag("Description", "Generated with Nordiumm Carpet Mapart"),
      nbt.int("RegionCount", 1),
      nbt.long("TimeCreated", now),
      nbt.long("TimeModified", now),
      nbt.long("TotalBlocks", BigInt(pixels.length)),
      nbt.long("TotalVolume", BigInt(pixels.length)),
      size(width, 1, height)
    ]),
    nbt.compound("Regions", [region])
  ]);
  const compressed = new Blob([root]).stream().pipeThrough(new CompressionStream("gzip"));
  return new Blob([await new Response(compressed).arrayBuffer()], { type: "application/gzip" });
}