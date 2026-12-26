import { NextResponse } from "next/server";
import { parseViaCepResponse } from "@/lib/cep";

const VIACEP_BASE_URL = "https://viacep.com.br/ws";

/**
 * Proxy server-side para consulta de CEP no ViaCEP.
 * Evita CORS no browser e centraliza timeout e normalização da resposta.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ cep: string }> },
): Promise<Response> {
  const { cep } = await params;
  const digits = cep.replace(/\D/g, "");
  if (!/^\d{8}$/.test(digits)) {
    return NextResponse.json({ detail: "CEP inválido." }, { status: 400 });
  }

  try {
    const response = await fetch(`${VIACEP_BASE_URL}/${digits}/json/`, {
      headers: { accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      return NextResponse.json(
        { detail: "Não foi possível consultar o CEP agora." },
        { status: 502 },
      );
    }

    const parsed = parseViaCepResponse(await response.json());
    if (parsed.status === "not_found") {
      return NextResponse.json({ detail: "CEP não encontrado." }, { status: 404 });
    }
    if (parsed.status === "invalid") {
      return NextResponse.json({ detail: "Resposta inválida do serviço de CEP." }, { status: 502 });
    }

    return NextResponse.json(parsed.address, {
      headers: { "cache-control": "public, max-age=86400" },
    });
  } catch {
    return NextResponse.json(
      { detail: "Não foi possível consultar o CEP agora." },
      { status: 503 },
    );
  }
}
