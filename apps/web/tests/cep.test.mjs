import assert from "node:assert/strict";
import { test } from "node:test";
import { applyCepAddress, parseCepAddressResponse, parseViaCepResponse } from "../src/lib/cep.ts";

test("parseViaCepResponse normaliza uma resposta válida do ViaCEP", () => {
  assert.deepEqual(
    parseViaCepResponse({
      cep: "01001-000",
      logradouro: "Praça da Sé",
      complemento: "lado ímpar",
      bairro: "Sé",
      localidade: "São Paulo",
      uf: "sp",
    }),
    {
      status: "found",
      address: {
        postalCode: "01001000",
        street: "Praça da Sé",
        complement: "lado ímpar",
        neighborhood: "Sé",
        city: "São Paulo",
        state: "SP",
      },
    },
  );
});

test("parseViaCepResponse aceita campos opcionais vazios e espaços", () => {
  assert.deepEqual(
    parseViaCepResponse({
      cep: " 20040-002 ",
      logradouro: "  ",
      complemento: "",
      bairro: "Centro",
      localidade: "Rio de Janeiro",
      uf: "RJ",
    }),
    {
      status: "found",
      address: {
        postalCode: "20040002",
        street: "",
        complement: "",
        neighborhood: "Centro",
        city: "Rio de Janeiro",
        state: "RJ",
      },
    },
  );
});

test("parseViaCepResponse identifica CEP não encontrado", () => {
  assert.deepEqual(parseViaCepResponse({ erro: true }), { status: "not_found" });
  assert.deepEqual(parseViaCepResponse({ erro: "true" }), { status: "not_found" });
});

test("parseViaCepResponse rejeita respostas inválidas", () => {
  assert.deepEqual(parseViaCepResponse(null), { status: "invalid" });
  assert.deepEqual(parseViaCepResponse("texto"), { status: "invalid" });
  assert.deepEqual(parseViaCepResponse({ cep: "123", localidade: "São Paulo", uf: "SP" }), {
    status: "invalid",
  });
  assert.deepEqual(parseViaCepResponse({ cep: "01001-000", localidade: "", uf: "SP" }), {
    status: "invalid",
  });
  assert.deepEqual(parseViaCepResponse({ cep: "01001-000", localidade: "São Paulo", uf: "S1" }), {
    status: "invalid",
  });
});

test("parseCepAddressResponse valida a resposta normalizada do proxy", () => {
  assert.deepEqual(
    parseCepAddressResponse({
      postalCode: "01001000",
      street: "Praça da Sé",
      complement: "",
      neighborhood: "Sé",
      city: "São Paulo",
      state: "sp",
    }),
    {
      postalCode: "01001000",
      street: "Praça da Sé",
      complement: "",
      neighborhood: "Sé",
      city: "São Paulo",
      state: "SP",
    },
  );

  assert.equal(parseCepAddressResponse(null), null);
  assert.equal(
    parseCepAddressResponse({
      postalCode: "01001000",
      street: "Praça da Sé",
      complement: null,
      neighborhood: "Sé",
      city: "São Paulo",
      state: "SP",
    }),
    null,
  );
  assert.equal(
    parseCepAddressResponse({
      postalCode: "01001000",
      street: "Praça da Sé",
      complement: "",
      neighborhood: "Sé",
      city: "",
      state: "SP",
    }),
    null,
  );
});

test("applyCepAddress sobrescreve campos preenchidos e preserva os vazios da resposta", () => {
  const current = {
    street: "Rua Antiga",
    complement: "Apto 10",
    neighborhood: "Bairro Antigo",
    city: "Cidade Antiga",
    state: "SP",
  };

  assert.deepEqual(
    applyCepAddress(current, {
      postalCode: "20040002",
      street: "Avenida Rio Branco",
      complement: "",
      neighborhood: "Centro",
      city: "Rio de Janeiro",
      state: "RJ",
    }),
    {
      street: "Avenida Rio Branco",
      complement: "Apto 10",
      neighborhood: "Centro",
      city: "Rio de Janeiro",
      state: "RJ",
    },
  );
});

test("applyCepAddress preenche campos vazios e nunca retorna o número", () => {
  const current = {
    street: "",
    complement: "Casa 2",
    neighborhood: "",
    city: "",
    state: "",
  };

  const result = applyCepAddress(current, {
    postalCode: "01001000",
    street: "Praça da Sé",
    complement: "lado ímpar",
    neighborhood: "Sé",
    city: "São Paulo",
    state: "SP",
  });

  assert.deepEqual(result, {
    street: "Praça da Sé",
    complement: "lado ímpar",
    neighborhood: "Sé",
    city: "São Paulo",
    state: "SP",
  });
  assert.equal("number" in result, false);
});
