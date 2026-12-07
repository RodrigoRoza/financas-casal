/* src/firebase.js
   Autenticacao (e-mail/senha e Google) e sincronizacao em tempo real.
   A configuracao vem da tela de ajustes do app: nenhuma credencial no codigo. */

const SDK = "https://www.gstatic.com/firebasejs/10.12.2";
const COLLECTIONS = ["despesas", "compras", "metas", "flash"];

var ctx = null;

var CFG_APPCHECK_KEY = "";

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
    import(SDK + "/firebase-firestore.js"),
    import(SDK + "/firebase-app-check.js")
  ]);
}

function traduzErro(e) {
  var c = (e && e.code) || "";
  var map = {
    "auth/invalid-credential": "E-mail ou senha incorretos.",
    "auth/wrong-password": "E-mail ou senha incorretos.",
    "auth/user-not-found": "Conta nao encontrada. Use Criar conta ou o Google.",
    "auth/email-already-in-use": "Este e-mail ja tem conta. Use Entrar.",
    "auth/weak-password": "Senha muito curta (minimo 6 caracteres).",
    "auth/invalid-email": "E-mail invalido.",
    "auth/operation-not-allowed": "Ative este metodo de login no console do Firebase.",
    "auth/network-request-failed": "Sem conexao com a internet.",
    "auth/unauthorized-domain": "Dominio nao autorizado. Cadastre-o em Authentication, Dominios autorizados.",
    "auth/popup-blocked": "O navegador bloqueou a janela do Google. Permita pop-ups e tente de novo.",
    "auth/popup-closed-by-user": "Janela do Google fechada antes de concluir.",
    "auth/cancelled-popup-request": "Login cancelado.",
    "auth/account-exists-with-different-credential": "Este e-mail ja existe com senha. Entre com e-mail e senha.",
    "auth/configuration-not-found": "Projeto do Firebase nao encontrado. Confira apiKey e projectId.",
    "permission-denied": "Sem permissao. Revise as regras do Firestore."
  };
  return map[c] || (e && e.message) || "Falha ao conectar.";
}

export function isReady() { return !!(ctx && ctx.ready); }

async function boot(cfg) {
  var mods;
  try { mods = await loadSdk(); }
  catch (e) { throw new Error("Nao foi possivel carregar o Firebase. Verifique a internet."); }
  var appMod = mods[0], authMod = mods[1], fsMod = mods[2], acMod = mods[3];
  var name = "financas-" + (cfg.projectId || "app");
  var app = appMod.getApps().filter(function (a) { return a.name === name; })[0]
    || appMod.initializeApp(cfg, name);
  try {
    if (CFG_APPCHECK_KEY) {
      acMod.initializeAppCheck(app, {
        provider: new acMod.ReCaptchaEnterpriseProvider(CFG_APPCHECK_KEY),
        isTokenAutoRefreshEnabled: true
      });
    }
  } catch (e) {}

  var auth = authMod.getAuth(app);
  var db;
  try {
    db = fsMod.initializeFirestore(app, {
      localCache: fsMod.persistentLocalCache({ tabManager: fsMod.persistentMultipleTabManager() })
    });
  } catch (e) { db = fsMod.getFirestore(app); }
  return { appMod: appMod, authMod: authMod, fsMod: fsMod, app: app, auth: auth, db: db };
}

// Resolve no primeiro estado de autenticacao: sessao restaurada ou null.
function firstUser(authMod, auth) {
  return new Promise(function (resolve) {
    var unsub = null;
    var done = function (u) {
      if (unsub) { try { unsub(); } catch (e) {} }
      resolve(u || null);
    };
    try { unsub = authMod.onAuthStateChanged(auth, done, function () { resolve(null); }); }
    catch (e) { resolve(null); }
  });
}

