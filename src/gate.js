/* Trava de acesso: nada do app aparece antes de uma sessao autorizada. */
(function () {
  "use strict";

  var FB_KEY = "financas-casal-fb-v1";
  var overlay = document.getElementById("gateOverlay");
  var status = document.getElementById("syncStatus");
  if (!overlay || !status) return;

  var enter = document.getElementById("gateEnter");
  var note = overlay.querySelector(".gate-note");

  document.documentElement.classList.add("gate-on");

  function hasConfig() {
    try {
      var raw = localStorage.getItem(FB_KEY);
      if (!raw) return false;
      var c = JSON.parse(raw);
      return !!(c && c.apiKey && c.projectId && c.appId);
    } catch (e) { return false; }
  }

  function unlock() {
    if (overlay.hidden) return;
    overlay.hidden = true;
    overlay.setAttribute("aria-hidden", "true");
    document.documentElement.classList.remove("gate-on");
  }

  function check() {
    if (status.classList.contains("ok")) unlock();
  }

  if (hasConfig()) {
    if (enter) enter.textContent = "Entrar e sincronizar";
    if (note) note.textContent = "Este aparelho já está configurado. Toque para entrar com a conta autorizada.";
  } else {
    if (enter) enter.textContent = "Entrar";
    if (note) note.textContent = "Primeiro acesso neste aparelho: cole a configuração do Firebase na tela de ajustes.";
  }

  if (window.MutationObserver) {
    new MutationObserver(check).observe(status, { attributes: true, attributeFilter: ["class"] });
  } else {
    setInterval(check, 1000);
  }
  check();

  if (enter) {
    enter.addEventListener("click", function () {
      var settings = document.getElementById("btnSettings");
      if (settings) { settings.click(); return; }
      if (note) note.textContent = "Não foi possível abrir os ajustes. Recarregue a página.";
    });
    try { enter.focus(); } catch (e) {}
  }
})();