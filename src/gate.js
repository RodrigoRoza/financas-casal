/* Trava de acesso.
   Abre quando o Firestore confirma acesso.
   Se a sessao nao for restaurada, permite abrir em MODO LOCAL no aparelho
   que ja tem dados salvos, sem acesso a nuvem. */
(function () {
  "use strict";

  var FB_KEY = "financas-casal-fb-v1";
  var DATA_KEY = "financas-casal-rb-v1";
  var LOCAL_KEY = "financas-casal-modo-local";

  var overlay = document.getElementById("gateOverlay");
  var status = document.getElementById("syncStatus");
  if (!overlay || !status) return;

  var enter = document.getElementById("gateEnter");
  var note = overlay.querySelector(".gate-note");
  var box = overlay.querySelector(".gate-box");
  var root = document.documentElement;

  root.classList.add("gate-on");

  function texto(t) { if (note) note.textContent = t; }

  function ler(k) {
    try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; }
  }

  function temConfig() {
    var c = ler(FB_KEY);
    return !!(c && c.apiKey && c.projectId && c.appId && c.coupleCode);
  }

  function temDadosLocais() {
    var d = ler(DATA_KEY);
    if (!d) return false;
    var n = (d.despesas || []).length + (d.compras || []).length + (d.objetivos || []).length;
    var sal = Number((d.salarios && d.salarios.rod) || 0) + Number((d.salarios && d.salarios.bre) || 0);
    return n > 0 || sal > 0;
  }

  function marcarLocal() { try { localStorage.setItem(LOCAL_KEY, "1"); } catch (e) {} }
  function sairLocal() { try { localStorage.removeItem(LOCAL_KEY); } catch (e) {} }

  function unlock() {
    if (overlay.hidden) return;
    overlay.hidden = true;
    overlay.setAttribute("aria-hidden", "true");
    root.classList.remove("gate-on");
  }

  function check() {
    if (status.classList.contains("ok")) { unlock(); sairLocal(); }
  }

  var temDados = temDadosLocais();
  var liberadoAntes = false;
  try { liberadoAntes = localStorage.getItem(LOCAL_KEY) === "1"; } catch (e) {}

  if (temDados && liberadoAntes) {
    unlock();
  } else if (temConfig()) {
    if (enter) enter.textContent = "Entrar e sincronizar";
    texto("Verificando esta sessão neste aparelho...");
  } else {
    if (enter) enter.textContent = "Entrar";
    texto("Primeiro acesso neste aparelho: cole a configuração do Firebase na tela de ajustes.");
  }

  if (window.MutationObserver) {
    new MutationObserver(check).observe(status, { attributes: true, attributeFilter: ["class"] });
  } else {
    setInterval(check, 800);
  }
  check();

  if (enter) {
    enter.addEventListener("click", function () {
      var settings = document.getElementById("btnSettings");
      if (settings) { settings.click(); return; }
      texto("Não foi possível abrir os ajustes. Recarregue a página.");
    });
    try { enter.focus(); } catch (e) {}
  }

  if (temDados && !overlay.hidden) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn secondary gate-cta";
    btn.style.marginTop = "10px";
    btn.textContent = "Usar os dados deste aparelho";
    btn.addEventListener("click", function () { marcarLocal(); unlock(); });
    if (box) box.appendChild(btn);
    texto("Sem sincronização: a sessão não foi restaurada. Você pode entrar com a conta ou abrir os dados salvos aqui.");
  }
})();