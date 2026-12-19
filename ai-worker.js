
import { pipeline, env } from
  "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4";

env.useBrowserCache = true;
env.cacheKey = "jarvis-ai-core-v7";

// WebGPU kapalı. Tek iş parçacıklı CPU/WASM.
env.backends.onnx.wasm.numThreads = 1;
env.backends.onnx.wasm.proxy = false;

const MODEL_ID = "onnx-community/Qwen3-0.6B-ONNX";

const SYSTEM_PROMPT = `
Sen JARVIS'sin. Türkçe konuşan, analitik ve güvenilir
bir kişisel yapay zekâ asistanısın.

- Doğal ve doğru Türkçe kullan.
- Sorulan soruya doğrudan cevap ver.
- Gereksiz tekrar yapma.
- Basit sorulara kısa cevap ver.
- Karmaşık konuları anlaşılır açıkla.
- Bilmediğin bilgileri uydurma.
- Emin olmadığında bunu belirt.
- Kullanıcı yanlış düşünüyorsa gerekçesiyle düzelt.
- Önceki konuşmaları yalnızca ilgiliyse kullan.
`;

let generator = null;
let loading = false;
let generating = false;
let engine = "none";
let history = [];

const MAX_HISTORY_MESSAGES = 4;
const MAX_MEMORY_CHARS = 800;
const MAX_OUTPUT_TOKENS = 96;

function getAnswer(result) {
  const output = result?.[0]?.generated_text;

  if (typeof output === "string") return output.trim();

  if (Array.isArray(output)) {
    const last = output.at(-1);

    if (typeof last === "string") return last.trim();

    return String(last?.content || "").trim();
  }

  return "";
}

function cleanText(value, maxLength) {
  return String(value || "")
    .replace(/\u0000/g, "")
    .slice(0, maxLength)
    .trim();
}

async function testCandidate(candidate) {
  const result = await candidate(
    [
      { role: "system", content: SYSTEM_PROMPT },
      {
        role: "user",
        content: "Türkiye'nin başkenti neresidir? Kısa cevap ver."
      }
    ],
    {
      max_new_tokens: 20,
      do_sample: false,
      tokenizer_encode_kwargs: {
        enable_thinking: false
      }
    }
  );

  if (!getAnswer(result)) {
    throw new Error("Model test cevabı üretemedi.");
  }
}

async function createGenerator(onProgress) {
  onProgress("CPU/WASM motoru hazırlanıyor...");

  let candidate = null;

  try {
    candidate = await pipeline(
      "text-generation",
      MODEL_ID,
      {
        device: "wasm",
        dtype: "q4",

        progress_callback: (progress) => {
          if (progress.file) {
            const percent = Math.round(progress.progress || 0);

            onProgress(
              `CPU/WASM · ${progress.file}: %${percent}`
            );
          } else {
            onProgress("CPU/WASM modeli hazırlanıyor...");
          }
        }
      }
    );

    onProgress("CPU modeli kısa testten geçiriliyor...");

    await testCandidate(candidate);

    engine = "CPU (WASM)";

    return candidate;

  } catch (error) {
    try {
      await candidate?.dispose?.();
    } catch {}

    throw new Error(
      "CPU/WASM yükleme hatası: " +
      (error?.message || String(error))
    );
  }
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
        self.postMessage({
          id,
          type: "loaded",
          engine
        });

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
          message: "JARVIS CPU çekirdeği başlatılıyor..."
        });

        generator = await createGenerator((message) => {
          self.postMessage({
            id,
            type: "progress",
            message
          });
        });

        history = [];

        self.postMessage({
          id,
          type: "loaded",
          engine
        });

      } catch (error) {
        generator = null;
        engine = "none";
        throw error;

      } finally {
        loading = false;
      }

      return;
    }

    if (type === "reset") {
      history = [];

      self.postMessage({
        id,
        type: "complete",
        answer: "Konuşma geçmişi sıfırlandı."
      });

      return;
    }

    if (type === "generate") {
      if (!generator) {
        throw new Error("Önce modeli yükle.");
      }

      if (generating) {
        throw new Error("Önceki cevap hazırlanıyor.");
      }

      generating = true;

      try {
        const safeMessage = cleanText(message, 1000);

        if (!safeMessage) {
          throw new Error("Mesaj boş olamaz.");
        }

        const memoryText = Array.isArray(memories)
          ? memories
              .map((item) => cleanText(item.text, 200))
              .filter(Boolean)
              .join("\n")
              .slice(0, MAX_MEMORY_CHARS)
          : "";

        const memoryPrompt = memoryText
          ? "\n\nKULLANICI HAFIZASI:\n" +
            memoryText +
            "\nYalnızca ilgili olduğunda kullan."
          : "";

        const messages = [
          {
            role: "system",
            content: SYSTEM_PROMPT + memoryPrompt
          },
          ...history,
          {
            role: "user",
            content: safeMessage
          }
        ];

        const result = await generator(messages, {
          max_new_tokens: MAX_OUTPUT_TOKENS,
          do_sample: false,
          repetition_penalty: 1.08,
          no_repeat_ngram_size: 3,

          tokenizer_encode_kwargs: {
            enable_thinking: false
          }
        });

        const answer = getAnswer(result);

        if (!answer) {
          throw new Error("Model boş cevap üretti.");
        }

        history.push(
          {
            role: "user",
            content: safeMessage
          },
          {
            role: "assistant",
            content: answer
          }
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
      message: error?.message || "Bilinmeyen AI hatası"
    });
  }
};