async function attach(env, coupleCode, handlers) {
  handlers = handlers || {};
  var onStatus = handlers.onStatus || function () {};
  var onState = handlers.onState || function () {};
  var getLocal = handlers.getLocalState || function () { return null; };
  var fsMod = env.fsMod;

  var cid = await coupleId(coupleCode);
  var base = "casais/" + cid;

  ctx = {
    authMod: env.authMod, auth: env.auth, db: env.db, fs: fsMod,
    base: base, ids: {}, seen: {}, stateApplied: false, ready: false, unsubs: []
  };

  var data = { despesas: [], compras: [], metas: [], flash: [] };
  var seen = { despesas: false, compras: false, metas: false, flash: false, config: false };
  var conf = null;
  var timer = null;
  var migrated = false;

  function allSeen() {
    return COLLECTIONS.every(function (c) { return seen[c]; });
  }

  function emit() {
    clearTimeout(timer);
    timer = setTimeout(function () {
      if (!allSeen()) return;
      var out = {
        despesas: data.despesas,
        compras: data.compras,
        objetivos: data.metas,
        historico: data.flash
      };
      if (conf) out.config = conf;
      onState(out);
      ctx.stateApplied = true;
      onStatus("ok", "Sincronizado");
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
    return fsMod.onSnapshot(fsMod.collection(env.db, base, col), function (snap) {
      var arr = [];
      snap.forEach(function (d) {
        var v = d.data() || {};
        v.id = d.id;
        arr.push(v);
      });
      data[col] = arr;
      ctx.ids[col] = arr.map(function (x) { return x.id; });
      ctx.seen[col] = true;
      seen[col] = true;
      emit();
    }, function (err) {
      ctx.seen[col] = false;
      seen[col] = false;
      var msg = (err && err.code === "permission-denied")
        ? "Sem permissao. Revise as regras do Firestore."
        : "Erro de conexao.";
      onStatus("err", msg);
    });
  }

  ctx.unsubs = [
    listen("despesas"),
    listen("compras"),
    listen("metas"),
    listen("flash"),
    fsMod.onSnapshot(fsMod.doc(env.db, base, "config", "main"), function (d) {
      conf = d.exists() ? d.data() : null;
      seen.config = true;
      emit();
    }, function () { seen.config = true; })
  ];

  ctx.ready = true;
  return ctx;
}

export async function connect(opts, handlers) {
  handlers = handlers || {};
  var onStatus = handlers.onStatus || function () {};
  onStatus("connecting", "Conectando");

  var env = await boot(opts.config || {});

  try {
    if (opts.mode === "google") {
      var provider = new env.authMod.GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      try {
        await env.authMod.signInWithPopup(env.auth, provider);
      } catch (pe) {
        var pc = (pe && pe.code) || "";
        if (pc === "auth/popup-blocked" || pc === "auth/operation-not-supported-in-this-environment") {
          await env.authMod.signInWithRedirect(env.auth, provider);
          onStatus("err", "Conclua o login na janela do Google.");
          return null;
        }
        throw pe;
      }
    } else if (opts.mode === "up") {
      await env.authMod.createUserWithEmailAndPassword(env.auth, opts.email, opts.password);
    } else {
      await env.authMod.signInWithEmailAndPassword(env.auth, opts.email, opts.password);
    }
  } catch (e) {
    throw new Error(traduzErro(e));
  }

  return attach(env, opts.coupleCode, handlers);
}

// Reaproveita a sessao ja salva no aparelho, sem pedir login de novo.
export async function resume(opts, handlers) {
  handlers = handlers || {};
  var onStatus = handlers.onStatus || function () {};
  if (!opts || !opts.config || !opts.config.apiKey) return false;

  var env;
  try { env = await boot(opts.config); } catch (e) { return false; }

  try { await env.authMod.getRedirectResult(env.auth); } catch (e) {}

  var user = env.auth.currentUser || await firstUser(env.authMod, env.auth);
  if (!user) return false;

  onStatus("connecting", "Conectando");
  await attach(env, opts.coupleCode, handlers);
  return true;
}

export async function push(local) {
  if (!ctx || !ctx.ready || !local) return;
  var fs = ctx.fs, db = ctx.db, base = ctx.base;

  var plan = [
    ["despesas", local.despesas || []],
    ["compras", local.compras || []],
    ["metas", local.objetivos || []],
    ["flash", (local.historico || []).map(function (h) {
      return { id: h.id, mes: h.mes, flashTotal: h.flashTotal, gastoAlim: h.gastoAlim };
    })]
  ];

  for (var i = 0; i < plan.length; i++) {
    var col = plan[i][0], arr = plan[i][1];
    var keep = [], jobs = [];

    arr.forEach(function (item) {
      if (!item || !item.id) return;
      keep.push(item.id);
      jobs.push(fs.setDoc(
        fs.doc(db, base, col, item.id),
        Object.assign({}, item, { atualizadoEm: Date.now() }),
        { merge: true }
      ));
    });

    // SO apaga depois que a nuvem ja hidratou o estado local desta colecao.
    var podeApagar = ctx.stateApplied === true && ctx.seen[col] === true;
    if (podeApagar) {
      (ctx.ids[col] || []).forEach(function (oldId) {
        if (keep.indexOf(oldId) < 0) jobs.push(fs.deleteDoc(fs.doc(db, base, col, oldId)));
      });
    }

    await Promise.all(jobs);
    if (podeApagar) ctx.ids[col] = keep;
  }

  await fs.setDoc(fs.doc(db, base, "config", "main"), {
    salarioRodrigo: Number(local.salarios && local.salarios.rod) || 0,
    salarioBrenda: Number(local.salarios && local.salarios.bre) || 0,
    mesReferencia: local.mes || "",
    reservaAcumulada: Number(local.reserva) || 0,
    flashRodrigo: Number(local.flash && local.flash.rod) || 0,
    flashBrenda: Number(local.flash && local.flash.bre) || 0,
    gastoAlimentacao: Number(local.gastoAlim) || 0,
    atualizadoEm: Date.now()
  }, { merge: true });
}

export async function disconnect() {
  if (!ctx) return;
  (ctx.unsubs || []).forEach(function (u) { try { u(); } catch (e) {} });
  try { if (ctx.authMod && ctx.auth) await ctx.authMod.signOut(ctx.auth); } catch (e) {}
  ctx = null;
}