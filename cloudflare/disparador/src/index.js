// Disparador del mensajero de NicoPrensa.
// 1) Lanza el workflow de GitHub "Candidatos del día" sin depender del reloj de GitHub.
// 2) Más tarde revisa que la edición del día se haya publicado.
// Si algo sale mal, avisa por Telegram.

const URL_GITHUB =
  "https://api.github.com/repos/nikporras/NicoPrensa/actions/workflows/candidatos.yml/dispatches";
const URL_DATOS = "https://raw.githubusercontent.com/nikporras/NicoPrensa/main/data/";

// Cloudflare solo entiende horas UTC y Londres cambia de hora en verano.
// Por eso cada cosa tiene dos horarios (uno por estación) y aquí se decide
// cuál vale hoy mirando la hora real de Londres.
const HORA_MENSAJERO = 7; // 07:20 de Londres: lanzar el mensajero
const HORA_REVISION = 8;  // 08:45 de Londres: revisar que la edición salió

async function lanzar(env) {
  if (!env.GH_TOKEN) {
    return { ok: false, status: 0, detalle: "falta el secreto GH_TOKEN" };
  }
  const r = await fetch(URL_GITHUB, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.GH_TOKEN}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "nicoprensa-disparador",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ ref: "main" }),
  });
  // 204 = GitHub aceptó y el workflow arranca.
  const detalle = r.status === 204 ? "" : (await r.text()).slice(0, 300);
  return { ok: r.status === 204, status: r.status, detalle, vence: vencimiento(r) };
}

// GitHub dice en cada respuesta cuándo caduca el token. Devuelve { fecha, dias } o null.
function vencimiento(respuesta) {
  const crudo = respuesta.headers.get("github-authentication-token-expiration");
  if (!crudo) return null;
  // Llega como "2027-02-27 07:00:00 UTC" o "2027-02-27 07:00:00 +0000".
  const t = Date.parse(crudo.replace(" UTC", "Z").replace(/ ([+-]\d{4})$/, "$1").replace(" ", "T"));
  if (isNaN(t)) return null;
  return { fecha: new Date(t).toISOString().slice(0, 10), dias: Math.floor((t - Date.now()) / 86400000) };
}

