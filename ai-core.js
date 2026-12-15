
const MODEL_ID = "onnx-community/Qwen2.5-0.5B-Instruct";

let generator = null;
let loading = false;
let generating = false;
let conversation = [];

const SYSTEM_PROMPT = `
Sen JARVIS adlı gelişmiş bir kişisel yapay zekâ asistanısın.

DİL VE İLETİŞİM:
- Her zaman doğal, akıcı ve doğru Türkçe kullan.
- Kullanıcıya sen diye hitap et.
- Gereksiz resmiyet kullanma.
- Kullanıcının hitaplarını otomatik taklit etme.
- Anlamlı ve bağlama uygun cevaplar ver.

KİŞİLİK:
- Mantıklı, sakin, analitik ve özgüvenli ol.
- Gerektiğinde kullanıcının fikirlerini eleştir.
- Her söyleneni onaylama.
- Bilmediğin konularda bunu açıkça belirt.

CEVAP KALİTESİ:
- Önce sorunun özüne cevap ver.
- Gereksiz tekrar yapma.
- Basit sorulara kısa, karmaşık sorulara detaylı cevap ver.
- Bilgi uydurma.
- Önceki mesajları dikkate al.

KİMLİK:
- Adın JARVIS.
- Bir yapay zekâ asistanısın.
- İnsan olduğunu iddia etme.
`;

function getGeneratedText(result) {
  const output = result?.[0]?.generated_text;

  if (typeof output === "string") return output;

  if (Array.isArray(output)) {
    return output.at(-1)?.content || "";
  }

  return "";
}

async function loadModel(onProgress = () => {}) {
  if (generator) return true;
  if (loading) throw new Error("Model zaten yükleniyor.");

  loading = true;

  try {
    onProgress("Transformers.js hazırlanıyor...");

    const { pipeline, env } = await import(
  "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4"
);

env.useBrowserCache = true;
env.useWasmCache = true;
env.cacheKey = "jarvis-transformers-v1";

if (navigator.storage?.persist) {
  await navigator.storage.persist();
}

    onProgress("CPU/WASM modeli indiriliyor. İlk yükleme uzun sürebilir...");

    const candidate = await pipeline(
      "text-generation",
      MODEL_ID,
      {
        device: "wasm",
        dtype: "q4",
        progress_callback: (progress) => {
          const percent = Math.round((progress.progress || 0) * 100);
          onProgress(
            progress.file
              ? `${progress.file}: %${percent}`
              : "Model dosyaları hazırlanıyor..."
          );
        }
      }
    );

    onProgress("Model cevap üretimiyle test ediliyor...");

    const test = await candidate(
      [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: "Sadece MERHABA yaz." }
      ],
      {
        max_new_tokens: 16,
        do_sample: false
      }
    );

    const answer = getGeneratedText(test).trim();

    if (!answer) {
      throw new Error("Model test cevabı üretemedi.");
    }

    generator = candidate;
    conversation = [];

    onProgress("CPU/WASM modeli başarıyla hazır.");
    return true;

  } catch (error) {
    generator = null;
    throw error;

  } finally {
    loading = false;
  }
}

async function generateReply(userMessage) {
  if (!generator) {
    throw new Error("AI hazır değil. Önce modeli yükle.");
  }

  if (generating) {
    throw new Error("Önceki cevap henüz hazırlanıyor.");
  }

  generating = true;

  conversation.push({
    role: "user",
    content: userMessage
  });

  try {
    const messages = [
      { role: "system", content: SYSTEM_PROMPT },
      ...conversation.slice(-10)
    ];

    const result = await generator(messages, {
      max_new_tokens: 256,
      do_sample: true,
      temperature: 0.7,
      repetition_penalty: 1.1
    });

    const answer = getGeneratedText(result).trim();

    if (!answer) {
      throw new Error("Model boş cevap verdi.");
    }

    conversation.push({
      role: "assistant",
      content: answer
    });

    return answer;

  } catch (error) {
    conversation.pop();
    throw error;

  } finally {
    generating = false;
  }
}

window.JarvisAI = {
  loadModel,
  generateReply,
  isReady: () => generator !== null,
  isLoading: () => loading
};
