// Disparador del mensajero de NicoPrensa.
// Lanza el workflow de GitHub "Candidatos del día" sin depender del reloj de GitHub.

const URL_GITHUB =
  "https://api.github.com/repos/nikporras/NicoPrensa/actions/workflows/candidatos.yml/dispatches";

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
  return { ok: r.status === 204, status: r.status, detalle };
}

export default {
  // Lo llama el cron de Cloudflare.
  async scheduled(evento, env, ctx) {
    let res = await lanzar(env);
    console.log(`GitHub respondió ${res.status} ${res.detalle}`);
    if (!res.ok && res.status !== 401 && res.status !== 403 && res.status !== 404) {
      // Un tropiezo pasajero: se espera un poco y se intenta una vez más.
      await new Promise((listo) => setTimeout(listo, 20000));
      res = await lanzar(env);
      console.log(`Segundo intento: GitHub respondió ${res.status} ${res.detalle}`);
    }
    if (!res.ok) throw new Error(`No se pudo lanzar el workflow (${res.status})`);
  },

  // Solo para pruebas: https://disparador.<tu-subdominio>.workers.dev/?clave=...
  async fetch(peticion, env) {
    const clave = new URL(peticion.url).searchParams.get("clave");
    if (!env.CLAVE || clave !== env.CLAVE) {
      return new Response("No encontrado", { status: 404 });
    }
    const res = await lanzar(env);
    console.log(`Prueba manual: GitHub respondió ${res.status} ${res.detalle}`);
    if (res.ok) return new Response("OK: workflow lanzado");
    return new Response(`ERROR ${res.status}: ${res.detalle}`, { status: 502 });
  },
};
