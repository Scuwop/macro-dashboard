import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { parseCsvLine, parseFredCsv } from "@/lib/csv";
import { unzipTextFiles } from "@/lib/unzip";

describe("parseFredCsv", () => {
  it("parses columns, skips missing prints, and keeps staggered starts", () => {
    const csv = [
      "observation_date,DGS10,DGS2",
      "2020-01-02,1.80,",
      "2020-01-03,1.82,1.50",
      "2020-01-06,.,1.55",
      "2020-01-07,1.90,1.60",
    ].join("\n");

    const table = parseFredCsv(csv);
    expect(table.DGS10).toEqual([
      { date: "2020-01-02", value: 1.8 },
      { date: "2020-01-03", value: 1.82 },
      { date: "2020-01-07", value: 1.9 },
    ]);
    expect(table.DGS2).toEqual([
      { date: "2020-01-03", value: 1.5 },
      { date: "2020-01-06", value: 1.55 },
      { date: "2020-01-07", value: 1.6 },
    ]);
  });

  it("accepts CRLF, quoted fields, and a blank missing value", () => {
    const csv = 'observation_date,AAA,BBB\r\n"2020-01-01","1.25",\r\n2020-01-02,.,"2, kept"\r\n';
    expect(parseCsvLine('"2, kept"')).toEqual(["2, kept"]);
    const table = parseFredCsv(csv);
    expect(table.AAA).toEqual([{ date: "2020-01-01", value: 1.25 }]);
    expect(table.BBB).toEqual([]);
  });

  it("ignores rows that are not dates and rejects an empty file", () => {
    expect(parseFredCsv("observation_date,AAA\nnote,1\n2020-02-01,3\n").AAA).toEqual([
      { date: "2020-02-01", value: 3 },
    ]);
    expect(() => parseFredCsv("   \n")).toThrow(/empty/i);
    expect(() => parseFredCsv("observation_date\n2020-01-01\n")).toThrow(/series/i);
  });
});

function crc32(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function zipEntry(name: string, text: string): Buffer {
  const raw = Buffer.from(text);
  const data = deflateRawSync(raw);
  const header = Buffer.alloc(30);
  header.writeUInt32LE(0x04034b50, 0);
  header.writeUInt16LE(20, 4);
  header.writeUInt16LE(8, 8);
  header.writeUInt32LE(crc32(raw), 14);
  header.writeUInt32LE(data.length, 18);
  header.writeUInt32LE(raw.length, 22);
  header.writeUInt16LE(Buffer.byteLength(name), 26);
  return Buffer.concat([header, Buffer.from(name), data]);
}

describe("unzipTextFiles", () => {
  it("reads a deflated CSV entry the way FRED packages mixed frequencies", () => {
    const csv = "observation_date,DFF\n2024-01-02,5.33\n";
    const archive = zipEntry("daily.csv", csv);
    const files = unzipTextFiles(archive);
    expect(files).toEqual([{ name: "daily.csv", text: csv }]);
    expect(parseFredCsv(files[0].text).DFF[0]).toEqual({ date: "2024-01-02", value: 5.33 });
  });
});
