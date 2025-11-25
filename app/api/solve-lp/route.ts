import { GEMINI_PROMPT_LP } from "@/lib/utils";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// candidatos comuns; o primeiro é o do .env, se existir
const CANDIDATE_MODELS = [
  process.env.GEMINI_MODEL,
  "gemini-1.5-flash-latest",
  "gemini-1.5-pro-latest",
  "gemini-1.5-flash-001",
  "gemini-1.5-pro-001",
  "gemini-pro",
].filter(Boolean) as string[];

async function listModels(apiKey: string) {
  const r = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`
  );
  if (!r.ok) {
    const txt = await r.text().catch(() => "");
    throw new Error(`ListModels falhou: ${r.status} ${r.statusText} ${txt}`);
  }
  const j = await r.json();
  const models: Array<{ name: string; methods: string[] }> = (j.models || []).map((m: any) => ({
    name: m.name, // tipo "models/gemini-1.5-flash-latest"
    methods: m.supportedGenerationMethods || [],
  }));
  return models;
}

async function tryGenerate(genAI: GoogleGenerativeAI, modelName: string, prompt: string) {
  const model = genAI.getGenerativeModel({ model: modelName });
  const res = await model.generateContent(prompt);
  const rawText = res.response.text();
  return rawText;
}

export async function POST(request: NextRequest) {
  const API_KEY = process.env.GOOGLE_API_KEY;
  if (!API_KEY) {
    console.error("[/api/solve-lp] GOOGLE_API_KEY ausente");
    return NextResponse.json({ error: "Erro de configuração no servidor." }, { status: 500 });
  }

  try {
    const { exercise } = await request.json();
    if (typeof exercise !== "string" || !exercise.trim()) {
      return NextResponse.json({ error: "Entrada inválida." }, { status: 400 });
    }

    const genAI = new GoogleGenerativeAI(API_KEY);
    const fullPrompt = `${GEMINI_PROMPT_LP}${exercise}`;

    // 1) tenta candidatos conhecidos
    let lastErr: any;
    for (const name of CANDIDATE_MODELS) {
      try {
        const rawText = await tryGenerate(genAI, name, fullPrompt);
        console.log("[/api/solve-lp] Modelo OK:", name);
        // ---- parsing do JSON vindo do modelo (seu código adaptado) ----
        let jsonString = rawText;
        const first = rawText.indexOf("{");
        const last = rawText.lastIndexOf("}");
        if (first !== -1 && last !== -1 && last > first) {
          jsonString = rawText.slice(first, last + 1).trim();
        } else {
          jsonString = rawText.trim();
        }
        if (!jsonString) {
          return NextResponse.json({ error: "Não foi possível interpretar a resposta da IA." }, { status: 500 });
        }
        const jsonData = JSON.parse(jsonString);

        if (!jsonData?.model || !jsonData?.explanation) {
          return NextResponse.json({ error: "Resposta da IA com formato inesperado." }, { status: 500 });
        }

        if (Array.isArray(jsonData.model?.constraints) && Array.isArray(jsonData.model?.non_negativity)) {
          const nonNeg = new Set(jsonData.model.non_negativity);
          jsonData.model.constraints = jsonData.model.constraints.filter((c: string) => !nonNeg.has(c));
        }

        const technicalPhrase =
          "Em resumo, o modelo de Programação Linear é definido como descrito no objeto JSON acima.";
        if (typeof jsonData.explanation === "string") {
          jsonData.explanation = jsonData.explanation.replace(technicalPhrase, "").trim();
        }

        return NextResponse.json(jsonData);
      } catch (e: any) {
        lastErr = e;
        const msg = String(e?.message || "");
        // apenas loga e tenta o próximo; se for 404 de modelo inexistente, seguimos
        console.warn("[/api/solve-lp] Falha com modelo", name, "|", msg);
      }
    }

    // 2) se todos falharem, lista modelos da sua chave e tenta um que suporte generateContent
    const available = await listModels(API_KEY);
    if (!available.length) {
      console.error("[/api/solve-lp] Nenhum modelo disponível para a sua chave");
      return NextResponse.json(
        { error: "Nenhum modelo disponível para a sua chave. Verifique o projeto e a API habilitada." },
        { status: 404 }
      );
    }

    // pega os que suportam generateContent e normaliza o nome (remove prefixo "models/")
    const candidatesFromApi = available
      .filter((m) => m.methods?.includes("generateContent"))
      .map((m) => m.name?.startsWith("models/") ? m.name.slice("models/".length) : m.name);

    // preferir flash > pro, senão o primeiro
    const preferred =
      candidatesFromApi.find((n) => /flash/i.test(n)) ??
      candidatesFromApi.find((n) => /pro/i.test(n)) ??
      candidatesFromApi[0];

    if (!preferred) {
      console.error("[/api/solve-lp] Nenhum modelo com generateContent");
      return NextResponse.json(
        { error: "Nenhum modelo com generateContent disponível para esta chave." },
        { status: 404 }
      );
    }

    console.log("[/api/solve-lp] Tentando modelo da lista da API:", preferred);

    try {
      const rawText = await tryGenerate(genAI, preferred, fullPrompt);

      // parsing igual acima
      let jsonString = rawText;
      const first = rawText.indexOf("{");
      const last = rawText.lastIndexOf("}");
      if (first !== -1 && last !== -1 && last > first) {
        jsonString = rawText.slice(first, last + 1).trim();
      } else {
        jsonString = rawText.trim();
      }
      if (!jsonString) {
        return NextResponse.json({ error: "Não foi possível interpretar a resposta da IA." }, { status: 500 });
      }
      const jsonData = JSON.parse(jsonString);

      if (!jsonData?.model || !jsonData?.explanation) {
        return NextResponse.json({ error: "Resposta da IA com formato inesperado." }, { status: 500 });
      }

      if (Array.isArray(jsonData.model?.constraints) && Array.isArray(jsonData.model?.non_negativity)) {
        const nonNeg = new Set(jsonData.model.non_negativity);
        jsonData.model.constraints = jsonData.model.constraints.filter((c: string) => !nonNeg.has(c));
      }

      const technicalPhrase =
        "Em resumo, o modelo de Programação Linear é definido como descrito no objeto JSON acima.";
      if (typeof jsonData.explanation === "string") {
        jsonData.explanation = jsonData.explanation.replace(technicalPhrase, "").trim();
      }

      return NextResponse.json(jsonData);
    } catch (e) {
      console.error("[/api/solve-lp] Falhou também com o modelo preferido da lista:", preferred, e);
      throw e;
    }
  } catch (err: any) {
    const status = err?.status || err?.response?.status || 500;
    const message = err?.message || err?.response?.statusText || "Erro desconhecido";
    let details = "";
    try {
      if (err?.response?.text) details = await err.response.text();
    } catch {}
    console.error("[/api/solve-lp] Erro final:", { status, message, details, err });
    return NextResponse.json(
      { error: "Falha ao contatar o serviço de IA.", details: message },
      { status }
    );
  }
}
