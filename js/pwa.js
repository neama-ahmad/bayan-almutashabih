/* PWA: تسجيل الـ Service Worker، زر التثبيت، إشعار التحديث، وحفظ نص المصحف للعمل دون إنترنت */
(() => {
  const $ = id => document.getElementById(id);
  const DATA_CACHE = "bayan-data-v1";
  const DATA_URLS = [
    "https://api.alquran.cloud/v1/quran/quran-simple-clean",
    "https://api.alquran.cloud/v1/quran/quran-uthmani"
  ];

  // ---- لون شريط الحالة يتبع الوضع الليلي/النهاري ----
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  const syncThemeColor = () => {
    if (themeMeta) themeMeta.content = document.body.classList.contains("dark") ? "#141310" : "#faf8f4";
  };
  syncThemeColor();
  new MutationObserver(syncThemeColor).observe(document.body, { attributes: true, attributeFilter: ["class"] });

  // ---- إشعار صغير أسفل الشاشة ----
  function toast(text, actionLabel, onAction) {
    document.querySelector(".pwa-toast")?.remove();
    const el = document.createElement("div");
    el.className = "pwa-toast";
    el.setAttribute("role", "status");
    el.innerHTML = `<span></span>`;
    el.firstChild.textContent = text;
    const close = document.createElement("button");
    close.textContent = actionLabel || "حسناً";
    close.onclick = () => { el.remove(); onAction && onAction(); };
    el.appendChild(close);
    document.body.appendChild(el);
    if (!onAction) setTimeout(() => el.remove(), 9000);
  }

  // ---- زر التثبيت ----
  const installBtn = $("installBtn");
  const isStandalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) ||
                (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  let deferredPrompt = null;

  if (installBtn && !isStandalone) {
    window.addEventListener("beforeinstallprompt", e => {
      e.preventDefault();
      deferredPrompt = e;
      installBtn.hidden = false;
    });
    if (isIOS) installBtn.hidden = false;       // سفاري لا يدعم نافذة التثبيت: نعرض الإرشاد

    installBtn.onclick = async () => {
      if (deferredPrompt) {
        deferredPrompt.prompt();
        await deferredPrompt.userChoice;
        deferredPrompt = null;
        installBtn.hidden = true;
      } else if (isIOS) {
        toast("للتثبيت: اضغط زر المشاركة في سفاري ثم اختر «إضافة إلى الشاشة الرئيسية».");
      }
    };
    window.addEventListener("appinstalled", () => { installBtn.hidden = true; deferredPrompt = null; });
  }

  // ---- حفظ نص المصحف في ذاكرة الجهاز ----
  async function warmData() {
    try {
      if (!("caches" in window) || !navigator.onLine) return;
      const cache = await caches.open(DATA_CACHE);
      for (const url of DATA_URLS) {
        if (await cache.match(url)) continue;
        const res = await fetch(url);
        if (res.ok) await cache.put(url, res);
      }
    } catch (_) { /* يُعاد المحاولة في الزيارة التالية */ }
    navigator.storage?.persist?.();              // يطلب عدم حذف البيانات تلقائياً
  }

  // ---- Service Worker + التحديثات ----
  if ("serviceWorker" in navigator) {
    const hadController = !!navigator.serviceWorker.controller;
    let reloading = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (!hadController || reloading) return;   // أول تثبيت لا يحتاج إعادة تحميل
      reloading = true;
      location.reload();
    });

    window.addEventListener("load", async () => {
      try {
        const reg = await navigator.serviceWorker.register("sw.js");
        const offerUpdate = worker =>
          toast("يتوفر إصدار جديد من التطبيق.", "تحديث", () => worker.postMessage("SKIP_WAITING"));
        if (reg.waiting && navigator.serviceWorker.controller) offerUpdate(reg.waiting);
        reg.addEventListener("updatefound", () => {
          const nw = reg.installing;
          nw?.addEventListener("statechange", () => {
            if (nw.state === "installed" && navigator.serviceWorker.controller) offerUpdate(nw);
          });
        });
        await navigator.serviceWorker.ready;
        warmData();
      } catch (err) {
        console.warn("SW registration failed:", err);
      }
    });
  }
})();
