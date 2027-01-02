import type { ImportRow } from "./prospects-api";

/**
 * Pasted text → prospects to import. Pure, and tested by
 * scripts/import-parser.test.ts.
 *
 * With a header row, each cell goes to its column's field, so an empty cell
 * doesn't shift the others. Without one, parseLines guesses, as it always has.
 */

/** The backend refuses more in one go */
export const MAX_IMPORT = 500;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\+?[\d\s().-]{10,}$/;
const HANDLE_RE = /(instagram\.com\/|^@)/i;

/**
 * One business per line, cells separated by commas or tabs. Each cell is
 * recognised by what it looks like (email, phone, Instagram handle or link),
 * so the order doesn't matter; the remaining text fills name, product and
 * location in that order.
 */
export function parseLines(text: string): ImportRow[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const row: ImportRow = {};
      const words: string[] = [];
      for (const cell of line.split(/\t|,/).map((c) => c.trim()).filter(Boolean)) {
        if (EMAIL_RE.test(cell)) row.email = cell;
        else if (HANDLE_RE.test(cell)) row.instagram = cell;
        else if (PHONE_RE.test(cell) && cell.replace(/\D/g, "").length >= 10) row.phone = cell;
        else words.push(cell);
      }
      // A lone bare handle like "kano_grains"
      if (!row.instagram && !row.phone && !row.email && words.length === 1 && /^[a-z0-9._]{2,30}$/i.test(words[0]) && /[._\d]/.test(words[0])) {
        row.instagram = words.shift();
      }
      [row.businessName, row.product, row.location] = words;
      return row;
    });
}

type Field = Exclude<keyof ImportRow, "kind" | "source">;

const COLUMNS: Record<Field, string[]> = {
  businessName: ["name", "business", "business name", "company", "company name", "organisation", "organization"],
  product: ["product", "products", "commodity", "commodities"],
  country: ["country", "country name"],
  businessType: ["business type", "type", "type of business", "company type", "buyer type"],
  city: ["city", "town", "city town", "town city"],
  location: ["location"],
  phone: ["phone", "phone number", "phone no", "phones", "telephone", "tel", "mobile", "mobile number", "mobile phone", "whatsapp", "whatsapp number", "phone whatsapp"],
  email: ["email", "e mail", "emails", "email address", "e mail address", "mail"],
  instagram: ["instagram", "instagram handle", "insta", "ig", "ig handle"],
};
const FIELD_OF = new Map(Object.entries(COLUMNS).flatMap(([field, names]) => names.map((n) => [n, field as Field] as const)));
const fieldOf = (cell: string) =>
  FIELD_OF.get(
    cell
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim()
  );

type Line = { line: number; cells: string[] };

/**
 * Split like a spreadsheet does. A cell may be quoted to hold the separator,
 * a line break or a doubled quote; a stray quote is kept as an ordinary
 * character. `line` is where the row starts in the pasted text.
 */
function readCells(text: string, separator: "," | "\t"): Line[] {
  const quoted = new RegExp(`"([^"]*(?:""[^"]*)*)"[ ]*(?=${separator}|\\n|$)`, "y");
  const out: Line[] = [];
  let at = 0;
  let line = 1;
  while (at <= text.length) {
    const row: Line = { line, cells: [] };
    for (;;) {
      while (text[at] === " ") at++;
      quoted.lastIndex = at;
      const match = quoted.exec(text);
      if (match) {
        row.cells.push(match[1].replace(/""/g, '"').replace(/\s+/g, " ").trim());
        line += match[1].split("\n").length - 1;
        at = quoted.lastIndex;
      } else {
        let end = at;
        while (end < text.length && text[end] !== separator && text[end] !== "\n") end++;
        row.cells.push(text.slice(at, end).trim());
        at = end;
      }
      if (text[at] !== separator) break;
      at++;
    }
    while (row.cells.length && !row.cells[row.cells.length - 1]) row.cells.pop();
    if (row.cells.length) out.push(row);
    at++; // past the line break, or past the end
    line++;
  }
  return out;
}

const looksLikeContact = (cell: string) => EMAIL_RE.test(cell) || HANDLE_RE.test(cell) || PHONE_RE.test(cell);
const isHeader = (cells: string[]) => cells.filter(fieldOf).length >= 2 && !cells.some(looksLikeContact);

export type ParsedImport = {
  rows: ImportRow[];
  /** Where rows[i] starts in the pasted text, counting from 1 and including the header and empty lines */
  lines: number[];
  header: boolean;
  /** Header names that match no field; those cells are left out */
  unusedColumns: string[];
  /** Lines not sent, because their cells can't be placed */
  notSent: { line: number; reason: string }[];
};

/** `allowHeader` false = an older backend, which can't take the new fields: always today's guess */
export function parseImport(input: string, allowHeader = true): ParsedImport {
  const text = input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const first = text.split("\n").find((l) => l.trim()) ?? "";
  const separator = first.includes("\t") ? "\t" : ",";
  const all = allowHeader ? readCells(text, separator) : [];
  if (!all.length || !isHeader(all[0].cells)) {
    const lines = input.split(/\r?\n/).flatMap((l, i) => (l.trim() ? [i + 1] : []));
    return { rows: parseLines(input), lines, header: false, unusedColumns: [], notSent: [] };
  }

  const header = all[0].cells;
  const fields = header.map(fieldOf);
  const parsed: ParsedImport = { rows: [], lines: [], header: true, unusedColumns: header.filter((h, i) => h && !fields[i]), notSent: [] };
  for (const { line, cells } of all.slice(1)) {
    if (cells.length > header.length) {
      parsed.notSent.push({ line, reason: `has ${cells.length} cells but the header has ${header.length}. Put quotes around text that contains a comma.` });
      continue;
    }
    const row: ImportRow = {};
    cells.forEach((value, i) => {
      const field = fields[i];
      // Two columns for the same thing ("Phone", "Mobile"): the first one filled in
      if (field && value && !row[field]) row[field] = value;
    });
    parsed.rows.push(row);
    parsed.lines.push(line);
  }
  return parsed;
}
