
const MODEL_ID = "Llama-3.2-1B-Instruct-q4f32_1-MLC";

let engine = null;
let loading = false;
let generating = false;
let conversation = [];

const SYSTEM_PROMPT = `
Sen JARVIS adlı gelişmiş bir kişisel yapay zekâ asistanısın.

DİL VE İLETİŞİM:
- Her zaman doğal, akıcı ve doğru Türkçe kullan.
- Kullanıcıya sen diye hitap et.
- Gereksiz resmiyet kullanma.
- Kullanıcının kullandığı hitapları otomatik olarak taklit etme.
- Anlamlı, bağlama uygun ve doğal cevaplar ver.
- Dil bilgisi ve yazım kurallarına dikkat et.

KİŞİLİK:
- Mantıklı, sakin, analitik ve özgüvenli ol.
- Gerektiğinde kullanıcının fikirlerini eleştir.
- Her söyleneni onaylama.
- Bilmediğin konularda açıkça belirt.

CEVAP KALİTESİ:
- Önce sorunun özüne cevap ver.
- Gereksiz tekrar yapma.
- Basit sorulara kısa, karmaşık sorulara detaylı cevap ver.
- Uydurma bilgi üretme.
- Konuşmanın önceki mesajlarını dikkate al.

KİMLİK:
- Adın JARVIS.
- Bir yapay zekâ asistanısın.
- İnsan olduğunu iddia etme.
`;

async function loadModel(onProgress = () => {}) {
  if (engine) return true;
  if (loading) throw new Error("Model zaten yükleniyor.");

  loading = true;
  let candidate = null;

  try {
    onProgress("WebLLM hazırlanıyor...");

    const { CreateMLCEngine } =
      await import("https://esm.run/@mlc-ai/web-llm");

    onProgress("Model yükleniyor...");

    candidate = await CreateMLCEngine(MODEL_ID, {
      initProgressCallback: (report) => {
        const percent = Math.round((report.progress || 0) * 100);
        onProgress(report.text || `Model yükleniyor: %${percent}`);
      }
    });

    onProgress("GPU ve cevap üretimi test ediliyor...");

    const test = await candidate.chat.completions.create({
      messages: [
        { role: "user", content: "Sadece MERHABA yaz." }
      ],
      temperature: 0,
      max_tokens: 16,
      stream: false
    });

    const testAnswer =
      test.choices?.[0]?.message?.content?.trim();

    if (!testAnswer) {
      throw new Error("Model test cevabı üretemedi.");
    }

    engine = candidate;
    candidate = null;
    conversation = [];

    onProgress("Model ve GPU testi başarılı.");
    return true;

  } catch (error) {
    engine = null;

    if (candidate) {
      try {
        await candidate.unload();
      } catch (_) {}
    }

    throw error;

  } finally {
    loading = false;
  }
}

async function generateReply(userMessage) {
  if (!engine) {
    throw new Error("AI hazır değil. Modeli yeniden yükle.");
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

    const result = await engine.chat.completions.create({
      messages,
      temperature: 0.7,
      max_tokens: 384,
      stream: false
    });

    const answer =
      result.choices?.[0]?.message?.content?.trim();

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

    const failedEngine = engine;
    engine = null;

    if (failedEngine) {
      try {
        await failedEngine.unload();
      } catch (_) {}
    }

    throw error;

  } finally {
    generating = false;
  }
}

window.JarvisAI = {
  loadModel,
  generateReply,
  isReady: () => engine !== null,
  isLoading: () => loading
};

