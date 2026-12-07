/* src/core.js
   Funcoes puras: formatacao de valores, dados iniciais e todos os calculos.
   Nao toca no DOM. calc(st) recebe o estado e devolve os totais,
   sem ler variavel global — por isso pode ser testado sem navegador. */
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
// ---------- Calculations ----------
var calc = function (st) {
var sR = Number(st.salarios.rod) || 0;
var sB = Number(st.salarios.bre) || 0;
var total = sR + sB;
var pR = total > 0 ? (sR / total) * 100 : 0;
var pB = total > 0 ? (sB / total) * 100 : 0;
var fR = pR / 100, fB = pB / 100;

var sharedTotal = 0, indR = 0, indB = 0, despTotal = 0;
st.despesas.forEach(function (d) {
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
st.compras.forEach(function (c) {
var v = Number(c.valor) || 0;
if (c.cartao === "rod") compRod += v; else compBre += v;
if (c.tipo === "shared") {
// Compra compartilhada no cartão do outro: a parte do outro é devida ao titular do cartão
if (c.cartao === "bre") owedRtoB += v * fR; // Rodrigo deve a parte dele à Brenda
if (c.cartao === "rod") owedBtoR += v * fB;
}
});
var sharedRod = 0, sharedBre = 0;
st.compras.forEach(function (c) {
if (c.tipo !== "shared") return;
var v = Number(c.valor) || 0;
if (c.cartao === "rod") sharedRod += v; else sharedBre += v;
});
var netRtoB = Math.max(0, r2(owedRtoB - owedBtoR));
var netBtoR = Math.max(0, r2(owedBtoR - owedRtoB));

// Flash
var flashR = Number(st.flash.rod) || 0;
var flashB = Number(st.flash.bre) || 0;
var flashTotal = flashR + flashB;
var gasto = Number(st.gastoAlim) || 0;
var diff = gasto - flashTotal;
var compl = Math.max(0, diff);
var complR = compl * fR, complB = compl * fB;
var sobraFlash = Math.max(0, -diff);

// Reserva
var reservaMeta = despTotal * 6;
var reservaFalta = Math.max(0, reservaMeta - (Number(st.reserva) || 0));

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


export { fmtBRL, fmtPct, r2, uid, KEY, defaults, calc };
