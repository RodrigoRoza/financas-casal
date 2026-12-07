(function () {
"use strict";

// ---------- Helpers ----------
var fmtBRL = function (v) {
var n = Number(v) || 0;
var neg = n < 0;
var s = Math.abs(n).toFixed(2);
var parts = s.split(".");
parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ".");
return (neg ? "-" : "") + "R$ " + parts[0] + "," + parts[1];
};
var fmtPct = function (v) {
return (Number(v) || 0).toFixed(2).replace(".", ",") + "%";
};
var r2 = function (v) { return Math.round((Number(v) || 0) * 100) / 100; };
var uid = function () { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); };
var $ = function (id) { return document.getElementById(id); };
var el = function (tag, cls, text) {
var n = document.createElement(tag);
if (cls) n.className = cls;
if (text != null) n.textContent = text;
return n;
};

// ---------- Persistence ----------
var KEY = "financas-casal-rb-v1";
var defaults = function () {
return {
inicializado: true,
mes: "Maio de 2025",
salarios: { rod: 3300, bre: 2300 },
flash: { rod: 915.80, bre: 830 },
gastoAlim: 0,
historico: [
{ id: uid(), mes: "Abril de 2025", flashTotal: 1745.80, gastoAlim: 1620.40 },
{ id: uid(), mes: "Março de 2025", flashTotal: 1745.80, gastoAlim: 1880.10 }
],
despesas: [
{ id: uid(), nome: "Financiamento do apartamento", valor: 1694.00, tipo: "shared" },
{ id: uid(), nome: "Condomínio", valor: 656.57, tipo: "shared" },
{ id: uid(), nome: "Energia elétrica", valor: 180.00, tipo: "shared" },
{ id: uid(), nome: "Internet residencial", valor: 115.00, tipo: "shared" },
{ id: uid(), nome: "Vaga de moto", valor: 16.00, tipo: "rod" },
{ id: uid(), nome: "Total Pass (Rodrigo)", valor: 109.90, tipo: "rod" },
{ id: uid(), nome: "Total Pass (Brenda)", valor: 109.90, tipo: "bre" },
{ id: uid(), nome: "Celular (Rodrigo)", valor: 50.00, tipo: "rod" },
{ id: uid(), nome: "Celular (Brenda)", valor: 70.00, tipo: "bre" }
],
compras: [
{ id: uid(), desc: "Supermercado", valor: 620.00, cartao: "rod", tipo: "shared" },
{ id: uid(), desc: "Farmácia", valor: 85.40, cartao: "bre", tipo: "shared" },
{ id: uid(), desc: "Roupa de inverno", valor: 240.00, cartao: "bre", tipo: "bre" },
{ id: uid(), desc: "Academia", valor: 99.90, cartao: "rod", tipo: "rod" }
],
objetivos: [
{ id: uid(), nome: "Viagem Nordeste", alvo: 6000, guardado: 2100 },
{ id: uid(), nome: "Reforma da cozinha", alvo: 15000, guardado: 4300 },
{ id: uid(), nome: "Investimento", alvo: 10000, guardado: 3650 }
],
reserva: 4200
};
};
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
};

// ---------- Toast ----------
var toastTimer = null;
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
var confirmAction = function (msg, title, onYes) {
$("dlgConfTitle").textContent = title || "Confirmar";
$("dlgConfMsg").textContent = msg;
var d = $("dlgConfirm");
var yes = $("dlgConfYes"), no = $("dlgConfNo");
var newYes = yes.cloneNode(true);
yes.parentNode.replaceChild(newYes, yes);
newYes.addEventListener("click", function () { closeDlg(d); onYes(); });
no.onclick = function () { closeDlg(d); };
openDlg("dlgConfirm");
};

