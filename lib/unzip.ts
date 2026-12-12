import { inflateRawSync } from "node:zlib";

const LOCAL_FILE = 0x04034b50;

/**
 * Pull CSV (and text) entries out of a FRED multi-series ZIP.
 * FRED uses classic deflate with sizes stored in the local header.
 */
export function unzipTextFiles(bytes: Uint8Array): { name: string; text: string }[] {
  const buffer = Buffer.from(bytes);
  const files: { name: string; text: string }[] = [];
  let offset = 0;

  while (offset + 30 <= buffer.length) {
    const signature = buffer.readUInt32LE(offset);
    if (signature !== LOCAL_FILE) break;

    const method = buffer.readUInt16LE(offset + 8);
    const compressedSize = buffer.readUInt32LE(offset + 18);
    const nameLength = buffer.readUInt16LE(offset + 26);
    const extraLength = buffer.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const name = buffer.toString("utf8", nameStart, nameStart + nameLength);
    const dataStart = nameStart + nameLength + extraLength;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > buffer.length) {
      throw new Error(`ZIP entry ${name} overruns the file`);
    }

    const compressed = buffer.subarray(dataStart, dataEnd);
    if (name.endsWith(".csv") || name.endsWith(".txt")) {
      const text =
        method === 0
          ? compressed.toString("utf8")
          : method === 8
            ? inflateRawSync(compressed).toString("utf8")
            : null;
      if (text == null) {
        throw new Error(`Unsupported ZIP method ${method} for ${name}`);
      }
      files.push({ name, text });
    }

    offset = dataEnd;
  }

  return files;
}
