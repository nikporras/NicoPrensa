# NicoPrensa

Las noticias del día en español, para leer en Londres, Colombia y Brasil.

Página: https://nikporras.github.io/NicoPrensa/

Sale una edición cada mañana, sin pasos manuales. Trae las 5 noticias principales, siete secciones (Colombia, Latinoamérica, Política, Tecnología, Videojuegos, Cine y series, Fútbol), una lista "También hoy" por sección y las tasas de cambio.

## Cómo funciona cada día

Las horas son de Londres.

| Hora | Qué pasa | Quién lo hace |
|---|---|---|
| 07:20 | Se leen unas 90 fuentes, se agrupan los titulares que hablan de lo mismo y se ordenan por importancia | El worker de Cloudflare `disparador` lanza el workflow "Candidatos del día" |
| 07:45 | Se arma la edición y se guarda en una hoja de Google | Tarea programada de Claude "Noticias diarias" |
| 08:05 | Se copia la edición de la hoja a este repo, junto con el mensaje del día | Tarea programada de Claude "NicoPrensa publicar" |
| 08:07 | Se envía el mensaje a Telegram, listo para copiar a WhatsApp | Workflow "Aviso por Telegram", al recibir el push |
| 08:45 | Se revisa que existan los candidatos, la edición y el mensaje. Solo avisa por Telegram si falta algo | El worker `disparador` |

Las instrucciones de las dos tareas de Claude no están en este repo: viven en la configuración de cada tarea programada, en claude.ai.

Son dos tareas y no una porque la que busca noticias no tiene permiso para subir a GitHub. La hoja de Google es el puente entre las dos.

## Qué hay en el repo

| Ruta | Qué es |
|---|---|
| `index.html`, `app.js`, `style.css` | La página. Es estática, sin servidor ni compilación |
| `data/AAAA-MM-DD.json` | Una edición por día |
| `data/index.json` | La lista de ediciones, de la más nueva a la más vieja |
| `data/mensajes/` | El mensaje de cada día que se envía a Telegram |
| `data/candidatos/` | Lo que recoge el mensajero. Se guardan 7 días |
| `feeds.json` | Las fuentes que lee el mensajero y sus reglas |
| `scripts/candidatos.py` | El mensajero: lee, agrupa y ordena los titulares. No usa IA |
| `scripts/evaluar.py` | Compara los candidatos con una edición ya publicada, para medir qué tan bien acierta |
| `scripts/descubrir.py` | Busca los feeds de un sitio para añadir fuentes nuevas |
| `cloudflare/disparador/` | El worker de Cloudflare que lanza el mensajero y hace la revisión |
| `.github/workflows/` | `candidatos`, `telegram`, `evaluar` y `descubrir` |

## Formato de una edición

```json
{
  "date": "2026-11-30",
  "title": "Titular principal",
  "rates": { "dolar": "$3.498,46", "libra": "$4.582,37", "real": "R$ 7,28" },
  "resumen": [{ "emoji": "🇨🇴", "text": "Un titular por sección" }],
  "sections": [
    {
      "id": "top", "emoji": "🔥", "title": "Lo más importante",
      "stories": [{ "text": "...", "url": "https://...", "verified": true, "medios": 6, "seccion": "politica" }]
    },
    {
      "id": "colombia", "emoji": "🇨🇴", "title": "Colombia",
      "stories": [{ "text": "...", "url": "https://...", "verified": true, "medios": 3 }],
      "tambien": [{ "text": "...", "url": "https://...", "medios": 2 }]
    }
  ],
  "omitidas": []
}
```

Las secciones van en este orden: `top`, `colombia`, `latam`, `politica`, `tec`, `juegos`, `cine`, `futbol`. `lang` es opcional y solo vale `en` o `pt`. `seccion` solo va en las noticias de `top`. Las ediciones antiguas no tienen `medios`, `tambien` ni `seccion`, y la página las muestra igual.

## Secretos

Ningún secreto va en el repo.

| Dónde | Nombres | Para qué |
|---|---|---|
| Worker `disparador` en Cloudflare | `GH_TOKEN`, `CLAVE`, `TELEGRAM_TOKEN`, `TELEGRAM_CHAT` | Lanzar el workflow, la prueba manual y los avisos de fallo |
| Secretos de Actions en GitHub | `TELEGRAM_TOKEN`, `TELEGRAM_CHAT` | Enviar el mensaje del día y avisar si el mensajero falla |

`GH_TOKEN` es un token de GitHub con permiso Actions (lectura y escritura) solo para este repo, y tiene fecha de vencimiento. Cuando caduque, el mensajero deja de lanzarse y llega un aviso a Telegram: hay que crear otro y reemplazarlo en Cloudflare.

## Hacerlo a mano

- **Lanzar el mensajero:** en GitHub, pestaña Actions, "Candidatos del día", botón "Run workflow". También sirve abrir `https://disparador.porras456.workers.dev/?clave=LA_CLAVE`.
- **Probar un aviso de Telegram:** la misma dirección con `&probar=telegram` al final.
- **Reenviar el último mensaje a Telegram:** Actions, "Aviso por Telegram", "Run workflow".
- **Desplegar el worker tras un cambio:** `npx wrangler deploy` dentro de `cloudflare/disparador/`. El repo manda: lo que se edite en el panel de Cloudflare se pierde en el siguiente despliegue.
- **Probar la página en local:** cualquier servidor de archivos, por ejemplo `python3 -m http.server`, y abrir `http://localhost:8000/`. Con `?fecha=2026-11-26` se abre un día concreto.

## Reglas del proyecto

- Solo servicios gratuitos.
- Los commits van directo a `main`.
- Una edición publicada no se sobrescribe sola. Si hay que corregirla, se edita su archivo a mano.