// ---------- Calculations ----------
var calc = function () {
var sR = Number(state.salarios.rod) || 0;
var sB = Number(state.salarios.bre) || 0;
var total = sR + sB;
var pR = total > 0 ? (sR / total) * 100 : 0;
var pB = total > 0 ? (sB / total) * 100 : 0;
var fR = pR / 100, fB = pB / 100;

var sharedTotal = 0, indR = 0, indB = 0, despTotal = 0;
state.despesas.forEach(function (d) {
var v = Number(d.valor) || 0;
despTotal += v;
if (d.tipo === "shared") sharedTotal += v;
else if (d.tipo === "rod") indR += v;
else if (d.tipo === "bre") indB += v;
});
var sharedR = sharedTotal * fR, sharedB = sharedTotal * fB;
var finalR = sharedR + indR, finalB = sharedB + indB;
var sobraR = sR - finalR, sobraB = sB - finalB;

// Apuração dos cartões
var compRod = 0, compBre = 0; // faturas
var owedRtoB = 0, owedBtoR = 0; // Rodrigo deve a Brenda (compras compartilhadas no cartão da Brenda)
state.compras.forEach(function (c) {
var v = Number(c.valor) || 0;
if (c.cartao === "rod") compRod += v; else compBre += v;
if (c.tipo === "shared") {
// Compra compartilhada no cartão do outro: a parte do outro é devida ao titular do cartão
if (c.cartao === "bre") owedRtoB += v * fR; // Rodrigo deve a parte dele à Brenda
if (c.cartao === "rod") owedBtoR += v * fB;
}
});
var sharedRod = 0, sharedBre = 0;
state.compras.forEach(function (c) {
if (c.tipo !== "shared") return;
var v = Number(c.valor) || 0;
if (c.cartao === "rod") sharedRod += v; else sharedBre += v;
});
var netRtoB = Math.max(0, r2(owedRtoB - owedBtoR));
var netBtoR = Math.max(0, r2(owedBtoR - owedRtoB));

// Flash
var flashR = Number(state.flash.rod) || 0;
var flashB = Number(state.flash.bre) || 0;
var flashTotal = flashR + flashB;
var gasto = Number(state.gastoAlim) || 0;
var diff = gasto - flashTotal;
var compl = Math.max(0, diff);
var complR = compl * fR, complB = compl * fB;
var sobraFlash = Math.max(0, -diff);

// Reserva
var reservaMeta = despTotal * 6;
var reservaFalta = Math.max(0, reservaMeta - (Number(state.reserva) || 0));

return {
sR: sR, sB: sB, total: total, pR: pR, pB: pB, fR: fR, fB: fB,
sharedTotal: sharedTotal, sharedR: sharedR, sharedB: sharedB,
indR: indR, indB: indB, despTotal: despTotal,
finalR: finalR, finalB: finalB, sobraR: sobraR, sobraB: sobraB,
compRod: compRod, compBre: compBre, sharedRod: sharedRod, sharedBre: sharedBre,
netRtoB: netRtoB, netBtoR: netBtoR,
flashR: flashR, flashB: flashB, flashTotal: flashTotal, gasto: gasto, diff: diff,
compl: compl, complR: complR, complB: complB, sobraFlash: sobraFlash,
reservaMeta: reservaMeta, reservaFalta: reservaFalta
};
};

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
if (document.activeElement !== $("flashR")) $("flashR").value = state.flash.rod;
if (document.activeElement !== $("flashB")) $("flashB").value = state.flash.bre;
if (document.activeElement !== $("gastoAlim")) $("gastoAlim").value = state.gastoAlim;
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
if (document.activeElement !== $("resAcumulado")) $("resAcumulado").value = state.reserva;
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
addBtn.addEventListener("click", function () {
var v = Number(prompt("Quanto guardar agora em “" + o.nome + "” (R$)?", "100"));
if (!v || v <= 0) return;
o.guardado = r2(o.guardado + v);
save("Valor guardado em " + o.nome + ".");
});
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
var c = calc();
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
b.setAttribute("aria-selected", b.dataset.tab === name ? "true" : "false");
});
document.querySelectorAll(".panel-view").forEach(function (v) {
v.classList.toggle("active", v.id === "view-" + name);
});
window.scrollTo({ top: 0, behavior: "smooth" });
};
document.querySelectorAll(".tab-btn").forEach(function (b) {
b.addEventListener("click", function () { switchTab(b.dataset.tab); });
});

// ---------- Seg-control helper ----------
var bindSeg = function (groupId) {
var g = $(groupId);
var btns = g.querySelectorAll("button");
btns.forEach(function (b) {
b.addEventListener("click", function () {
btns.forEach(function (x) { x.setAttribute("aria-pressed", "false"); });
b.setAttribute("aria-pressed", "true");
});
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
["despTipo", "cmpCartao", "cmpTipo"].forEach(bindSeg);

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
var c = calc();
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
render();
});
$(id).addEventListener("change", function () { save(); });
});
$("btnSalvarFlash").addEventListener("click", function () {
var c = calc();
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
$("fbApiKey").value = c.apiKey || "";
$("fbAuthDomain").value = c.authDomain || "";
$("fbProjectId").value = c.projectId || "";
$("fbAppId").value = c.appId || "";
$("fbBucket").value = c.storageBucket || "";
$("fbCoupleCode").value = c.coupleCode || "";
segSet("cfgUser", (c.user || "Rodrigo"));
};
var initSync = function () {
var c = fbCfg();
if (c && c.apiKey && c.projectId && c.appId) {
setSync("warn", "Modo local — sem conexão com a nuvem");
$("footerSync").textContent = "Dados salvos apenas neste dispositivo.";
} else {
setSync("idle", "Não configurado");
}
};
$("btnSettings").addEventListener("click", fillFbForm);
$("btnFbConnect").addEventListener("click", function () {
var c = {
apiKey: $("fbApiKey").value.trim(),
authDomain: $("fbAuthDomain").value.trim(),
projectId: $("fbProjectId").value.trim(),
appId: $("fbAppId").value.trim(),
storageBucket: $("fbBucket").value.trim(),
coupleCode: $("fbCoupleCode").value.trim(),
user: segVal("cfgUser") || "Rodrigo"
};
if (!c.apiKey || !c.projectId || !c.appId || !c.coupleCode) {
toast("Preencha apiKey, projectId, appId e o código do casal.");
return;
}
try { localStorage.setItem(FB_KEY, JSON.stringify(c)); } catch (e) {}
setSync("warn", "Modo local — sem conexão com a nuvem");
toast("Configuração salva neste aparelho. A conexão com a nuvem será ativada na próxima etapa.");
});
$("btnFbDisconnect").addEventListener("click", function () {
try { localStorage.removeItem(FB_KEY); } catch (e) {}
fillFbForm();
setSync("idle", "Não configurado");
$("footerSync").textContent = "Dados salvos apenas neste dispositivo.";
toast("Configuração do Firebase removida. Seus dados continuam no aparelho.");
});
initSync();

// ---------- Init ----------
state = load();
if (!state.salarios) state = defaults();
save();
})();