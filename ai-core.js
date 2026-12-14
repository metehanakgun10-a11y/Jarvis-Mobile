
const MODEL_ID = "Llama-3.2-1B-Instruct-q4f16_1-MLC";

let engine = null;
let loading = false;
let conversation = [];

const SYSTEM_PROMPT = `
Sen JARVIS adlı kişisel yapay zekâ asistanısın.
Kullanıcıyla Türkçe konuş.
Açık, mantıklı ve doğru cevaplar ver.
Bilmediğin bilgileri uydurma.
Gereksiz uzun cevaplardan kaçın.
Kullanıcının düşüncelerini gerektiğinde eleştirel değerlendir.
`;

async function loadModel(onProgress = () => {}) {
  if (engine) return true;
  if (loading) throw new Error("Model zaten yükleniyor.");

  loading = true;

  try {
    onProgress("WebLLM hazırlanıyor...");

    const { CreateMLCEngine } =
      await import("https://esm.run/@mlc-ai/web-llm");

    engine = await CreateMLCEngine(MODEL_ID, {
      initProgressCallback: (report) => {
        const percent = Math.round((report.progress || 0) * 100);
        onProgress(report.text || `Model yükleniyor: %${percent}`);
      }
    });

    conversation = [];
    onProgress("Yapay zekâ hazır.");
    return true;

  } catch (error) {
    engine = null;
    throw error;

  } finally {
    loading = false;
  }
}

async function generateReply(userMessage) {
  if (!engine) {
    throw new Error("Önce yapay zekâ modelini yüklemelisin.");
  }

  conversation.push({
    role: "user",
    content: userMessage
  });

  const messages = [
    { role: "system", content: SYSTEM_PROMPT },
    ...conversation.slice(-10)
  ];

  try {
    const result = await engine.chat.completions.create({
      messages,
      temperature: 0.7,
      max_tokens: 384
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
    throw error;
  }
}

window.JarvisAI = {
  loadModel,
  generateReply,
  isReady: () => engine !== null,
  isLoading: () => loading
};
