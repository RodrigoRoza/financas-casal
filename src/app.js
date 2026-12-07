import { fmtBRL, fmtPct, r2, uid, KEY, defaults, calc } from "./core.js";
import { connect as fbConnect, push as fbPush, disconnect as fbDisconnect, resume as fbResume } from "./firebase.js";

(function () {
"use strict";

var $ = function (id) { return document.getElementById(id); };
var el = function (tag, cls, text) {
var n = document.createElement(tag);
if (cls) n.className = cls;
if (text != null) n.textContent = text;
return n;
};

var bind = function (id, fn) { var n = $(id); if (n) n.addEventListener("click", fn); };
var val = function (id) { var n = $(id); return n ? String(n.value || "").trim() : ""; };
var setVal = function (id, v) { var n = $(id); if (n) n.value = v; };
var state = null;
var load = function () {
try {
var raw = localStorage.getItem(KEY);
if (raw) return JSON.parse(raw);
} catch (e) {}
return defaults();
};
var save = function (msg) {
try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
if (msg) toast(msg);
render();
if (!applyingRemote) { try { fbPush(state).catch(function () {}); } catch (e) {} }
};

// ---------- Toast ----------
var toastTimer = null;
var flashTimer = null;
var toast = function (msg) {
var t = $("toast");
t.textContent = msg;
t.classList.add("show");
clearTimeout(toastTimer);
toastTimer = setTimeout(function () { t.classList.remove("show"); }, 2400);
};

// ---------- Dialogs ----------
var openDlg = function (id) {
var d = $(id);
if (d.showModal) d.showModal(); else d.setAttribute("open", "");
};
var closeDlg = function (d) {
if (d.close) d.close(); else d.removeAttribute("open");
};
document.querySelectorAll("dialog.sheet").forEach(function (d) {
d.addEventListener("click", function (e) {
if (e.target === d) closeDlg(d);
});
d.querySelectorAll("[data-close]").forEach(function (b) {
b.addEventListener("click", function () { closeDlg(d); });
});
});
var confirmYes = null;
var confirmAction = function (msg, title, onYes) {
$("dlgConfTitle").textContent = title || "Confirmar";
$("dlgConfMsg").textContent = msg;
confirmYes = onYes || null;
openDlg("dlgConfirm");
};
var confYesBtn = $("dlgConfYes");
if (confYesBtn) confYesBtn.addEventListener("click", function () {
var fn = confirmYes;
confirmYes = null;
closeDlg($("dlgConfirm"));
if (fn) fn();
});
var confNoBtn = $("dlgConfNo");
if (confNoBtn) confNoBtn.addEventListener("click", function () { confirmYes = null; closeDlg($("dlgConfirm")); });

// ---------- Render: Resumo ----------
var renderResumo = function (c) {
$("monthPill").textContent = state.mes;
$("pillRodPct").textContent = "Rodrigo " + fmtPct(c.pR);
$("pillBrePct").textContent = "Brenda " + fmtPct(c.pB);
$("pillRenda").textContent = "Total " + fmtBRL(c.total);
$("rendaSub").textContent = "Salários de " + fmtBRL(c.sR) + " e " + fmtBRL(c.sB) + ". A proporção muda automaticamente quando os salários mudam.";

var mkCard = function (nome, salario, pct, cor, cls) {
var card = el("div");
card.innerHTML = "";
var head = el("div", "row-h");
head.style.cssText = "display:flex;justify-content:space-between;align-items:center;gap:8px";
var nm = el("div", "", nome);
nm.style.fontWeight = "700";
var dot = el("span", "dot");
dot.style.background = cor;
head.appendChild(nm);
head.appendChild(dot);
card.appendChild(head);
card.appendChild(el("div", "label-up", "Salário líquido"));
card.appendChild(el("div", "value mono", fmtBRL(salario)));
card.appendChild(el("p", "card-sub", fmtPct(pct) + " da renda do casal"));
var bar = el("div", "bar");
var fill = el("span");
fill.style.width = Math.min(100, pct).toFixed(2) + "%";
fill.style.background = cor;
bar.appendChild(fill);
card.appendChild(bar);
return card;
};
var cr = $("cardRod"), cb = $("cardBre");
cr.replaceChildren(mkCard("Rodrigo", c.sR, c.pR, "var(--rod)"));
cb.replaceChildren(mkCard("Brenda", c.sB, c.pB, "var(--bre)"));

$("resContaCasa").textContent = fmtBRL(c.sharedTotal);
$("resContaR").textContent = fmtBRL(c.sharedR);
$("resContaB").textContent = fmtBRL(c.sharedB);
$("resSplitR").style.width = (c.fR * 100).toFixed(2) + "%";
$("resSplitB").style.width = (c.fB * 100).toFixed(2) + "%";

$("resTransfR").textContent = fmtBRL(c.finalR);
$("resTransfB").textContent = fmtBRL(c.finalB);
$("resSobraR").textContent = fmtBRL(c.sobraR);
$("resSobraB").textContent = fmtBRL(c.sobraB);
$("resSobraTotal").textContent = fmtBRL(c.sobraR + c.sobraB);

$("pctR").textContent = fmtPct((c.finalR / (c.sR || 1)) * 100);
$("pctB").textContent = fmtPct((c.finalB / (c.sB || 1)) * 100);
$("barR").style.width = Math.min(100, (c.finalR / (c.sR || 1)) * 100).toFixed(2) + "%";
$("barB").style.width = Math.min(100, (c.finalB / (c.sB || 1)) * 100).toFixed(2) + "%";

var ac = $("resAcerto");
ac.replaceChildren();
if (c.netRtoB > 0) {
ac.appendChild(el("p", "value", "Rodrigo transfere " + fmtBRL(c.netRtoB) + " para Brenda"));
ac.appendChild(el("p", "card-sub", "Referente às compras compartilhadas no cartão da Brenda."));
} else if (c.netBtoR > 0) {
ac.appendChild(el("p", "value", "Brenda transfere " + fmtBRL(c.netBtoR) + " para Rodrigo"));
ac.appendChild(el("p", "card-sub", "Referente às compras compartilhadas no cartão do Rodrigo."));
} else {
ac.appendChild(el("p", "value", "Nada a acertar"));
ac.appendChild(el("p", "card-sub", "As compras compartilhadas estão equilibradas entre os cartões."));
}
};

// ---------- Render: Despesas ----------
var TIPO_LABEL = { shared: "Compartilhada", rod: "Individual Rodrigo", bre: "Individual Brenda" };
var TIPO_CLS = { shared: "shared", rod: "rod", bre: "bre" };
var renderDespesas = function (c) {
var list = $("listaDespesas");
list.replaceChildren();
$("despCount").textContent = state.despesas.length + (state.despesas.length === 1 ? " item" : " itens");
if (!state.despesas.length) {
var emp = el("div", "empty");
emp.appendChild(el("strong", "", "Nenhuma despesa lançada"));
emp.appendChild(el("span", "", "Toque em “+ Nova despesa” para registrar a primeira conta do mês."));
list.appendChild(emp);
}
state.despesas.forEach(function (d) {
var v = Number(d.valor) || 0;
var sR = d.tipo === "shared" ? v * c.fR : d.tipo === "rod" ? v : 0;
var sB = d.tipo === "shared" ? v * c.fB : d.tipo === "bre" ? v : 0;
var item = el("div", "item");
var main = el("div", "item-main");
var top = el("div", "");
top.style.cssText = "display:flex;gap:8px;align-items:center;flex-wrap:wrap";
top.appendChild(el("span", "item-name", d.nome));
var pill = el("span", "pill " + TIPO_CLS[d.tipo], TIPO_LABEL[d.tipo]);
top.appendChild(pill);
main.appendChild(top);
var split = el("div", "item-split", "Rodrigo " + fmtBRL(sR) + " · Brenda " + fmtBRL(sB));
main.appendChild(split);
var right = el("div", "");
right.style.cssText = "display:flex;flex-direction:column;align-items:flex-end;gap:6px";
right.appendChild(el("span", "item-value mono", fmtBRL(v)));
var acts = el("div", "item-actions");
var bE = el("button", "icon-btn", "✎");
bE.setAttribute("aria-label", "Editar " + d.nome);
bE.title = "Editar";
bE.addEventListener("click", function () { editDespesa(d.id); });
var bD = el("button", "icon-btn", "🗑");
bD.setAttribute("aria-label", "Excluir " + d.nome);
bD.title = "Excluir";
bD.addEventListener("click", function () {
confirmAction("Excluir “" + d.nome + "”? Esta ação não pode ser desfeita.", "Excluir despesa", function () {
state.despesas = state.despesas.filter(function (x) { return x.id !== d.id; });
save("Despesa excluída.");
});
});
acts.appendChild(bE); acts.appendChild(bD);
right.appendChild(acts);
item.appendChild(main);
item.appendChild(right);
list.appendChild(item);
});
$("despTotal").textContent = fmtBRL(c.despTotal);
$("despFinalR").textContent = fmtBRL(c.finalR);
$("despFinalB").textContent = fmtBRL(c.finalB);
};

// ---------- Render: Cartões ----------
var renderCartoes = function (c) {
var box = $("listaCompras");
box.replaceChildren();
[["rod", "Cartão do Rodrigo", "var(--rod)"], ["bre", "Cartão da Brenda", "var(--bre)"]].forEach(function (g) {
var key = g[0];
box.appendChild(el("div", "group-title", g[1]));
var items = state.compras.filter(function (x) { return x.cartao === key; });
var list = el("div", "list");
if (!items.length) {
var emp = el("div", "empty");
emp.appendChild(el("strong", "", "Nenhuma compra neste cartão"));
emp.appendChild(el("span", "", "Use “+ Nova compra” e classifique cada item."));
list.appendChild(emp);
}
items.forEach(function (p) {
var v = Number(p.valor) || 0;
var pR = p.tipo === "shared" ? v * c.fR : p.tipo === "rod" ? v : 0;
var pB = p.tipo === "shared" ? v * c.fB : p.tipo === "bre" ? v : 0;
var item = el("div", "item");
var main = el("div", "item-main");
var top = el("div", "");
top.style.cssText = "display:flex;gap:8px;align-items:center;flex-wrap:wrap";
top.appendChild(el("span", "item-name", p.desc));
top.appendChild(el("span", "pill " + TIPO_CLS[p.tipo], TIPO_LABEL[p.tipo]));
main.appendChild(top);
main.appendChild(el("div", "item-split", "Rodrigo " + fmtBRL(pR) + " · Brenda " + fmtBRL(pB)));
var right = el("div", "");
right.style.cssText = "display:flex;flex-direction:column;align-items:flex-end;gap:6px";
right.appendChild(el("span", "item-value mono", fmtBRL(v)));
var bD = el("button", "icon-btn", "🗑");
bD.setAttribute("aria-label", "Excluir compra " + p.desc);
bD.addEventListener("click", function () {
confirmAction("Excluir a compra “" + p.desc + "”?", "Excluir compra", function () {
state.compras = state.compras.filter(function (x) { return x.id !== p.id; });
save("Compra excluída.");
});
});
right.appendChild(bD);
item.appendChild(main); item.appendChild(right);
list.appendChild(item);
});
box.appendChild(list);
var totalLine = el("div", "total-line");
totalLine.innerHTML = "";
totalLine.appendChild(el("span", "", "Fatura do cartão"));
totalLine.appendChild(el("span", "mono", fmtBRL(key === "rod" ? c.compRod : c.compBre)));
totalLine.style.color = g[2];
box.appendChild(totalLine);
});

var ap = $("apuracaoBox");
ap.replaceChildren();
var kv = function (l, v) { var r = el("div", "kv"); r.appendChild(el("span", "", l)); r.appendChild(el("strong", "mono", v)); return r; };
ap.appendChild(kv("Fatura do Rodrigo", fmtBRL(c.compRod)));
ap.appendChild(kv("Fatura da Brenda", fmtBRL(c.compBre)));
ap.appendChild(kv("Compartilhado no cartão do Rodrigo", fmtBRL(c.sharedRod)));
ap.appendChild(kv("Compartilhado no cartão da Brenda", fmtBRL(c.sharedBre)));
var res = el("div", "hero card");
res.style.marginTop = "12px";
res.style.marginBottom = "0";
res.appendChild(el("div", "label-up", "Resultado do acerto"));
var msg = c.netRtoB > 0 ? "Rodrigo deve transferir " + fmtBRL(c.netRtoB) + " para Brenda"
: c.netBtoR > 0 ? "Brenda deve transferir " + fmtBRL(c.netBtoR) + " para Rodrigo"
: "Nada a acertar";
res.appendChild(el("div", "value", msg));
ap.appendChild(res);
};

// ---------- Render: Flash ----------
var renderFlash = function (c) {
if (document.activeElement !== $("flashR")) $("flashR").value = state.flash.rod || "";
if (document.activeElement !== $("flashB")) $("flashB").value = state.flash.bre || "";
if (document.activeElement !== $("gastoAlim")) $("gastoAlim").value = state.gastoAlim || "";
$("flashTotal").textContent = fmtBRL(c.flashTotal);
$("flashDiff").textContent = fmtBRL(c.diff);
$("flashPctR").textContent = (c.fR * 100).toFixed(2);
$("flashPctB").textContent = (c.fB * 100).toFixed(2);
$("flashCompR").textContent = fmtBRL(c.complR);
$("flashCompB").textContent = fmtBRL(c.complB);
$("flashComplemento").textContent = fmtBRL(c.compl);
$("flashMsg").textContent = c.diff > 0
? "O gasto ultrapassou o Flash. Complemento dividido pela renda."
: "Sobrou saldo de " + fmtBRL(c.sobraFlash) + " — fica retido para alimentação.";

var hist = $("flashHist");
hist.replaceChildren();
if (!state.historico.length) {
var emp = el("div", "empty");
emp.appendChild(el("strong", "", "Sem histórico ainda"));
emp.appendChild(el("span", "", "Salve o mês atual para acompanhar a evolução."));
hist.appendChild(emp);
}
state.historico.forEach(function (h) {
var item = el("div", "item");
var main = el("div", "item-main");
main.appendChild(el("span", "item-name", h.mes));
main.appendChild(el("div", "item-split", "Flash " + fmtBRL(h.flashTotal) + " · Gasto " + fmtBRL(h.gastoAlim)));
var dif = h.gastoAlim - h.flashTotal;
item.appendChild(main);
item.appendChild(el("span", "pill " + (dif > 0 ? "warn" : "ok"), dif > 0 ? "Excedeu " + fmtBRL(dif) : "Dentro do Flash"));
var bD = el("button", "icon-btn", "🗑");
bD.setAttribute("aria-label", "Excluir histórico de " + h.mes);
bD.addEventListener("click", function () {
confirmAction("Excluir o registro de " + h.mes + "?", "Excluir histórico", function () {
state.historico = state.historico.filter(function (x) { return x.id !== h.id; });
save("Registro removido do histórico.");
});
});
item.appendChild(bD);
hist.appendChild(item);
});
};

// ---------- Render: Metas ----------
var renderMetas = function (c) {
$("resMeta").textContent = fmtBRL(c.reservaMeta);
if (document.activeElement !== $("resAcumulado")) $("resAcumulado").value = state.reserva || "";
$("resFalta").textContent = fmtBRL(c.reservaFalta);
var pctRes = c.reservaMeta > 0 ? Math.min(100, ((Number(state.reserva) || 0) / c.reservaMeta) * 100) : 0;
$("resBar").style.width = pctRes.toFixed(2) + "%";
$("resPct").textContent = fmtPct(pctRes) + " concluído";

var list = $("listaObjetivos");
list.replaceChildren();
if (!state.objetivos.length) {
var emp = el("div", "empty");
emp.appendChild(el("strong", "", "Nenhum objetivo definido"));
emp.appendChild(el("span", "", "Crie metas como viagem, reforma ou investimento."));
list.appendChild(emp);
}
state.objetivos.forEach(function (o) {
var falta = Math.max(0, o.alvo - o.guardado);
var pct = o.alvo > 0 ? Math.min(100, (o.guardado / o.alvo) * 100) : 0;
var card = el("div", "item");
card.style.display = "block";
var top = el("div", "");
top.style.cssText = "display:flex;justify-content:space-between;gap:8px;align-items:center";
top.appendChild(el("span", "item-name", o.nome));
var bD = el("button", "icon-btn", "🗑");
bD.setAttribute("aria-label", "Excluir objetivo " + o.nome);
bD.addEventListener("click", function () {
confirmAction("Excluir o objetivo “" + o.nome + "”?", "Excluir objetivo", function () {
state.objetivos = state.objetivos.filter(function (x) { return x.id !== o.id; });
save("Objetivo excluído.");
});
});
top.appendChild(bD);
card.appendChild(top);
card.appendChild(el("div", "item-split", "Guardado " + fmtBRL(o.guardado) + " de " + fmtBRL(o.alvo) + " · falta " + fmtBRL(falta)));
var bar = el("div", "bar"); bar.style.marginTop = "8px";
var fill = el("span"); fill.style.width = pct.toFixed(2) + "%"; fill.style.background = "var(--accent-light)";
bar.appendChild(fill);
card.appendChild(bar);
card.appendChild(el("div", "helper", fmtPct(pct) + " concluído"));
var addBtn = el("button", "btn secondary small block", "+ Guardar mais");
addBtn.style.marginTop = "8px";
addBtn.addEventListener("click", function () { openGuardar(o.id); });
card.appendChild(addBtn);
list.appendChild(card);
});

var sim = $("simBox");
sim.replaceChildren();
var reservaSug = c.total * 0.2;
var sobraDisp = c.total - c.despTotal - reservaSug;
var kv = function (l, v) { var r = el("div", "kv"); r.appendChild(el("span", "", l)); r.appendChild(el("strong", "mono", v)); return r; };
sim.appendChild(kv("Renda do casal", fmtBRL(c.total)));
sim.appendChild(kv("Despesas · Rodrigo", fmtBRL(c.finalR)));
sim.appendChild(kv("Despesas · Brenda", fmtBRL(c.finalB)));
sim.appendChild(kv("Reserva sugerida (20%)", fmtBRL(reservaSug)));
var hero = el("div", "hero card");
hero.style.marginBottom = "0";
hero.style.marginTop = "12px";
hero.appendChild(el("div", "label-up", "Sobra disponível"));
hero.appendChild(el("div", "big-value mono", fmtBRL(sobraDisp)));
hero.appendChild(el("p", "card-sub", "Renda menos despesas fixas e a reserva de 20%."));
sim.appendChild(hero);
};

var renderAll = function () {
var c = calc(state);
renderResumo(c);
renderDespesas(c);
renderCartoes(c);
renderFlash(c);
renderMetas(c);
};
var render = renderAll;

// ---------- Tabs ----------
var switchTab = function (name) {
document.querySelectorAll(".tab-btn").forEach(function (b) {
b.addEventListener("click", function () { switchTab(b.dataset.tab); });
b.setAttribute("role", "tab");
b.id = "tab-" + b.dataset.tab;
b.setAttribute("aria-controls", "view-" + b.dataset.tab);
});
document.querySelectorAll(".panel-view").forEach(function (v) {
v.setAttribute("role", "tabpanel");
v.setAttribute("aria-labelledby", "tab-" + v.id.replace("view-", ""));
});
};
var segVal = function (groupId) {
var b = $(groupId).querySelector('[aria-pressed="true"]');
return b ? b.dataset.val : null;
};
var segSet = function (groupId, val) {
$(groupId).querySelectorAll("button").forEach(function (b) {
b.setAttribute("aria-pressed", b.dataset.val === val ? "true" : "false");
});
};
["despTipo", "cmpCartao", "cmpTipo", "cfgUser"].forEach(bindSeg);

// ---------- Despesa modal ----------
var editingDespId = null;
var openNovaDespesa = function () {
editingDespId = null;
$("dlgDespTitle").textContent = "Nova despesa";
$("formDespesa").reset();
segSet("despTipo", "shared");
openDlg("dlgDespesa");
};
var editDespesa = function (id) {
var d = state.despesas.find(function (x) { return x.id === id; });
if (!d) return;
editingDespId = id;
$("dlgDespTitle").textContent = "Editar despesa";
$("despDesc").value = d.nome;
$("despValor").value = d.valor;
segSet("despTipo", d.tipo);
openDlg("dlgDespesa");
};
$("btnNovaDespesa").addEventListener("click", openNovaDespesa);
$("formDespesa").addEventListener("submit", function (e) {
e.preventDefault();
var nome = $("despDesc").value.trim();
var valor = Number($("despValor").value);
var tipo = segVal("despTipo");
if (!nome || !(valor > 0) || !tipo) { toast("Preencha descrição e valor válido."); return; }
if (editingDespId) {
var d = state.despesas.find(function (x) { return x.id === editingDespId; });
if (d) { d.nome = nome; d.valor = r2(valor); d.tipo = tipo; }
save("Despesa atualizada.");
} else {
state.despesas.push({ id: uid(), nome: nome, valor: r2(valor), tipo: tipo });
save("Despesa salva.");
}
closeDlg($("dlgDespesa"));
});
$("btnCopiarDesp").addEventListener("click", function () {
var c = calc(state);
var txt = "Despesas " + state.mes + "\n" +
"Compartilhadas: " + fmtBRL(c.sharedTotal) + "\n" +
"Rodrigo: " + fmtBRL(c.finalR) + "\nBrenda: " + fmtBRL(c.finalB) + "\nTotal: " + fmtBRL(c.despTotal);
var done = function () { toast("Resumo copiado."); };
if (navigator.clipboard) navigator.clipboard.writeText(txt).then(done, done); else done();
});

// ---------- Compra modal ----------
$("btnNovaCompra").addEventListener("click", function () {
$("formCompra").reset();
segSet("cmpCartao", "rod");
segSet("cmpTipo", "shared");
openDlg("dlgCompra");
});
$("formCompra").addEventListener("submit", function (e) {
e.preventDefault();
var desc = $("cmpDesc").value.trim();
var valor = Number($("cmpValor").value);
var cartao = segVal("cmpCartao");
var tipo = segVal("cmpTipo");
if (!desc || !(valor > 0)) { toast("Informe descrição e valor."); return; }
state.compras.push({ id: uid(), desc: desc, valor: r2(valor), cartao: cartao, tipo: tipo });
closeDlg($("dlgCompra"));
save("Compra lançada e classificada.");
});

// ---------- Objetivo modal ----------
$("btnNovoObjetivo").addEventListener("click", function () {
$("formObjetivo").reset();
$("objGuardado").value = "0";
openDlg("dlgObjetivo");
});
$("formObjetivo").addEventListener("submit", function (e) {
e.preventDefault();
var nome = $("objNome").value.trim();
var alvo = Number($("objAlvo").value);
var guard = Number($("objGuardado").value) || 0;
if (!nome || !(alvo > 0)) { toast("Informe nome e valor alvo."); return; }
state.objetivos.push({ id: uid(), nome: nome, alvo: r2(alvo), guardado: r2(guard) });
closeDlg($("dlgObjetivo"));
save("Objetivo criado.");
});

// ---------- Guardar mais ----------
var guardarId = null;
var openGuardar = function (id) {
var o = state.objetivos.find(function (x) { return x.id === id; });
if (!o) return;
guardarId = id;
var sub = $("dlgGuardarSub");
if (sub) sub.textContent = o.nome + " \u00b7 faltam " + fmtBRL(Math.max(0, o.alvo - o.guardado));
setVal("guardarValor", "");
openDlg("dlgGuardar");
};
var formGuardar = $("formGuardar");
if (formGuardar) formGuardar.addEventListener("submit", function (e) {
e.preventDefault();
var o = state.objetivos.find(function (x) { return x.id === guardarId; });
var campo = $("guardarValor");
var v = campo ? Number(campo.value) : 0;
if (!o) { closeDlg($("dlgGuardar")); return; }
if (!(v > 0)) { toast("Informe um valor maior que zero."); return; }
guardarId = null;
o.guardado = r2(o.guardado + v);
closeDlg($("dlgGuardar"));
save("Valor guardado em " + o.nome + ".");
});
// ---------- Reserva ----------
$("resAcumulado").addEventListener("change", function () {
state.reserva = r2(Number(this.value) || 0);
save("Reserva atualizada.");
});

// ---------- Flash ----------
["flashR", "flashB", "gastoAlim"].forEach(function (id) {
$(id).addEventListener("input", function () {
var v = Number(this.value) || 0;
if (id === "flashR") state.flash.rod = v;
else if (id === "flashB") state.flash.bre = v;
else state.gastoAlim = v;
clearTimeout(flashTimer);
flashTimer = setTimeout(render, 180);
});
$(id).addEventListener("change", function () { save(); });
});
$("btnSalvarFlash").addEventListener("click", function () {
var c = calc(state);
var mes = state.mes;
var existing = state.historico.find(function (h) { return h.mes === mes; });
if (existing) {
existing.flashTotal = r2(c.flashTotal);
existing.gastoAlim = r2(c.gasto);
} else {
state.historico.unshift({ id: uid(), mes: mes, flashTotal: r2(c.flashTotal), gastoAlim: r2(c.gasto) });
}
save("Mês salvo no histórico do Flash.");
});

// ---------- Configurações ----------
$("btnSettings").addEventListener("click", function () {
$("cfgMes").value = state.mes;
$("cfgSalR").value = state.salarios.rod;
$("cfgSalB").value = state.salarios.bre;
openDlg("dlgConfig");
});
$("formConfig").addEventListener("submit", function (e) {
e.preventDefault();
var mes = $("cfgMes").value.trim();
var sR = Number($("cfgSalR").value);
var sB = Number($("cfgSalB").value);
if (!mes || sR < 0 || sB < 0) { toast("Revise os valores informados."); return; }
state.mes = mes;
state.salarios = { rod: r2(sR), bre: r2(sB) };
closeDlg($("dlgConfig"));
save("Configurações salvas. Proporções recalculadas.");
});
$("btnLimpar").addEventListener("click", function () {
confirmAction("Isso apaga todas as despesas, compras, objetivos e históricos deste dispositivo.", "Limpar todos os dados", function () {
confirmAction("Confirmação final: esta ação é irreversível. Deseja continuar?", "Última confirmação", function () {
try { localStorage.removeItem(KEY); } catch (e) {}
state = defaults();
closeDlg($("dlgConfig"));
save("Todos os dados foram limpos e os exemplos restaurados.");
});
});
});

var FB_KEY = "financas-casal-fb-v1";
var fbCfg = function () { try { return JSON.parse(localStorage.getItem(FB_KEY)) || null; } catch (e) { return null; } };
var setSync = function (kind, text) {
var box = $("syncStatus");
box.className = "sync-status " + (kind === "ok" ? "ok" : kind === "warn" ? "warn" : kind === "err" ? "err" : "");
var colors = { ok: "var(--success)", warn: "var(--warning)", err: "var(--danger)", idle: "var(--text-muted)", orange: "#E8893A", yellow: "var(--warning)" };
$("syncDot").style.background = colors[kind] || colors.idle;
$("syncText").textContent = text;
};
var fillFbForm = function () {
var c = fbCfg() || {};
setVal("fbApiKey", c.apiKey || "");
setVal("fbAuthDomain", c.authDomain || "");
setVal("fbProjectId", c.projectId || "");
setVal("fbAppId", c.appId || "");
setVal("fbBucket", c.storageBucket || "");
setVal("fbCoupleCode", c.coupleCode || "");
setVal("fbEmail", c.email || "");
segSet("cfgUser", (c.user || "Rodrigo"));
};
var initSync = function () {
var c = fbCfg();
if (c && c.apiKey && c.projectId && c.appId) {
setSync("warn", "Conectando...");
$("footerSync").textContent = "Verificando a sessão neste aparelho...";
} else {
setSync("idle", "Não configurado");
$("footerSync").textContent = "Dados salvos apenas neste dispositivo.";
}
};
$("btnSettings").addEventListener("click", fillFbForm);
var applyingRemote = false;

var applyRemote = function (remote) {
if (!remote || !state) return;
applyingRemote = true;
try {
if (Array.isArray(remote.despesas)) state.despesas = remote.despesas;
if (Array.isArray(remote.compras)) state.compras = remote.compras;
if (Array.isArray(remote.objetivos)) state.objetivos = remote.objetivos;
if (Array.isArray(remote.historico)) state.historico = remote.historico;
var g = remote.config;
if (g) {
if (typeof g.salarioRodrigo === "number" && g.salarioRodrigo > 0) state.salarios.rod = g.salarioRodrigo;
if (typeof g.salarioBrenda === "number" && g.salarioBrenda > 0) state.salarios.bre = g.salarioBrenda;
if (typeof g.mesReferencia === "string" && g.mesReferencia) state.mes = g.mesReferencia;
if (typeof g.reservaAcumulada === "number") state.reserva = g.reservaAcumulada;
if (typeof g.flashRodrigo === "number") state.flash.rod = g.flashRodrigo;
if (typeof g.flashBrenda === "number") state.flash.bre = g.flashBrenda;
if (typeof g.gastoAlimentacao === "number") state.gastoAlim = g.gastoAlimentacao;
}
} finally { applyingRemote = false; }
try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (err) {}
render();
};

var doSync = function (mode) {
var cfg = {
apiKey: val("fbApiKey"),
authDomain: val("fbAuthDomain"),
projectId: val("fbProjectId"),
appId: val("fbAppId"),
storageBucket: val("fbBucket")
};
var code = val("fbCoupleCode");
var email = val("fbEmail");
var passEl = $("fbPass");
var pass = passEl ? passEl.value : "";
var who = segVal("cfgUser") || "Rodrigo";
if (!cfg.apiKey || !cfg.projectId || !cfg.appId) { toast("Preencha apiKey, projectId e appId."); return; }
if (!code) { toast("Informe o cõdigo do casal."); return; }
if (mode !== "google" && (!email || !pass)) { toast("Informe e-mail e senha, ou use o botão do Google."); return; }
try {
localStorage.setItem(FB_KEY, JSON.stringify({ apiKey: cfg.apiKey, authDomain: cfg.authDomain, projectId: cfg.projectId, appId: cfg.appId, storageBucket: cfg.storageBucket, coupleCode: code, user: who, email: email }));
} catch (err) {}
var botoes = ["btnFbConnect", "btnFbCreate", "btnFbGoogle"];
var travarBotoes = function (on) {
botoes.forEach(function (id) { var b = $(id); if (b) b.disabled = !!on; });
};
travarBotoes(true);
setSync("warn", "Conectando...");
fbConnect(
{ config: cfg, email: email, password: pass, mode: mode, coupleCode: code, user: who },
{
onStatus: function (kind, text) {
if (kind === "ok") { setSync("ok", "Sincronizado"); $("footerSync").textContent = "Sincronizado em tempo real entre os aparelhos."; }
else if (kind === "connecting") setSync("warn", "Conectando...");
else { setSync("err", text || "Erro de conexão"); $("footerSync").textContent = "Dados salvos apenas neste dispositivo."; }
},
onState: applyRemote,
getLocalState: function () { return state; },
onMigrated: function () { toast("Seus lançamentos foram enviados para a nuvem."); }
}
).then(function (res) {
travarBotoes(false);
if (!res) { toast("Conclua o login na janela do Google."); return; }
setVal("fbPass", "");
var dlg = $("dlgConfig");
if (dlg) { if (dlg.close) dlg.close(); else dlg.removeAttribute("open"); }
toast("Conectado. Sincronizando em tempo real.");
}).catch(function (err) {
travarBotoes(false);
setSync("err", "Erro de conexão");
toast(err && err.message ? err.message : "Falha ao conectar.");
});
};
var code = $("fbCoupleCode").value.trim();
var email = $("fbEmail").value.trim();
var pass = $("fbPass").value;
var who = segVal("cfgUser") || "Rodrigo";
if (!c.apiKey || !c.projectId || !c.appId) { toast("Preencha apiKey, projectId e appId."); return; }
if (!code) { toast("Informe o codigo do casal."); return; }
if (mode !== "google" && (!email || !pass)) { toast("Informe e-mail e senha, ou use o botao do Google."); return; }
try {
localStorage.setItem(FB_KEY, JSON.stringify({ apiKey: c.apiKey, authDomain: c.authDomain, projectId: c.projectId, appId: c.appId, storageBucket: c.storageBucket, coupleCode: code, user: who, email: email }));
} catch (err) {}
setSync("warn", "Conectando...");
fbConnect(
{ config: c, email: email, password: pass, mode: mode, coupleCode: code, user: who },
{
onStatus: function (kind, text) {
if (kind === "ok") { setSync("ok", "Sincronizado"); $("footerSync").textContent = "Sincronizado em tempo real entre os aparelhos."; }
else if (kind === "connecting") setSync("warn", "Conectando...");
else { setSync("err", text || "Erro de conexao"); $("footerSync").textContent = "Dados salvos apenas neste dispositivo."; }
},
onState: applyRemote,
getLocalState: function () { return state; },
onMigrated: function () { toast("Seus lancamentos foram enviados para a nuvem."); }
}
).then(function () {
try { var pd = $("dlgConfig"); if (pd.close) pd.close(); else pd.removeAttribute("open"); } catch (e) {}
$("fbPass").value = "";toast("Conectado. Sincronizando em tempo real.");
}).catch(function (err) {
setSync("err", "Erro de conexao");
toast(err && err.message ? err.message : "Falha ao conectar.");
});
};

bind("btnFbConnect", function () { doSync("in"); });
bind("btnFbCreate", function () { doSync("up"); });
bind("btnFbGoogle", function () { doSync("google"); });
bind("btnFbDisconnect", function () {
try { localStorage.removeItem(FB_KEY); } catch (e) {}
try { fbDisconnect(); } catch (e) {}
setSync("idle", "Não configurado");
$("footerSync").textContent = "Dados salvos apenas neste dispositivo.";
toast("Desconectado. Recarregando...");
setTimeout(function () { location.reload(); }, 800);
});
initSync();

// ---------- Init ----------
state = load();
if (!state) state = defaults();
if (!state.salarios) state.salarios = { rod: 0, bre: 0 };
if (!state.flash) state.flash = { rod: 0, bre: 0 };
["despesas", "compras", "objetivos", "historico"].forEach(function (k) {
if (!Array.isArray(state[k])) state[k] = [];
});
if (typeof state.reserva !== "number") state.reserva = Number(state.reserva) || 0;
if (typeof state.gastoAlim !== "number") state.gastoAlim = Number(state.gastoAlim) || 0;
if (typeof state.mes !== "string" || !state.mes) state.mes = defaults().mes;
save();
var savedFb = fbCfg();
if (savedFb && savedFb.apiKey && savedFb.projectId && savedFb.appId && savedFb.coupleCode) {
fbResume(
{ config: { apiKey: savedFb.apiKey, authDomain: savedFb.authDomain, projectId: savedFb.projectId, appId: savedFb.appId, storageBucket: savedFb.storageBucket }, coupleCode: savedFb.coupleCode },
{
onStatus: function (kind, text) {
if (kind === "ok") { setSync("ok", "Sincronizado"); $("footerSync").textContent = "Sincronizado em tempo real entre os aparelhos."; }
else if (kind === "connecting") setSync("warn", "Conectando...");
else setSync("err", text || "Erro de conexão");
},
onState: applyRemote,
getLocalState: function () { return state; }
}
).then(function (ok) {

}).catch(function () {});
}

})();