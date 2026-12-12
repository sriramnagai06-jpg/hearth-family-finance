(() => {
  let deferredPrompt = null;

  function updateNetworkStatus() {
    const badge = document.getElementById("network-status");
    if (!badge) return;
    const online = navigator.onLine;
    badge.textContent = online ? "Online" : "Offline";
    badge.classList.toggle("is-online", online);
    badge.classList.toggle("is-offline", !online);
    badge.title = online
      ? "Connected to the internet"
      : "Offline mode — using cached app & local data";
  }

  function updateInstallButton() {
    const btn = document.getElementById("install-app-btn");
    if (!btn) return;
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      window.navigator.standalone === true;

    if (isStandalone) {
      btn.hidden = true;
      return;
    }
    btn.hidden = !deferredPrompt;
  }

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredPrompt = event;
    updateInstallButton();
  });

  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    updateInstallButton();
  });

  window.addEventListener("online", updateNetworkStatus);
  window.addEventListener("offline", updateNetworkStatus);

  document.addEventListener("DOMContentLoaded", () => {
    updateNetworkStatus();
    updateInstallButton();

    const installBtn = document.getElementById("install-app-btn");
    if (installBtn) {
      installBtn.addEventListener("click", async () => {
        if (!deferredPrompt) return;
        deferredPrompt.prompt();
        await deferredPrompt.userChoice;
        deferredPrompt = null;
        updateInstallButton();
      });
    }

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("./service-worker.js", { scope: "./" })
        .catch((err) => {
          console.warn("Service worker registration failed:", err);
        });
    }
  });

  // Cloud Sync Scaffolding (Local-first; configure Supabase/Firebase anon public config to enable)
  window.HearthCloudSync = {
    provider: null,
    isConfigured() {
      return Boolean(window.HEARTH_CLOUD_CONFIG && window.HEARTH_CLOUD_CONFIG.url);
    },
    getStatus() {
      if (!this.isConfigured()) {
        return {
          enabled: false,
          mode: "local",
          message: "Local storage active. Configure public Supabase/Firebase settings to enable cloud sync."
        };
      }
      return {
        enabled: true,
        mode: "cloud",
        message: "Cloud sync configured."
      };
    }
  };
})();
