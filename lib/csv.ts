export type Observation = {
  date: string;
  value: number;
};

export type SeriesTable = Record<string, Observation[]>;

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Split one CSV line, including quoted fields and escaped quotes. */
export function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let quoted = false;

  for (let i = 0; i < line.length; i += 1) {
    const character = line[i];
    if (quoted) {
      if (character === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        current += character;
      }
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

/**
 * Parse a FRED graph CSV. Missing prints are "." or blank and are dropped.
 * Columns may start on different dates; each series keeps only its own numbers.
 */
export function parseFredCsv(text: string): SeriesTable {
  const lines = text.split(/\r?\n/).filter((line) => line.trim().length > 0);
  if (lines.length === 0) {
    throw new Error("FRED CSV is empty");
  }

  const header = parseCsvLine(lines[0]).map((cell) => cell.trim());
  if (header.length < 2 || header.every((cell, index) => index === 0 || cell === "")) {
    throw new Error("FRED CSV is missing series columns");
  }

  const ids = header.slice(1);
  const table: SeriesTable = {};
  for (const id of ids) {
    if (!id) throw new Error("FRED CSV has a blank series id");
    table[id] = [];
  }

  for (let row = 1; row < lines.length; row += 1) {
    const cells = parseCsvLine(lines[row]);
    const date = (cells[0] ?? "").trim();
    if (!DATE.test(date)) continue;

    for (let column = 0; column < ids.length; column += 1) {
      const raw = (cells[column + 1] ?? "").trim();
      if (raw === "" || raw === ".") continue;
      const value = Number(raw);
      if (!Number.isFinite(value)) continue;
      table[ids[column]].push({ date, value });
    }
  }

  return table;
}

export function mergeTables(tables: SeriesTable[]): SeriesTable {
  const merged: SeriesTable = {};
  for (const table of tables) {
    for (const [id, series] of Object.entries(table)) {
      const existing = merged[id];
      if (!existing || series.length > existing.length) merged[id] = series;
    }
  }
  return merged;
}
