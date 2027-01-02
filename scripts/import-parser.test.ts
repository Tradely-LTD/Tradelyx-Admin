/**
 * The paste import's parser. This repo has no test runner; run it with the
 * backend's tsx, from the admin folder:
 *
 *   <backend>/node_modules/.bin/tsx --test scripts/import-parser.test.ts
 *
 * PROSPECT_FIELDS=<backend>/src/utils/prospectFields.ts also compares the
 * country and business type lists with the backend's.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

import { parseImport, parseLines } from "../src/pages/prospects/import-parser";
import { BUSINESS_TYPES, COUNTRIES, COUNTRY_CODES, countryName } from "../src/pages/prospects/options";

/** parseLines as it was in index.tsx on develop (d901389), word for word */
function before(text: string) {
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const PHONE_RE = /^\+?[\d\s().-]{10,}$/;
  const HANDLE_RE = /(instagram\.com\/|^@)/i;
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const row: Record<string, string | undefined> = {};
      const words: string[] = [];
      for (const cell of line.split(/\t|,/).map((c) => c.trim()).filter(Boolean)) {
        if (EMAIL_RE.test(cell)) row.email = cell;
        else if (HANDLE_RE.test(cell)) row.instagram = cell;
        else if (PHONE_RE.test(cell) && cell.replace(/\D/g, "").length >= 10) row.phone = cell;
        else words.push(cell);
      }
      if (!row.instagram && !row.phone && !row.email && words.length === 1 && /^[a-z0-9._]{2,30}$/i.test(words[0]) && /[._\d]/.test(words[0])) {
        row.instagram = words.shift();
      }
      [row.businessName, row.product, row.location] = words;
      return row;
    });
}

const NO_HEADER = [
  "Kano Grains, @kano_grains, 0803 123 4567, sesame, Kano\nAbuja Agro, ginger, 0809 222 1111, info@abujaagro.com\nhttps://instagram.com/ginger_hub_ng",
  "kano_grains",
  "\n\n  Shop , , 0803 123 4567 \r\n\r\nOther\tsesame\tKano\n",
  '"Ada, Sons", sesame, info@ada.com',
  '"Unclosed, sesame\nNext, @next',
  "Product, 0803 123 4567, sesame",
  "Name\nKano Grains, sesame",
  "name, phone, info@real.com",
  "شركة النور, تمور, +971 50 123 4567",
  "A,B,C,D,E,F",
  "\uFEFFShop, x@y.com",
  "",
  "   \n\t\n",
];

test("without a header the rows are exactly today's", () => {
  for (const text of NO_HEADER) {
    const parsed = parseImport(text);
    assert.equal(parsed.header, false, text);
    assert.deepEqual(parsed.rows, before(text), text);
    assert.deepEqual(parseLines(text), before(text), text);
    assert.equal(parsed.lines.length, parsed.rows.length);
  }
});

test("line numbers count empty lines", () => {
  assert.deepEqual(parseImport("\nShop, a@b.co\n\nOther, c@d.co").lines, [2, 4]);
});

test("a header places cells by position, in any order, and keeps empty ones", () => {
  const { rows, header, lines } = parseImport("Country, Name, Email, Phone, City, Business type, Product\nUK, Shop,, +44 7700 900123, Leeds, Importers,\n,Other, a@b.co");
  assert.equal(header, true);
  assert.deepEqual(rows, [
    { country: "UK", businessName: "Shop", phone: "+44 7700 900123", city: "Leeds", businessType: "Importers" },
    { businessName: "Other", email: "a@b.co" },
  ]);
  assert.deepEqual(lines, [2, 3]);
});

test("City goes to city and Location to location", () => {
  assert.deepEqual(parseImport("name,city,location\nShop,Leeds,Unit 4").rows, [{ businessName: "Shop", city: "Leeds", location: "Unit 4" }]);
});

test("spreadsheet rows: tabs separate, commas are text, a leading empty cell stays", () => {
  const { rows } = parseImport("Company Name\tCountry\tE-mail\r\nAda, Sons\tGermany\ta@b.co\r\n\tFrance\tc@d.co\r\n");
  assert.deepEqual(rows, [{ businessName: "Ada, Sons", country: "Germany", email: "a@b.co" }, { country: "France", email: "c@d.co" }]);
});

test("quoted cells hold commas, quotes and line breaks; later line numbers stay right", () => {
  const { rows, lines } = parseImport('name,country,email\n"Ada, ""The"" Sons",UK,a@b.co\n"Two\nlines",US,c@d.co\nLast,DE,e@f.co');
  assert.deepEqual(rows.map((r) => r.businessName), ['Ada, "The" Sons', "Two lines", "Last"]);
  assert.deepEqual(lines, [2, 3, 5]);
});

test("a stray quote doesn't swallow the rows after it", () => {
  const { rows } = parseImport('name,email\n"Shop,a@b.co\n5" Pipes,c@d.co\n"Best" Foods,e@f.co');
  assert.deepEqual(rows, [{ businessName: '"Shop', email: "a@b.co" }, { businessName: '5" Pipes', email: "c@d.co" }, { businessName: '"Best" Foods', email: "e@f.co" }]);
});

test("a row with more cells than the header is not sent, and is reported by line", () => {
  const { rows, lines, notSent } = parseImport("name,country,email\nAda, Sons, UK, a@b.co\nShop,UK,c@d.co,,");
  assert.deepEqual(rows, [{ businessName: "Shop", country: "UK", email: "c@d.co" }]);
  assert.deepEqual(lines, [3]);
  assert.equal(notSent.length, 1);
  assert.equal(notSent[0].line, 2);
});

test("unknown columns are left out and named; a contact person isn't taken for the business", () => {
  const { rows, unusedColumns } = parseImport("Contact name,Business Name,Website,Mobile,Phone\nEmma,Shop,shop.de,,0803 123 4567");
  assert.deepEqual(rows, [{ businessName: "Shop", phone: "0803 123 4567" }]);
  assert.deepEqual(unusedColumns, ["Contact name", "Website"]);
});

test("blank lines and rows of separators are skipped; a header alone gives nothing", () => {
  assert.deepEqual(parseImport("\n\uFEFFname,email\n\n,,\nShop,a@b.co\n").lines, [5]);
  assert.deepEqual(parseImport("name,email").rows, []);
});

test("an older backend never gets the new fields", () => {
  const text = "name,country\nShop,UK";
  assert.deepEqual(parseImport(text, false).rows, before(text));
});

test("500 rows parse quickly", () => {
  const { rows } = parseImport("name,country,city,email\n" + Array.from({ length: 501 }, (_, i) => `"شركة ${i}, Ltd",AE,Dubai,a${i}@b.co`).join("\n"));
  assert.equal(rows.length, 501);
});

test("countries: 249 codes, all named, no repeats", () => {
  assert.equal(new Set(COUNTRY_CODES).size, 249);
  assert.ok(COUNTRIES.every((c) => c.name !== c.code));
  assert.equal(countryName("GB"), "United Kingdom");
});

test("countries and business types are the backend's", { skip: !process.env.PROSPECT_FIELDS && "set PROSPECT_FIELDS to compare" }, async () => {
  const backend = await import(pathToFileURL(process.env.PROSPECT_FIELDS!).href);
  assert.deepEqual([...COUNTRY_CODES], [...backend.COUNTRY_CODES]);
  assert.deepEqual(Object.keys(BUSINESS_TYPES), [...backend.BUSINESS_TYPES]);
});
