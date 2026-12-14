# JARVIS Mobile 0.1 — PWA

Android için yüklenebilir, mobil öncelikli ilk prototip.

## Özellikler
- Mobil PWA arayüzü ve ana ekrana yükleme
- Yazılı komutlar
- Tarayıcı destekliyorsa Türkçe ses tanıma
- Türkçe sesli yanıt (SpeechSynthesis)
- Saat ve tarih komutları
- Cihaz içi localStorage hafızası
- Service Worker ile temel çevrimdışı arayüz önbelleği

## Çalıştırma / yayınlama
PWA özellikleri (service worker, mikrofon erişimi ve yükleme) için HTTPS gerekir. Dosyaları HTTPS destekleyen bir statik barındırma servisine yükle. Örneğin GitHub Pages kullanılabilir. Yerel testte `localhost` güvenli bağlam kabul edilir.

Python ile yerel test:
```bash
python -m http.server 8080
```
Aynı telefonda test etmek için bilgisayarın IP adresinden HTTP kullanmak mikrofon ve service worker özelliklerini sağlamayabilir. HTTPS barındırma önerilir.

## Android'e yükleme
1. HTTPS adresini Android Chrome'da aç.
2. Menüden "Ana ekrana ekle" veya "Uygulamayı yükle" seçeneğini kullan.
3. Ana ekrandaki JARVIS simgesinden aç.

## Ses özellikleri hakkında
Web Speech Recognition desteği tarayıcıya göre değişir. Bazı tarayıcılarda ses tanıma uzaktaki bir hizmeti kullanabilir ve çevrimdışı çalışmayabilir. SpeechSynthesis sesli yanıtı cihazdaki mevcut Türkçe seslere bağlıdır. Sesli özellikler desteklenmezse yazılı sohbet çalışmaya devam eder.

## Hafıza ve gizlilik
Hafıza localStorage içinde bu tarayıcı/cihaz profilinde tutulur. Tarayıcı verileri silinirse kayıtlar kaybolabilir. Bu sürümde senkronizasyon veya şifreli yedekleme yoktur.

## Yapay zekâ sınırı
Bu sürüm genel amaçlı LLM içermez. Saat, tarih ve hafıza gibi yerel komutları çalıştıran ilk ürün prototipidir. Sonraki sürümde Android cihazlarda WebGPU/WebAssembly destekli yerel model ve isteğe bağlı bulut sağlayıcı adaptörü değerlendirilecektir. Ücretsiz bulut erişiminin garantili olmadığı ve sağlayıcı limitlerine tabi olacağı unutulmamalıdır.

## Güvenlik
Bu PWA cihaz ayarlarına erişmez, arka planda gizli dinleme yapmaz, rastgele kod/komut çalıştırmaz. Mikrofon yalnızca kullanıcı düğmeye bastığında başlatılır.
