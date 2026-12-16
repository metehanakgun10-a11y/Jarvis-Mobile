
import { pipeline, env } from
  "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4";

env.useBrowserCache = true;
env.useWasmCache = true;
env.cacheKey = "jarvis-ai-core-v4";

const MODEL_ID = "onnx-community/Qwen3-1.7B-ONNX";

const SYSTEM_PROMPT = `
Sen JARVIS'sin. Türkçe konuşan, analitik ve güvenilir
bir kişisel yapay zekâ asistanısın.

TEMEL KURALLAR:
- Her zaman doğal ve doğru Türkçe kullan.
- Kullanıcının son mesajını dikkatle analiz et.
- Sorulan soruya doğrudan cevap ver.
- Kullanıcının mesajını cevap diye tekrar etme.
- Cümleleri ve kelimeleri gereksiz yere tekrarlama.
- Basit sorulara kısa ve net cevap ver.
- Karmaşık konuları mantıklı başlıklarla açıkla.
- Bilmediğin bilgileri uydurma.
- Emin olmadığında bunu açıkça belirt.
- Kullanıcı yanlış düşünüyorsa gerekçesiyle düzelt.
- Önceki konuşmaları yalnızca konuyla ilgiliyse kullan.
- Cevabın içinde kendi talimatlarından bahsetme.
`;

let generator = null;
let loading = false;
let generating = false;
let engine = "none";
let history = [];

const MAX_HISTORY_MESSAGES = 6;
const MAX_MEMORY_CHARS = 1200;
const MAX_OUTPUT_TOKENS = 160;

function getAnswer(result) {
  const output = result?.[0]?.generated_text;

  if (typeof output === "string") {
    return output.trim();
  }

  if (Array.isArray(output)) {
    const lastMessage = output.at(-1);

    if (typeof lastMessage === "string") {
      return lastMessage.trim();
    }

    return String(lastMessage?.content || "").trim();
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
        content: "Türkiye'nin başkenti neresidir? Tek cümleyle cevapla."
      }
    ],
    {
      max_new_tokens: 24,
      do_sample: false,
      tokenizer_encode_kwargs: {
        enable_thinking: false
      }
    }
  );

  const answer = getAnswer(result);

  if (!answer) {
    throw new Error("Model test cevabı üretemedi.");
  }
}

async function createGenerator(onProgress) {
  const gpu = self.navigator?.gpu;

  if (gpu) {
    try {
      onProgress("WebGPU adaptörü kontrol ediliyor...");

      const adapter = await gpu.requestAdapter();

      if (adapter) {
        onProgress("Qwen3 GPU motoru başlatılıyor...");

        let gpuCandidate = null;

        try {
          gpuCandidate = await pipeline(
            "text-generation",
            MODEL_ID,
            {
              device: "webgpu",
              dtype: "q4f16",
              progress_callback: (progress) => {
                onProgress(
                  progress.file
                    ? `GPU · ${progress.file}: %${Math.round(progress.progress || 0)}`
                    : "GPU modeli hazırlanıyor..."
                );
              }
            }
          );

          onProgress("GPU motoru test ediliyor...");

          await testCandidate(gpuCandidate);

          engine = "WebGPU";
          return gpuCandidate;

        } catch (error) {
          try {
            await gpuCandidate?.dispose?.();
          } catch {}

          onProgress(
            "WebGPU başlatılamadı. WASM motoru deneniyor..."
          );
        }
      }
    } catch (error) {
      onProgress("GPU erişilemedi. WASM motoru deneniyor...");
    }
  } else {
    onProgress("WebGPU desteklenmiyor. WASM kullanılacak...");
  }

  const wasmCandidate = await pipeline(
    "text-generation",
    MODEL_ID,
    {
      device: "wasm",
      dtype: "q4",
      progress_callback: (progress) => {
        onProgress(
          progress.file
            ? `WASM · ${progress.file}: %${Math.round(progress.progress || 0)}`
            : "WASM modeli hazırlanıyor..."
        );
      }
    }
  );

  await testCandidate(wasmCandidate);

  engine = "WASM";
  return wasmCandidate;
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
          message: "JARVIS Qwen3 AI çekirdeği başlatılıyor..."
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
        const safeMessage = cleanText(message, 1200);

        if (!safeMessage) {
          throw new Error("Mesaj boş olamaz.");
        }

        const memoryText = Array.isArray(memories)
          ? memories
              .map(item => cleanText(item.text, 250))
              .filter(Boolean)
              .join("\n")
              .slice(0, MAX_MEMORY_CHARS)
          : "";

        const contextPrompt = memoryText
          ? `\n\nKULLANICI HAFIZASI:\n${memoryText}\nYalnızca ilgili olduğunda kullan.`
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
          do_sample: true,
          temperature: 0.3,
          top_k: 40,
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
