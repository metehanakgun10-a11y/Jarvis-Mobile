
let worker = null;
let requestId = 0;
let loading = false;
let ready = false;

const pending = new Map();

function getWorker() {
  if (worker) return worker;

  worker = new Worker("./ai-worker.js", {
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
  };

  return worker;
}

function sendRequest(type, message = "", onProgress = null) {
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
        message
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
    await sendRequest("load", "", onProgress);
    return true;
  } finally {
    loading = false;
  }
}

async function generateReply(message) {
  if (!ready) {
    throw new Error("Önce AI modelini yükle.");
  }

  return await sendRequest("generate", message);
}

window.JarvisAI = {
  loadModel,
  generateReply,
  isReady: () => ready,
  isLoading: () => loading
};
