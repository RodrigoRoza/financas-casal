/* Trava de acesso — nada do app aparece antes do login autorizado. */
(function () {
"use strict";

var overlay = document.getElementById("gateOverlay");
var enter = document.getElementById("gateEnter");
var status = document.getElementById("syncStatus");
if (!overlay || !status) return;

document.documentElement.classList.add("gate-on");

function unlock() {
  if (overlay.hidden) return;
  overlay.hidden = true;
  document.documentElement.classList.remove("gate-on");
}

function check() {
  if (status.classList.contains("ok")) unlock();
}

try {
  new MutationObserver(check).observe(status, { attributes: true, attributeFilter: ["class"] });
} catch (e) {
  setInterval(check, 1000);
}
check();

if (enter) {
  enter.addEventListener("click", function () {
    var btn = document.getElementById("btnSettings");
    if (btn) { btn.click(); return; }
    var note = overlay.querySelector(".gate-note");
    if (note) note.textContent = "Tela de ajustes nao encontrada.";
  });
}
})();