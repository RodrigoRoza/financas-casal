/* src/firebase.js
   Sincronizacao em tempo real com o Firestore.
   A configuracao vem da tela de ajustes do app — nenhuma credencial no codigo. */

const SDK = "https://www.gstatic.com/firebasejs/10.12.2";

var ctx = null;

export async function coupleId(code) {
  var norm = String(code || "").trim().toLowerCase().replace(/\s+/g, "");
  var buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(norm));
  return Array.from(new Uint8Array(buf))
    .map(function (b) { return b.toString(16).padStart(2, "0"); })
    .join("").slice(0, 20);
}

function loadSdk() {
  return Promise.all([
    import(SDK + "/firebase-app.js"),
    import(SDK + "/firebase-auth.js"),
    import(SDK + "/firebase-firestore.js")
  ]);
}

function traduzErro(e) {
  var c = (e && e.code) || "";
  if (c === "auth/invalid-credential") return "E-mail ou senha incorretos.";
  if (c === "auth/wrong-password") return "E-mail ou senha incorretos.";
  if (c === "auth/user-not-found") return "Conta nao encontrada. Use Criar conta.";
  if (c === "auth/email-already-in-use") return "Este e-mail ja tem conta. Use Entrar.";
  if (c === "auth/weak-password") return "Senha muito curta (minimo 6 caracteres).";
  if (c === "auth/invalid-email") return "E-mail invalido.";
  if (c === "auth/operation-not-allowed") return "Ative o login por e-mail/senha no console do Firebase.";
  if (c === "auth/network-request-failed") return "Sem conexao com a internet.";
  return (e && e.message) || "Falha ao conectar.";
}

export function isReady() { return !!(ctx && ctx.ready); }

export async function connect(opts, handlers) {
  handlers = handlers || {};
  var onStatus = handlers.onStatus || function () {};
  var onState = handlers.onState || function () {};
  var getLocal = handlers.getLocalState || function () { return null; };

  onStatus("connecting", "Conectando");

  var mods;
  try { mods = await loadSdk(); }
  catch (e) { throw new Error("Nao foi possivel carregar o Firebase. Verifique a internet."); }

  var appMod = mods[0], authMod = mods[1], fsMod = mods[2];
  var cfg = opts.config || {};
  var name = "financas-" + (cfg.projectId || "app");

  var app = appMod.getApps().filter(function (a) { return a.name === name; })[0]
    || appMod.initializeApp(cfg, name);
  var auth = authMod.getAuth(app);

  var db;
  try {
    db = fsMod.initializeFirestore(app, {
      localCache: fsMod.persistentLocalCache({ tabManager: fsMod.persistentMultipleTabManager() })
    });
  } catch (e) {
    db = fsMod.getFirestore(app);
  }

  try {
    if (opts.mode === "up") await authMod.createUserWithEmailAndPassword(auth, opts.email, opts.password);
    else await authMod.signInWithEmailAndPassword(auth, opts.email, opts.password);
  } catch (e) {
    throw new Error(traduzErro(e));
  }

  var cid = await coupleId(opts.coupleCode);
  var base = "casais/" + cid;

  ctx = { app: app, auth: auth, db: db, fs: fsMod, base: base, ids: {}, ready: false, unsubs: [] };

  var data = { despesas: [], compras: [], metas: [], flash: [] };
  var seen = { despesas: false, compras: false, metas: false, flash: false, config: false };
  var conf = null;
  var timer = null;
  var migrated = false;

  function emit() {
    clearTimeout(timer);
    timer = setTimeout(function () {
      if (!seen.despesas || !seen.compras || !seen.metas || !seen.flash) return;
      var out = {
        despesas: data.despesas,
        compras: data.compras,
        objetivos: data.metas,
        historico: data.flash
      };
      if (conf) out.config = conf;
      onState(out);
      tryMigrate();
    }, 150);
  }

  function tryMigrate() {
    if (migrated || !seen.config) return;
    if (conf) { migrated = true; return; }
    var local = getLocal();
    if (!local) { migrated = true; return; }
    var hasData = (local.despesas && local.despesas.length) || (local.compras && local.compras.length);
    if (!hasData) { migrated = true; return; }
    migrated = true;
    push(local).then(function () {
      if (handlers.onMigrated) handlers.onMigrated();
    }).catch(function () {});
  }

  function listen(col) {
    return fsMod.onSnapshot(fsMod.collection(db, base, col), function (snap) {
      var arr = [];
      snap.forEach(function (d) {
        var v = d.data() || {};
        v.id = d.id;
        arr.push(v);
      });
      data[col] = arr;
      ctx.ids[col] = arr.map(function (x) { return x.id; });
      seen[col] = true;
      onStatus("ok", "Sincronizado");
      emit();
    }, function (err) {
      var msg = (err && err.code === "permission-denied")
        ? "Sem permissao — revise as regras do Firestore"
        : "Erro de conexao";
      onStatus("error", msg);
    });
  }

  ctx.unsubs = [
    listen("despesas"),
    listen("compras"),
    listen("metas"),
    listen("flash"),
    fsMod.onSnapshot(fsMod.doc(db, base, "config", "main"), function (d) {
      conf = d.exists() ? d.data() : null;
      seen.config = true;
      emit();
    }, function () { seen.config = true; })
  ];

  ctx.ready = true;
  onStatus("ok", "Sincronizado");
  return ctx;
}

export async function push(local) {
  if (!ctx || !ctx.ready || !local) return;
  var fs = ctx.fs, db = ctx.db, base = ctx.base;
  var jobs = [];
  var plan = [
    ["despesas", local.despesas || []],
    ["compras", local.compras || []],
    ["metas", local.objetivos || []],
    ["flash", (local.historico || []).map(function (h) {
      return { id: h.id, mes: h.mes, flashTotal: h.flashTotal, gastoAlim: h.gastoAlim };
    })]
  ];
  plan.forEach(function (pair) {
    var col = pair[0], arr = pair[1];
    var keep = [];
    arr.forEach(function (item) {
      if (!item || !item.id) return;
      keep.push(item.id);
      jobs.push(fs.setDoc(
        fs.doc(db, base, col, item.id),
        Object.assign({}, item, { atualizadoEm: Date.now() }),
        { merge: true }
      ));
    });
    (ctx.ids[col] || []).forEach(function (oldId) {
      if (keep.indexOf(oldId) < 0) jobs.push(fs.deleteDoc(fs.doc(db, base, col, oldId)));
    });
    ctx.ids[col] = keep;
  });
  jobs.push(fs.setDoc(fs.doc(db, base, "config", "main"), {
    salarioRodrigo: Number(local.salarios && local.salarios.rod) || 0,
    salarioBrenda: Number(local.salarios && local.salarios.bre) || 0,
    mesReferencia: local.mes || "",
    reservaAcumulada: Number(local.reserva) || 0,
    flashRodrigo: Number(local.flash && local.flash.rod) || 0,
    flashBrenda: Number(local.flash && local.flash.bre) || 0,
    gastoAlimentacao: Number(local.gastoAlim) || 0,
    atualizadoEm: Date.now()
  }, { merge: true }));
  await Promise.all(jobs);
}

export async function disconnect() {
  if (!ctx) return;
  (ctx.unsubs || []).forEach(function (u) { try { u(); } catch (e) {} });
  try { if (ctx.auth && ctx.auth.signOut) await ctx.auth.signOut(); } catch (e) {}
  ctx = null;
}