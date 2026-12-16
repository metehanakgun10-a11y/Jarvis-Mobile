
import { pipeline, env } from
  "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4";

env.useBrowserCache = true;
env.useWasmCache = true;
env.cacheKey = "jarvis-ai-core-v2";

const MODEL_ID = "onnx-community/Qwen2.5-0.5B-Instruct";

const SYSTEM_PROMPT = `
Sen JARVIS'sin. Türkçe konuşan, analitik ve güvenilir
bir kişisel yapay zekâ asistanısın.

TEMEL KURALLAR:
- Kullanıcının mesajını dikkatle analiz et.
- Önceki konuşmaları ve verilen hafıza bilgilerini dikkate al.
- Doğal, akıcı ve doğru Türkçe kullan.
- Sorulara doğrudan cevap ver.
- Gereksiz uzun açıklamalardan kaçın.
- Kullanıcı yanlış düşünüyorsa bunu nazikçe belirt.
- Bilmediğin bilgileri uydurma.
- Emin olmadığın konularda belirsizliği açıkla.
- Kullanıcı bir işlem istediğinde adımları sırayla açıkla.
- Kendini başka bir yapay zekâ veya insan olarak tanıtma.
`;

let generator = null;
let loading = false;
let generating = false;
let history = [];

const MAX_HISTORY_MESSAGES = 8;
const MAX_MEMORY_CHARS = 1800;
const MAX_OUTPUT_TOKENS = 160;

function getAnswer(result) {
  const output = result?.[0]?.generated_text;

  if (typeof output === "string") {
    return output;
  }

  if (Array.isArray(output)) {
    return output.at(-1)?.content || "";
  }

  return "";
}

function cleanText(value, maxLength) {
  return String(value || "")
    .replace(/\u0000/g, "")
    .slice(0, maxLength)
    .trim();
}

self.onmessage = async (event) => {
  const {
    id,
    type,
    message,
    memories
  } = event.data;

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
          message: "JARVIS AI çekirdeği başlatılıyor..."
        });

        const candidate = await pipeline(
          "text-generation",
          MODEL_ID,
          {
            device: "wasm",
            dtype: "q4",
            progress_callback: (progress) => {
              self.postMessage({
                id,
                type: "progress",
                message: progress.file
                  ? `${progress.file}: %${Math.round(progress.progress || 0)}`
                  : "Model hazırlanıyor..."
              });
            }
          }
        );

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

    if (type === "reset") {
      history = [];
      self.postMessage({ id, type: "complete", answer: "Konuşma geçmişi sıfırlandı." });
      return;
    }

    if (type === "generate") {
      if (!generator) {
        throw new Error("Önce modeli yükle.");
      }

      if (generating) {
        throw new Error("Önceki cevap henüz hazırlanıyor.");
      }

      generating = true;

      try {
        const safeMessage = cleanText(message, 1500);

        if (!safeMessage) {
          throw new Error("Mesaj boş olamaz.");
        }

        const memoryText = Array.isArray(memories)
          ? memories
              .map(item => cleanText(item.text, 300))
              .filter(Boolean)
              .join("\n")
              .slice(0, MAX_MEMORY_CHARS)
          : "";

        const contextPrompt = memoryText
          ? `\n\nKULLANICI HAFIZASI:\n${memoryText}\nBu bilgileri yalnızca ilgili olduklarında kullan.`
          : "";

        const messages = [
          {
            role: "system",
            content: SYSTEM_PROMPT + contextPrompt
          },
          ...history,
          {
            role: "user",
            content: safeMessage
          }
        ];

        const result = await generator(messages, {
          max_new_tokens: MAX_OUTPUT_TOKENS,
          do_sample: false
        });

        const answer = getAnswer(result).trim();

        if (!answer) {
          throw new Error("Model boş cevap üretti.");
        }

        history.push(
          { role: "user", content: safeMessage },
          { role: "assistant", content: answer }
        );

        history = history.slice(-MAX_HISTORY_MESSAGES);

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
