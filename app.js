const $ = (id) => document.getElementById(id);
const DB_KEY = "jarvis_mobile_memories_v1";
let voiceEnabled = true;
let recognition = null;
let toastTimer = null;

function showToast(message) {
  const el = $("toast");
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2400);
}
function setStatus(status, caption = "SİSTEM HAZIR") {
  $("systemStatus").textContent = status;
  $("coreCaption").textContent = caption;
}
function addMessage(text, role = "assistant") {
  const article = document.createElement("article");
  article.className = `message ${role}`;
  const header = document.createElement("div");
  header.className = "message-role";
  header.textContent = role === "user" ? "SEN" : "JARVIS";
  const p = document.createElement("p");
  p.textContent = text;
  article.append(header, p);
  $("chatLog").appendChild(article);
  $("chatLog").scrollTop = $("chatLog").scrollHeight;
}
function speak(text) {
  if (!voiceEnabled || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "tr-TR";
  utterance.rate = 1;
  window.speechSynthesis.speak(utterance);
}
function readMemories() {
  try {
    const data = JSON.parse(localStorage.getItem(DB_KEY) || "[]");
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}
function writeMemories(items) {
  localStorage.setItem(DB_KEY, JSON.stringify(items));
  renderMemories();
}
function renderMemories() {
  const items = readMemories();
  $("memoryCount").textContent = `${items.length} kayıt`;
  const list = $("memoryList");
  list.replaceChildren();
  if (!items.length) {
    const p = document.createElement("p");
    p.className = "empty-note";
    p.textContent = "Henüz kayıtlı not yok.";
    list.appendChild(p);
    return;
  }
  items.slice().reverse().forEach((item) => {
    const row = document.createElement("div");
    row.className = "memory-item";
    const content = document.createElement("span");
    content.textContent = item.text;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "Sil";
    remove.setAttribute("aria-label", "Hafıza kaydını sil");
    remove.onclick = () => writeMemories(readMemories().filter(x => x.id !== item.id));
    row.append(content, remove);
    list.appendChild(row);
  });
}
function localReply(raw) {
  const msg = raw.trim();
  const lower = msg.toLocaleLowerCase("tr-TR");
  if (/^(yardım|help|komutlar)$/.test(lower)) {
    return "Şu an kullanabileceğin komutlar:\n• Saat kaç?\n• Bugünün tarihi ne?\n• Hafızaya kaydet: ...\n• Hafızamı göster\n• Hafızamı temizle\n\nGenel amaçlı yapay zekâ bağlantısı henüz bu sürüme eklenmedi.";
  }
  if (lower.includes("saat kaç")) {
    return `Şu an saat ${new Intl.DateTimeFormat("tr-TR", {hour:"2-digit", minute:"2-digit"}).format(new Date())}.`;
  }
  if (lower.includes("tarih") || lower.includes("bugün günlerden")) {
    return `Bugünün tarihi ${new Intl.DateTimeFormat("tr-TR", {weekday:"long", day:"numeric", month:"long", year:"numeric"}).format(new Date())}.`;
  }
  if (lower.startsWith("hafızaya kaydet:")) {
    const text = msg.slice(msg.indexOf(":") + 1).trim();
    if (!text) return "Kaydetmem için iki noktadan sonra hatırlamamı istediğin bilgiyi yaz.";
    if (text.length > 300) return "Tek hafıza kaydı en fazla 300 karakter olabilir.";
    const items = readMemories();
    items.push({id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()), text, createdAt: new Date().toISOString()});
    writeMemories(items);
    return "Bilgiyi bu cihazın yerel hafızasına kaydettim.";
  }
  if (lower.includes("hafızamı göster") || lower.includes("ne hatırlıyorsun")) {
    const items = readMemories();
    return items.length ? "Kayıtlı notların:\n" + items.map((x,i)=>`${i+1}. ${x.text}`).join("\n") : "Henüz kayıtlı hafıza yok.";
  }
  if (lower.includes("hafızamı temizle")) {
    return "Güvenlik için tüm hafızayı otomatik silmiyorum. Kayıtları Hafıza bölümünden tek tek silebilirsin.";
  }
  return "Bu isteği anladığımı doğrulayacak bir yapay zekâ modeli henüz bağlı değil. Şimdilik saat, tarih ve hafıza komutlarını kullanabilirsin. Genel sohbet için sonraki sürümde yerel/bulut AI bağlantısı ekleyeceğiz.";
}
function handleMessage(message) {
  const text = message.trim();
  if (!text) return;
  addMessage(text, "user");
  setStatus("İŞLENİYOR", "KOMUT ANALİZ EDİLİYOR");
  const reply = localReply(text);
  window.setTimeout(() => {
    addMessage(reply, "assistant");
    speak(reply);
    setStatus("HAZIR", "SİSTEM BEKLEMEDE");
  }, 180);
}
$("composer").addEventListener("submit", (event) => {
  event.preventDefault();
  const input = $("messageInput");
  handleMessage(input.value);
  input.value = "";
  input.focus();
});
document.querySelectorAll("[data-command]").forEach(button => {
  button.addEventListener("click", () => handleMessage(button.dataset.command));
});
$("clearChat").addEventListener("click", () => {
  $("chatLog").replaceChildren();
  showToast("Sohbet ekranı temizlendi. Hafıza korunuyor.");
});
$("voiceToggle").addEventListener("click", () => {
  voiceEnabled = !voiceEnabled;
  $("voiceToggle").textContent = `Sesli yanıt: ${voiceEnabled ? "Açık" : "Kapalı"}`;
  if (!voiceEnabled && "speechSynthesis" in window) speechSynthesis.cancel();
});
$("memoryForm").addEventListener("submit", event => {
  event.preventDefault();
  const input = $("memoryInput");
  const text = input.value.trim();
  if (!text) return;
  const items = readMemories();
  items.push({id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()), text, createdAt: new Date().toISOString()});
  writeMemories(items);
  input.value = "";
  showToast("Hafıza kaydedildi.");
});
function initSpeech() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    $("voiceSupport").textContent = "Ses tanıma bu tarayıcıda desteklenmiyor";
    $("micButton").disabled = true;
    $("micButton").style.opacity = ".55";
    return;
  }
  recognition = new SpeechRecognition();
  recognition.lang = "tr-TR";
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;
  recognition.onstart = () => {
    $("micButton").classList.add("listening");
    setStatus("DİNLİYOR", "SENİ DİNLİYORUM");
    $("voiceSupport").textContent = "Dinleniyor...";
  };
  recognition.onresult = event => {
    const transcript = event.results[0][0].transcript;
    $("voiceSupport").textContent = `Algılandı: ${transcript}`;
    handleMessage(transcript);
  };
  recognition.onerror = event => {
    $("voiceSupport").textContent = `Mikrofon hatası: ${event.error}`;
    showToast("Mikrofon iznini ve tarayıcı desteğini kontrol et.");
  };
  recognition.onend = () => {
    $("micButton").classList.remove("listening");
    if ($("systemStatus").textContent === "DİNLİYOR") setStatus("HAZIR");
  };
}
$("micButton").addEventListener("click", () => {
  if (!recognition) return;
  try { recognition.start(); } catch { showToast("Ses tanıma zaten çalışıyor."); }
  
async function checkAIHardware() {
  if (!navigator.gpu) {
    setStatus("GPU DESTEKLENMİYOR", "YEREL AI TESTİ BAŞARISIZ");
    showToast("Tarayıcı WebGPU desteği sunmuyor.");
    return;
  }

  try {
    const adapter = await navigator.gpu.requestAdapter();

    if (!adapter) {
      setStatus("GPU BULUNAMADI", "DONANIM TESTİ BAŞARISIZ");
      showToast("WebGPU adaptörü bulunamadı.");
      return;
    }

    setStatus("GPU HAZIR", "YEREL AI İÇİN DONANIM UYGUN");
    showToast("WebGPU desteği bulundu. Model testine geçebiliriz.");
  } catch (error) {
    setStatus("GPU HATASI", "DONANIM TESTİ BAŞARISIZ");
    showToast("GPU başlatılamadı. Tarayıcı desteğini kontrol et.");
  }
}

checkAIHardware();

});
renderMemories();
initSpeech();
if ("serviceWorker" in navigator && location.protocol !== "file:") {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
}
if (!window.isSecureContext && location.hostname !== "localhost") {
  showToast("Mikrofon için HTTPS gerekir. GitHub Pages gibi HTTPS barındırma kullan.");
}
