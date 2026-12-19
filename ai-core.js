
let worker = null;
let requestId = 0;
let loading = false;
let ready = false;
let generating = false;
let engine = "none";

const pending = new Map();

function getWorker() {
  if (worker) return worker;

  worker = new Worker("./ai-worker.js?v=15", {
    type: "module"
  });

  worker.onmessage = (event) => {
    const data = event.data;
    const task = pending.get(data.id);

    if (!task) return;

    if (data.type === "progress") {
      task.onProgress?.(data.message);
      return;
    }

    pending.delete(data.id);

    if (data.type === "loaded") {
      ready = true;
      engine = data.engine || "unknown";
      task.resolve(true);

    } else if (data.type === "complete") {
      task.resolve(data.answer);

    } else if (data.type === "error") {
      task.reject(new Error(data.message));
    }
  };

  worker.onerror = (event) => {
    const error = new Error(
      event.message || "AI Worker başlatılamadı."
    );

    for (const task of pending.values()) {
      task.reject(error);
    }

    pending.clear();

    worker = null;
    ready = false;
    loading = false;
    generating = false;
    engine = "none";
  };

  return worker;
}

function sendRequest(type, payload = {}, onProgress = null) {
  const id = ++requestId;

  return new Promise((resolve, reject) => {
    pending.set(id, {
      resolve,
      reject,
      onProgress
    });

    try {
      getWorker().postMessage({
        id,
        type,
        ...payload
      });

    } catch (error) {
      pending.delete(id);
      reject(error);
    }
  });
}

async function loadModel(onProgress = () => {}) {
  if (ready) return true;

  if (loading) {
    throw new Error("Model zaten yükleniyor.");
  }

  loading = true;

  try {
    await sendRequest("load", {}, onProgress);
    return true;

  } finally {
    loading = false;
  }
}

async function generateReply(message, memories = []) {
  if (!ready) {
    throw new Error("Önce AI modelini yükle.");
  }

  if (generating) {
    throw new Error("Önceki cevap hazırlanıyor.");
  }

  generating = true;

  try {
    return await sendRequest("generate", {
      message,
      memories
    });

  } finally {
    generating = false;
  }
}

function resetConversation() {
  if (!ready) {
    return Promise.resolve(true);
  }

  return sendRequest("reset");
}

window.JarvisAI = {
  loadModel,
  generateReply,
  resetConversation,

  isReady: () => ready,
  isLoading: () => loading,
  isGenerating: () => generating,
  getEngine: () => engine
};
