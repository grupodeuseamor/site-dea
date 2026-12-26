import { NextResponse } from "next/server";
import { getApiBaseUrl } from "@/lib/api/client";
import { ACCESS_COOKIE_NAME, readAccessTokenFromCookieHeader } from "@/lib/api/session";

/**
 * Proxy server-side para upload multipart de imagens.
 * Mantém `API_URL` privada e evita o limite padrão de 1 MB de Server Actions.
 */
export async function POST(request: Request): Promise<Response> {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) {
    return NextResponse.json(
      { detail: "API_URL não configurada no ambiente do servidor." },
      { status: 503 },
    );
  }

  let incomingForm: FormData;
  try {
    incomingForm = await request.formData();
  } catch {
    return NextResponse.json({ detail: "Requisição multipart inválida." }, { status: 400 });
  }

  const file = incomingForm.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ detail: "Envie um arquivo de imagem válido." }, { status: 400 });
  }

  const outgoingForm = new FormData();
  outgoingForm.set("file", file, file.name);
  const folder = incomingForm.get("folder");
  if (typeof folder === "string" && folder.length > 0) {
    outgoingForm.set("folder", folder);
  }

  const accessToken = readAccessTokenFromCookieHeader(request.headers.get("cookie"));
  const headers = accessToken ? { Cookie: `${ACCESS_COOKIE_NAME}=${accessToken}` } : undefined;

  try {
    const response = await fetch(`${baseUrl}/admin/uploads/images`, {
      method: "POST",
      headers,
      body: outgoingForm,
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });

    const contentType = response.headers.get("content-type") ?? "application/json";
    const text = await response.text();
    return new Response(text, {
      status: response.status,
      headers: { "content-type": contentType },
    });
  } catch (error) {
    console.error("[upload] Falha ao encaminhar imagem para a API:", error);
    return NextResponse.json(
      { detail: "Não foi possível enviar a imagem ao servidor." },
      { status: 503 },
    );
  }
}
