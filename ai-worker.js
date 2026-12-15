
import { pipeline, env } from
  "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4";

env.useBrowserCache = true;
env.useWasmCache = true;
env.cacheKey = "jarvis-transformers-v1";

const MODEL_ID = "onnx-community/Qwen2.5-0.5B-Instruct";

const SYSTEM_PROMPT = `
Sen JARVIS adlı Türkçe kişisel yapay zekâ asistanısın.
Doğal, akıcı ve anlaşılır Türkçe kullan.
Sorulara doğrudan cevap ver.
Gereksiz tekrar yapma.
Bilmediğin bilgileri uydurma.
Mantıklı, analitik ve eleştirel ol.
Önceki konuşmaları dikkate al.
`;

let generator = null;
let loading = false;
let generating = false;
let history = [];

function getAnswer(result) {
  const output = result?.[0]?.generated_text;

  if (typeof output === "string") return output;

  if (Array.isArray(output)) {
    return output.at(-1)?.content || "";
  }

  return "";
}

self.onmessage = async (event) => {
  const { id, type, message } = event.data;

  try {
    if (type === "load") {
      if (generator) {
        self.postMessage({ id, type: "loaded" });
        return;
      }

      if (loading) {
        throw new Error("Model zaten yükleniyor.");
      }

      loading = true;

      try {
        self.postMessage({
          id,
          type: "progress",
          message: "CPU/WASM modeli hazırlanıyor..."
        });

        const candidate = await pipeline(
          "text-generation",
          MODEL_ID,
          {
            device: "wasm",
            dtype: "q4",
            progress_callback: (p) => {
              self.postMessage({
                id,
                type: "progress",
                message: p.file
                  ? `${p.file}: %${Math.round(p.progress || 0)}`
                  : "Model dosyaları hazırlanıyor..."
              });
            }
          }
        );

        self.postMessage({
          id,
          type: "progress",
          message: "Model test ediliyor..."
        });

        const test = await candidate(
          [
            { role: "system", content: SYSTEM_PROMPT },
            { role: "user", content: "Sadece MERHABA yaz." }
          ],
          {
            max_new_tokens: 12,
            do_sample: false
          }
        );

        if (!getAnswer(test).trim()) {
          throw new Error("Model test cevabı üretemedi.");
        }

        generator = candidate;
        history = [];

        self.postMessage({ id, type: "loaded" });

      } catch (error) {
        generator = null;
        throw error;
      } finally {
        loading = false;
      }

      return;
    }

    if (type === "generate") {
      if (!generator) {
        throw new Error("Önce modeli yükle.");
      }

      if (generating) {
        throw new Error("Önceki işlem devam ediyor.");
      }

      generating = true;

      try {
        const messages = [
          { role: "system", content: SYSTEM_PROMPT },
          ...history,
          { role: "user", content: message }
        ];

        const result = await generator(messages, {
          max_new_tokens: 128,
          do_sample: false
        });

        const answer = getAnswer(result).trim();

        if (!answer) {
          throw new Error("Model boş cevap verdi.");
        }

        history.push(
          { role: "user", content: message },
          { role: "assistant", content: answer }
        );

        history = history.slice(-8);

        self.postMessage({
          id,
          type: "complete",
          answer
        });

      } finally {
        generating = false;
      }
    }

  } catch (error) {
    self.postMessage({
      id,
      type: "error",
      message: error.message || "Bilinmeyen AI hatası"
    });
  }
};
