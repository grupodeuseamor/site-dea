"use client";

import { CheckCircle2, CircleAlert, Loader2 } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/providers/AuthProvider";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { AuthUser, UpdateProfileInput, UserAddress } from "@/lib/auth";
import { BRAZILIAN_STATE_CODES, digitsOnly, formatPhone, formatPostalCode } from "@/lib/br-format";
import { applyCepAddress, fetchAddressByPostalCode } from "@/lib/cep";

const inputClassName =
  "min-h-11 w-full rounded-lg border border-dea-line bg-dea-paper px-3 text-base text-dea-ink outline-none transition-colors placeholder:text-dea-muted focus-visible:border-dea-blue focus-visible:ring-3 focus-visible:ring-dea-blue/30 disabled:cursor-not-allowed disabled:opacity-60";

// O Radix não aceita item com valor vazio; este representa "nenhuma UF".
const NO_STATE = "none";

type CepStatus = "idle" | "loading" | "found" | "not_found" | "unavailable";

interface FieldProps {
  id: string;
  label: string;
  children: React.ReactNode;
  className?: string;
}

function Field({ id, label, children, className }: FieldProps) {
  return (
    <div className={className ? `flex flex-col gap-1.5 ${className}` : "flex flex-col gap-1.5"}>
      <label htmlFor={id} className="text-sm font-semibold text-dea-blue">
        {label}
      </label>
      {children}
    </div>
  );
}

function buildProfileInput(values: {
  name: string;
  phone: string;
  postalCode: string;
  street: string;
  number: string;
  complement: string;
  neighborhood: string;
  city: string;
  state: string;
}): { input: UpdateProfileInput; errors: string[] } {
  const errors: string[] = [];
  const name = values.name.trim();
  if (name.length < 2) {
    errors.push("Informe seu nome (mínimo 2 caracteres).");
  }

  const phoneDigits = digitsOnly(values.phone);
  if (phoneDigits.length > 0 && phoneDigits.length < 10) {
    errors.push("Informe um telefone com DDD (10 ou 11 dígitos).");
  }

  const postalDigits = digitsOnly(values.postalCode);
  const hasAnyAddress = [
    values.postalCode,
    values.street,
    values.number,
    values.complement,
    values.neighborhood,
    values.city,
    values.state,
  ].some((value) => value.trim().length > 0);

  let address: UserAddress | null = null;
  if (hasAnyAddress) {
    if (postalDigits.length !== 8) {
      errors.push("Informe um CEP com 8 dígitos.");
    }
    if (!values.street.trim()) {
      errors.push("Informe o logradouro.");
    }
    if (!values.number.trim()) {
      errors.push("Informe o número.");
    }
    if (!values.neighborhood.trim()) {
      errors.push("Informe o bairro.");
    }
    if (!values.city.trim()) {
      errors.push("Informe a cidade.");
    }
    if (!values.state) {
      errors.push("Selecione a UF.");
    }
    address = {
      postalCode: postalDigits,
      street: values.street.trim(),
      number: values.number.trim(),
      complement: values.complement.trim() || null,
      neighborhood: values.neighborhood.trim(),
      city: values.city.trim(),
      state: values.state,
    };
  }

  return {
    input: {
      name,
      phone: phoneDigits.length > 0 ? phoneDigits : null,
      address,
    },
    errors,
  };
}

interface ProfileFormProps {
  user: AuthUser;
  onCancel: () => void;
  onSaved: () => void;
}

