/**
 * Bettet den Video.Taxi Hilfe-Chat als iframe ein.
 * Die Seite, die das Script lädt, bekommt kein ElevenLabs-Widget-Chrome.
 *
 * <script src="https://<host>/embed.js"></script>
 */
(function () {
  if (window.__vtHelpChatLoaded) return;
  window.__vtHelpChatLoaded = true;

  var script = document.currentScript;
  if (!script) {
    var found = document.querySelectorAll("script[src*='embed.js']");
    script = found[found.length - 1] || null;
  }
  if (!script || !script.src) return;

  var origin = new URL(script.src, window.location.href).origin;
  var iframe = document.createElement("iframe");
  iframe.src = origin + "/embed.html";
  iframe.title = "Video.Taxi Hilfe-Chat";
  iframe.setAttribute("data-vt-help-chat", "");
  var base =
    "position:fixed;border:0;z-index:2147483000;background:transparent;color-scheme:light;overflow:hidden;";
  iframe.style.cssText = base + "width:128px;height:48px;right:16px;bottom:16px;border-radius:4px;";

  function layout(open) {
    var mobile = window.matchMedia("(max-width: 640px)").matches;
    if (open && mobile) {
      iframe.style.top = "0";
      iframe.style.left = "0";
      iframe.style.right = "0";
      iframe.style.bottom = "0";
      iframe.style.width = "100%";
      iframe.style.height = "100%";
      iframe.style.border = "0";
      iframe.style.borderRadius = "0";
      iframe.style.boxShadow = "none";
      return;
    }
    iframe.style.top = "auto";
    iframe.style.left = "auto";
    iframe.style.right = "16px";
    iframe.style.bottom = "16px";
    iframe.style.borderRadius = "4px";
    if (open) {
      var height = Math.min(640, Math.max(320, window.innerHeight - 32));
      var width = Math.min(400, Math.max(280, window.innerWidth - 32));
      iframe.style.width = width + "px";
      iframe.style.height = height + "px";
      iframe.style.border = "1px solid #EF9300";
      iframe.style.boxShadow = "0 18px 48px rgba(15, 53, 84, 0.18)";
    } else {
      iframe.style.width = "128px";
      iframe.style.height = "48px";
      iframe.style.border = "0";
      iframe.style.boxShadow = "0 10px 24px rgba(137, 84, 0, 0.28)";
    }
  }

  var open = false;
  window.addEventListener("message", function (event) {
    if (event.origin !== origin || event.source !== iframe.contentWindow) return;
    var data = event.data;
    if (!data || data.source !== "vt-help-chat" || data.type !== "state") return;
    open = Boolean(data.open);
    layout(open);
  });
  window.addEventListener("resize", function () {
    layout(open);
  });

  function mount() {
    document.body.appendChild(iframe);
  }
  if (document.body) mount();
  else document.addEventListener("DOMContentLoaded", mount, { once: true });
})();
