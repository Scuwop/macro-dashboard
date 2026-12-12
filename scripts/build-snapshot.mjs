import { inflateRawSync } from "node:zlib";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const batches = JSON.parse(readFileSync(join(root, "data/batches.json"), "utf8")).batches;
const endpoint = "https://fred.stlouisfed.org/graph/fredgraph.csv?id=";
const daily = new Set([
  "DFF",
  "DFEDTARU",
  "DFEDTARL",
  "DFEDTAR",
  "DGS3MO",
  "DGS6MO",
  "DGS1",
  "DGS2",
  "DGS3",
  "DGS5",
  "DGS7",
  "DGS10",
  "DGS20",
  "DGS30",
  "T5YIFR",
  "SP500",
]);

function parseCsvLine(line) {
  const cells = [];
  let current = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const character = line[i];
    if (quoted) {
      if (character === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else quoted = false;
      } else current += character;
      continue;
    }
    if (character === '"') {
      quoted = true;
      continue;
    }
    if (character === ",") {
      cells.push(current);
      current = "";
      continue;
    }
    current += character;
  }
  cells.push(current);
  return cells;
}

function parseFredCsv(text) {
  const lines = text.split(/\r?\n/).filter((line) => line.trim());
  const header = parseCsvLine(lines[0]).map((cell) => cell.trim());
  const ids = header.slice(1);
  const table = {};
  for (const id of ids) table[id] = [];
  for (let row = 1; row < lines.length; row += 1) {
    const cells = parseCsvLine(lines[row]);
    const date = (cells[0] ?? "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    for (let column = 0; column < ids.length; column += 1) {
      const raw = (cells[column + 1] ?? "").trim();
      if (raw === "" || raw === ".") continue;
      const value = Number(raw);
      if (!Number.isFinite(value)) continue;
      table[ids[column]].push([date, Math.round(value * 10000) / 10000]);
    }
  }
  return table;
}

function unzip(bytes) {
  const buffer = Buffer.from(bytes);
  const files = [];
  let offset = 0;
  while (offset + 30 <= buffer.length) {
    if (buffer.readUInt32LE(offset) !== 0x04034b50) break;
    const method = buffer.readUInt16LE(offset + 8);
    const compressedSize = buffer.readUInt32LE(offset + 18);
    const nameLength = buffer.readUInt16LE(offset + 26);
    const extraLength = buffer.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const name = buffer.toString("utf8", nameStart, nameStart + nameLength);
    const dataStart = nameStart + nameLength + extraLength;
    const dataEnd = dataStart + compressedSize;
    const compressed = buffer.subarray(dataStart, dataEnd);
    if (name.endsWith(".csv")) {
      const text = method === 0 ? compressed.toString("utf8") : inflateRawSync(compressed).toString("utf8");
      files.push(text);
    }
    offset = dataEnd;
  }
  return files;
}

function thin(points) {
  const cutoff = "2016-01-01";
  const recent = [];
  const months = new Map();
  for (const point of points) {
    if (point[0] >= cutoff) recent.push(point);
    else months.set(point[0].slice(0, 7), point);
  }
  return [...months.values()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).concat(recent);
}

async function fetchBatch(ids) {
  const response = await fetch(`${endpoint}${ids.join(",")}`, {
    headers: { "User-Agent": "julian-menjivar-macro-desk/1.0 (snapshot)" },
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`${ids.join(",")} HTTP ${response.status}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    return unzip(bytes).map(parseFredCsv);
  }
  return [parseFredCsv(new TextDecoder().decode(bytes))];
}

const series = {};
for (const batch of batches) {
  process.stdout.write(`fetch ${batch.join(",")} ... `);
  const tables = await fetchBatch(batch);
  let count = 0;
  for (const table of tables) {
    for (const [id, points] of Object.entries(table)) {
      if (!points.length) continue;
      series[id] = daily.has(id) ? thin(points) : points;
      count += 1;
    }
  }
  process.stdout.write(`${count} series\n`);
}

const snapshot = {
  generatedAt: new Date().toISOString(),
  series,
};
const destination = join(root, "data/snapshot.json");
writeFileSync(destination, JSON.stringify(snapshot));
const bytes = readFileSync(destination).length;
console.log(`wrote ${Object.keys(series).length} series, ${(bytes / 1024).toFixed(0)} KB`);