export function ProfileForm({ user, onCancel, onSaved }: ProfileFormProps) {
  const { updateProfile } = useAuth();
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone ? formatPhone(user.phone) : "");
  const [postalCode, setPostalCode] = useState(
    user.address ? formatPostalCode(user.address.postalCode) : "",
  );
  const [street, setStreet] = useState(user.address?.street ?? "");
  const [number, setNumber] = useState(user.address?.number ?? "");
  const [complement, setComplement] = useState(user.address?.complement ?? "");
  const [neighborhood, setNeighborhood] = useState(user.address?.neighborhood ?? "");
  const [city, setCity] = useState(user.address?.city ?? "");
  const [state, setState] = useState(user.address?.state ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorList, setErrorList] = useState<string[]>([]);
  const [cepStatus, setCepStatus] = useState<CepStatus>("idle");

  const hasTypedCepRef = useRef(false);
  const addressRef = useRef({ street, complement, neighborhood, city, state });
  addressRef.current = { street, complement, neighborhood, city, state };

  const postalDigits = digitsOnly(postalCode);
  const isCepLoading = cepStatus === "loading";

  useEffect(() => {
    if (!hasTypedCepRef.current || postalDigits.length !== 8) {
      setCepStatus("idle");
      return;
    }

    const controller = new AbortController();
    let active = true;
    setCepStatus("loading");

    const timer = window.setTimeout(() => {
      void fetchAddressByPostalCode(postalDigits, controller.signal).then((result) => {
        if (!active || controller.signal.aborted) {
          return;
        }

        if (result.status === "found") {
          const next = applyCepAddress(addressRef.current, result.address);
          setStreet(next.street);
          setComplement(next.complement);
          setNeighborhood(next.neighborhood);
          setCity(next.city);
          setState(next.state);
          setCepStatus("found");
          return;
        }

        if (result.status === "not_found") {
          setCepStatus("not_found");
          return;
        }

        if (result.status === "unavailable") {
          setCepStatus("unavailable");
          return;
        }

        setCepStatus("idle");
      });
    }, 350);

    return () => {
      active = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [postalDigits]);

  function handlePostalCodeChange(value: string) {
    hasTypedCepRef.current = true;
    setPostalCode(formatPostalCode(value));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) {
      return;
    }

    const { input, errors } = buildProfileInput({
      name,
      phone,
      postalCode,
      street,
      number,
      complement,
      neighborhood,
      city,
      state,
    });

    if (errors.length > 0) {
      setError("Revise os campos abaixo antes de salvar.");
      setErrorList(errors);
      return;
    }

    setError(null);
    setErrorList([]);
    setSaving(true);
    try {
      const result = await updateProfile(input);
      if (!result.ok) {
        setError(result.message ?? "Não foi possível salvar as alterações. Tente novamente.");
        setErrorList(result.errors ?? []);
        return;
      }

      onSaved();
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-labelledby="perfil-dados-titulo"
      className="paper-sheet py-5 pr-5 pl-12 sm:py-6 sm:pr-6"
    >
      <h2
        id="perfil-dados-titulo"
        className="font-display text-xl font-black font-soft text-dea-blue"
      >
        Editar dados pessoais
      </h2>
      <p className="mt-1 text-sm text-dea-muted">
        Nome, telefone e endereço usados para contato e entrega dos pedidos.
      </p>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <Field id="perfil-nome" label="Nome">
          <input
            id="perfil-nome"
            name="name"
            type="text"
            autoComplete="name"
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
            className={inputClassName}
          />
        </Field>

        <Field id="perfil-telefone" label="Telefone (opcional)">
          <input
            id="perfil-telefone"
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="(11) 91234-5678"
            value={phone}
            onChange={(event) => setPhone(formatPhone(event.target.value))}
            className={inputClassName}
          />
        </Field>
      </div>

      <div className="mt-6 border-t border-dea-line pt-5">
        <h3 className="font-display text-lg font-black font-soft text-dea-blue">Endereço</h3>

        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <Field id="perfil-cep" label="CEP">
            <input
              id="perfil-cep"
              name="postalCode"
              type="text"
              inputMode="numeric"
              autoComplete="postal-code"
              placeholder="01001-000"
              value={postalCode}
              disabled={isCepLoading}
              onChange={(event) => handlePostalCodeChange(event.target.value)}
              className={inputClassName}
            />
          </Field>

          {cepStatus !== "idle" && (
            <div className="flex min-w-0 items-end sm:col-span-2">
              <p
                role="status"
                className={
                  cepStatus === "found"
                    ? "flex min-h-11 items-center gap-2 text-sm font-semibold text-dea-good"
                    : cepStatus === "loading"
                      ? "flex min-h-11 items-center gap-2 text-sm font-semibold text-dea-blue"
                      : "flex min-h-11 items-center gap-2 text-sm font-semibold text-dea-heart"
                }
              >
                {cepStatus === "loading" && (
                  <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden="true" />
                )}
                {cepStatus === "found" && (
                  <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
                )}
                {(cepStatus === "not_found" || cepStatus === "unavailable") && (
                  <CircleAlert className="size-4 shrink-0" aria-hidden="true" />
                )}
                <span>
                  {cepStatus === "loading"
                    ? "Buscando endereço"
                    : cepStatus === "found"
                      ? "Endereço encontrado"
                      : "Não foi possível encontrar o endereço"}
                </span>
              </p>
            </div>
          )}

          <Field id="perfil-logradouro" label="Logradouro" className="sm:col-span-3">
            <input
              id="perfil-logradouro"
              name="street"
              type="text"
              autoComplete="address-line1"
              placeholder="Rua, avenida, praça…"
              value={street}
              disabled={isCepLoading}
              onChange={(event) => setStreet(event.target.value)}
              className={inputClassName}
            />
          </Field>

          <Field id="perfil-numero" label="Número">
            <input
              id="perfil-numero"
              name="number"
              type="text"
              autoComplete="address-line2"
              value={number}
              disabled={isCepLoading}
              onChange={(event) => setNumber(event.target.value)}
              className={inputClassName}
            />
          </Field>

          <Field id="perfil-complemento" label="Complemento (opcional)" className="sm:col-span-2">
            <input
              id="perfil-complemento"
              name="complement"
              type="text"
              autoComplete="address-line3"
              placeholder="Apto, bloco, referência…"
              value={complement}
              disabled={isCepLoading}
              onChange={(event) => setComplement(event.target.value)}
              className={inputClassName}
            />
          </Field>

          <Field id="perfil-bairro" label="Bairro" className="sm:col-span-3">
            <input
              id="perfil-bairro"
              name="neighborhood"
              type="text"
              autoComplete="address-level3"
              value={neighborhood}
              disabled={isCepLoading}
              onChange={(event) => setNeighborhood(event.target.value)}
              className={inputClassName}
            />
          </Field>

          <Field id="perfil-uf" label="UF">
            <Select
              name="state"
              autoComplete="address-level1"
              value={state || NO_STATE}
              disabled={isCepLoading}
              onValueChange={(value) => {
                // O Radix pode emitir "" quando o valor muda por código (CEP); ignore.
                if (value) setState(value === NO_STATE ? "" : value);
              }}
            >
              <SelectTrigger id="perfil-uf" className="w-full text-base">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_STATE}>Selecione</SelectItem>
                {BRAZILIAN_STATE_CODES.map((code) => (
                  <SelectItem key={code} value={code}>
                    {code}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <Field id="perfil-cidade" label="Cidade" className="sm:col-span-2">
            <input
              id="perfil-cidade"
              name="city"
              type="text"
              autoComplete="address-level2"
              value={city}
              disabled={isCepLoading}
              onChange={(event) => setCity(event.target.value)}
              className={inputClassName}
            />
          </Field>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-5 rounded-lg border border-dea-heart/30 bg-dea-heart/5 p-3 text-sm text-dea-heart"
        >
          <p className="font-semibold">{error}</p>
          {errorList.length > 0 && (
            <ul className="mt-1 list-disc pl-5">
              {errorList.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="mt-5 flex flex-wrap justify-end gap-3 border-t border-dea-line pt-5">
        <Button type="button" variant="outline" size="lg" disabled={saving} onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" size="lg" disabled={saving || isCepLoading} aria-busy={saving}>
          {saving && <Loader2 className="animate-spin" aria-hidden="true" />}
          {saving ? "Salvando..." : "Salvar alterações"}
        </Button>
      </div>
    </form>
  );
}