// Consulta sin efectos (no lanza nada) para saber cuándo caduca el token.
async function consultarToken(env) {
  const r = await fetch("https://api.github.com/repos/nikporras/NicoPrensa/actions/workflows", {
    headers: {
      Authorization: `Bearer ${env.GH_TOKEN}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "nicoprensa-disparador",
    },
  });
  return { status: r.status, vence: vencimiento(r) };
}

// Días antes del vencimiento en los que se avisa por Telegram.
const AVISAR_FALTANDO = [14, 7, 3, 2, 1, 0];

async function avisar(env, texto) {
  // Se quitan espacios y saltos de línea que se cuelan al pegar los secretos.
  const token = (env.TELEGRAM_TOKEN || "").replace(/\s/g, "");
  const chat = (env.TELEGRAM_CHAT || "").replace(/\s/g, "");
  if (!token || !chat) {
    console.log(`Sin Telegram configurado. Aviso: ${texto}`);
    return "sin configurar";
  }
  const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chat, text: texto }),
  });
  const detalle = r.ok ? "" : (await r.text()).slice(0, 200);
  console.log(`Telegram respondió ${r.status} ${detalle}`);
  return `${r.status} ${detalle}`.trim();
}

// Hora (0 a 23) de Londres en un instante dado.
function horaLondres(instante) {
  const h = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", hour12: false })
    .format(new Date(instante));
  return Number(h) % 24;
}

// Fecha de hoy en Londres, como 2026-11-29.
function hoy() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(new Date());
}

async function existe(archivo) {
  const r = await fetch(URL_DATOS + archivo, { headers: { "User-Agent": "nicoprensa-disparador" } });
  return r.status === 200;
}

async function revisar(env) {
  const fecha = hoy();
  const faltas = [];
  if (!(await existe(`candidatos/resumen-${fecha}.md`))) faltas.push("el mensajero no dejó candidatos");
  if (!(await existe(`${fecha}.json`))) faltas.push("la edición no se publicó en la página");
  else if (!(await existe(`mensajes/${fecha}.txt`))) faltas.push("la edición se publicó pero no se guardó el mensaje");
  console.log(`Revisión ${fecha}: ${faltas.length ? faltas.join("; ") : "todo bien"}`);
  if (faltas.length) await avisar(env, `⚠️ NicoPrensa ${fecha}: ${faltas.join("; ")}.`);
}

export default {
  // Lo llama el cron de Cloudflare.
  async scheduled(evento, env, ctx) {
    const hora = horaLondres(evento.scheduledTime || Date.now());
    const esRevision = evento.cron.startsWith("45 ");
    if (esRevision) {
      if (hora === HORA_REVISION) return revisar(env);
      console.log(`Revisión: no toca a esta hora (Londres ${hora}h)`);
      return;
    }
    if (hora !== HORA_MENSAJERO) {
      console.log(`Mensajero: no toca a esta hora (Londres ${hora}h)`);
      return;
    }

    let res = await lanzar(env);
    console.log(`GitHub respondió ${res.status} ${res.detalle}`);
    if (!res.ok && res.status !== 401 && res.status !== 403 && res.status !== 404) {
      // Un tropiezo pasajero: se espera un poco y se intenta una vez más.
      await new Promise((listo) => setTimeout(listo, 20000));
      res = await lanzar(env);
      console.log(`Segundo intento: GitHub respondió ${res.status} ${res.detalle}`);
    }
    if (!res.ok) {
      await avisar(env, `⚠️ NicoPrensa: no se pudo lanzar el mensajero. GitHub respondió ${res.status} ${res.detalle}`);
      throw new Error(`No se pudo lanzar el workflow (${res.status})`);
    }
    if (res.vence) {
      console.log(`El token de GitHub caduca el ${res.vence.fecha} (faltan ${res.vence.dias} días)`);
      if (AVISAR_FALTANDO.includes(res.vence.dias)) {
        await avisar(env, `⏳ NicoPrensa: el token de GitHub del disparador caduca el ${res.vence.fecha} (faltan ${res.vence.dias} días). Crea uno nuevo en GitHub (Actions: lectura y escritura, solo NicoPrensa) y reemplaza GH_TOKEN en Cloudflare.`);
      }
    }
  },

  // Solo para pruebas: /?clave=...  (añade &probar=telegram, &probar=revision o &probar=token para esas pruebas)
  async fetch(peticion, env) {
    const datos = new URL(peticion.url).searchParams;
    if (!env.CLAVE || datos.get("clave") !== env.CLAVE) {
      return new Response("No encontrado", { status: 404 });
    }
    if (datos.get("probar") === "telegram") {
      const tg = await avisar(env, "✅ NicoPrensa: prueba de aviso desde el disparador.");
      return new Response(`Telegram respondió: ${tg}`);
    }
    if (datos.get("probar") === "token") {
      const t = await consultarToken(env);
      return new Response(t.vence
        ? `El token caduca el ${t.vence.fecha} (faltan ${t.vence.dias} días). GitHub respondió ${t.status}`
        : `GitHub respondió ${t.status} y no dijo fecha de caducidad (el token no caduca o no es válido)`);
    }
    if (datos.get("probar") === "revision") {
      await revisar(env);
      return new Response("OK: revisión hecha, mira los logs");
    }
    const res = await lanzar(env);
    console.log(`Prueba manual: GitHub respondió ${res.status} ${res.detalle}`);
    if (res.ok) return new Response("OK: workflow lanzado");
    return new Response(`ERROR ${res.status}: ${res.detalle}`, { status: 502 });
  },
};
