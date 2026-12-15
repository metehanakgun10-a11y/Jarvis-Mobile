
import { pipeline, env, TextStreamer } from
  "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4";

env.useBrowserCache = true;
env.useWasmCache = true;
env.cacheKey = "jarvis-transformers-v1";

const MODEL_ID = "onnx-community/Qwen2.5-0.5B-Instruct";

const SYSTEM_PROMPT = `
Sen JARVIS adlı Türkçe kişisel yapay zekâ asistanısın.
Doğal, akıcı ve anlaşılır Türkçe kullan.
Kullanıcıya sen diye hitap et.
Sorulara doğrudan cevap ver.
Gereksiz tekrar yapma.
Bilmediğin bilgileri uydurma.
Mantıklı, analitik ve eleştirel ol.
Kullanıcının her fikrini otomatik onaylama.
Önceki konuşmaları dikkate al.
`;

let generator = null;
let loading = false;
let generating = false;
let history = [];

self.onmessage = async (event) => {
  const { id, type, message } = event.data;

  try {
    if (type === "load") {
      if (generator) {
        self.postMessage({ id, type: "loaded" });
        return;
      }

      if (loading) throw new Error("Model zaten yükleniyor.");

      loading = true;

      try {
        self.postMessage({
          id,
          type: "progress",
          message: "Model hazırlanıyor..."
        });

        generator = await pipeline(
          "text-generation",
          MODEL_ID,
          {
            dtype: "q4",
            progress_callback: (p) => {
              self.postMessage({
                id,
                type: "progress",
                message: p.file
                  ? `${p.file} yükleniyor: %${Math.round(p.progress || 0)}`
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

        const test = await generator(
          [
            { role: "system", content: SYSTEM_PROMPT },
            { role: "user", content: "Sadece MERHABA yaz." }
          ],
          {
            max_new_tokens: 12,
            do_sample: false
          }
        );

        if (!test?.[0]?.generated_text) {
          throw new Error("Model test cevabı üretemedi.");
        }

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
      if (!generator) throw new Error("Önce modeli yükle.");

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

        const streamer = new TextStreamer(generator.tokenizer, {
          skip_prompt: true,
          skip_special_tokens: true,
          callback_function: (token) => {
            self.postMessage({
              id,
              type: "token",
              token
            });
          }
        });

        const result = await generator(messages, {
          max_new_tokens: 128,
          do_sample: false,
          streamer
        });

        const output = result?.[0]?.generated_text;
        const answer = Array.isArray(output)
          ? output.at(-1)?.content || ""
          : output || "";

        if (!answer.trim()) {
          throw new Error("Model boş cevap üretti.");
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
