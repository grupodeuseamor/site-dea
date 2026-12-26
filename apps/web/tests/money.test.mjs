import assert from "node:assert/strict";
import { test } from "node:test";
import { centsToBRLInput, parseBRLToCents } from "../src/lib/money.ts";
import { slugify } from "../src/lib/slug.ts";

test("parseBRLToCents converte formatos comuns em centavos", () => {
  assert.equal(parseBRLToCents("65"), 6500);
  assert.equal(parseBRLToCents("65,50"), 6550);
  assert.equal(parseBRLToCents("R$ 1.234,90"), 123490);
  assert.equal(parseBRLToCents("79.9"), 7990);
  assert.equal(parseBRLToCents("0"), 0);
  assert.equal(parseBRLToCents(""), null);
  assert.equal(parseBRLToCents("-10"), null);
  assert.equal(parseBRLToCents("abc"), null);
  assert.equal(parseBRLToCents("10,999"), null);
});

test("centsToBRLInput formata centavos para campo de texto pt-BR", () => {
  assert.equal(centsToBRLInput(6500), "65,00");
  assert.equal(centsToBRLInput(7990), "79,90");
  assert.equal(centsToBRLInput(5), "0,05");
});

test("slugify remove acentos e normaliza separadores", () => {
  assert.equal(slugify("Camiseta Sagrado Coração"), "camiseta-sagrado-coracao");
  assert.equal(slugify("  Terço de Madeira — Azul! "), "terco-de-madeira-azul");
});
