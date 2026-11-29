(function () {
  "use strict";
  var app = document.getElementById("app");
  var menu = document.getElementById("menu");
  var menuBtn = document.getElementById("menuBtn");
  var list = document.getElementById("menuList");
  var DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
  var MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  var NIVEL = { alta: "Alta", media: "Media", baja: "Baja" };
  var LANG = { en: "en inglés", pt: "en portugués" };
  var FUENTES = {
    "semana.com": "Semana", "eltiempo.com": "El Tiempo", "elespectador.com": "El Espectador", "elcolombiano.com": "El Colombiano",
    "larepublica.co": "La República", "portafolio.co": "Portafolio", "infobae.com": "Infobae", "elpais.com": "El País",
    "bbc.com": "BBC", "bbc.co.uk": "BBC", "theguardian.com": "The Guardian", "cnbc.com": "CNBC", "reuters.com": "Reuters",
    "apnews.com": "AP", "cnn.com": "CNN", "cnnespanol.cnn.com": "CNN en Español", "kyivpost.com": "Kyiv Post",
    "g1.globo.com": "G1", "folha.uol.com.br": "Folha", "estadao.com.br": "Estadão", "uol.com.br": "UOL",
    "xataka.com": "Xataka", "3djuegos.com": "3DJuegos", "vandal.elespanol.com": "Vandal", "sensacine.com": "Sensacine",
    "marca.com": "Marca", "as.com": "AS", "espn.com": "ESPN", "winsports.co": "Win Sports", "futbolred.com": "Futbolred"
  };
  // Ciudades de la familia: debajo del clima se muestran las que no son la tuya.
  var CIUDADES = [
    { nombre: "Londres", lat: 51.5074, lon: -0.1278 },
    { nombre: "Bogotá", lat: 4.711, lon: -74.0721 },
    { nombre: "São Paulo", lat: -23.5505, lon: -46.6333 }
  ];

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }
  function fechaLarga(iso) {
    var p = String(iso).split("-").map(Number);
    var d = new Date(p[0], p[1] - 1, p[2]);
    return DIAS[d.getDay()] + " " + p[2] + " de " + MESES[p[1] - 1] + " de " + p[0];
  }
  function mayus(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function cargar(url, opts) {
    return fetch(url, opts || { cache: "no-cache" }).then(function (r) {
      if (!r.ok) throw new Error(String(r.status));
      return r.json();
    });
  }
  // Lo ya pedido se guarda mientras la página esté abierta: cambiar de día no vuelve a descargarlo.
  var memoria = {};
  function recordarPedido(clave, pedir) {
    if (!memoria[clave]) memoria[clave] = pedir().catch(function (e) { delete memoria[clave]; throw e; });
    return memoria[clave];
  }
  function esHttps(u) { return /^https:\/\//i.test(String(u || "")); }
  function error() {
    app.textContent = "";
    app.appendChild(el("p", "note", "No pudimos cargar esta edición. Revisa tu conexión y vuelve a abrir la página."));
  }
  function plural(n) { return n + (n === 1 ? " noticia" : " noticias"); }
  function fuente(url) {
    try {
      var h = new URL(url).hostname.replace(/^www\./, "");
      if (FUENTES[h]) return FUENTES[h];
      var partes = h.split(".");
      for (var i = 1; i < partes.length - 1; i++) {
        var base = partes.slice(i).join(".");
        if (FUENTES[base]) return FUENTES[base];
      }
      return mayus(partes[0]);
    } catch (e) { return ""; }
  }
  // Ediciones nuevas: cuántos medios traen la noticia. Ediciones viejas: confirmada o una fuente.
  function etiqueta(st) {
    if (typeof st.medios === "number" && st.medios > 0) {
      var clase = st.medios >= 5 ? "big" : st.medios >= 2 ? "mid" : "few";
      return el("span", "chip " + clase, st.medios + (st.medios === 1 ? " medio" : " medios"));
    }
    return chip(st.verified);
  }
  function chip(verificada) {
    return el("span", "chip " + (verificada ? "ok" : "one"), verificada ? "Confirmada" : "Una fuente");
  }
  function boton(cls, url) {
    var a = el("a", cls, "Leer noticia");
    a.href = url;
    a.target = "_blank";
    a.rel = "noopener";
    return a;
  }
  function momento(h) { return h >= 5 && h < 12 ? 0 : h >= 12 && h < 19 ? 1 : 2; }

  /* ---------- Saludo ---------- */
  function saludo(ed, esUltima) {
    var s = el("section", "hello a-hello");
    if (esUltima) {
      var h1 = el("h1", "", ["Buenos días", "Buenas tardes", "Buenas noches"][momento(new Date().getHours())]);
      h1.id = "saludo";
      s.appendChild(h1);
      s.appendChild(el("p", "", "Esto es lo que pasa hoy."));
    } else {
      s.appendChild(el("span", "past", "Edición anterior"));
      s.appendChild(el("h1", "", mayus(fechaLarga(ed.date).replace(/ de \d{4}$/, ""))));
      s.appendChild(el("p", "", ed.title));
    }
    var when = el("p", "when", mayus(fechaLarga(ed.date)));
    when.id = "cuando";
    s.appendChild(when);
    return s;
  }

  /* ---------- Carrusel ---------- */
  function dividir(texto) {
    var m = String(texto).match(/^(.{30,}?[.:])\s+(.+)$/);
    if (m) return [m[1].replace(/[.:]$/, ""), mayus(m[2])];
    return [texto, ""];
  }
  function carrusel(sec, secciones) {
    var g = el("section", "group a-top");
    g.setAttribute("aria-label", sec.title);
    var total = (sec.stories || []).length;
    var cabeza = el("p", "lead lead-row");
    cabeza.appendChild(el("span", "", "Lo más importante del día"));
    var cuenta = el("span", "count", "1 de " + total);
    if (total > 1) cabeza.appendChild(cuenta);
    g.appendChild(cabeza);
    var rail = el("div", "rail");
    // Cada tarjeta deja asomar la siguiente, para que se note que se puede deslizar.
    function paso() { var c = rail.firstElementChild; return c ? c.offsetWidth + 12 : rail.clientWidth; }
    function ir(i) { rail.scrollTo({ left: Math.max(0, Math.min(total - 1, i)) * paso(), behavior: "smooth" }); }
    function actual() {
      if (rail.scrollLeft >= rail.scrollWidth - rail.clientWidth - 4) return total - 1;
      return Math.round(rail.scrollLeft / Math.max(1, paso()));
    }
    var dots = el("div", "dots");
    (sec.stories || []).forEach(function (st, i) {
      var c = el("article", "story-card art-" + (i % 3));
      var partes = dividir(st.text);
      var src = esHttps(st.url) ? fuente(st.url) : "";
      if (LANG[st.lang]) src += (src ? " · " : "") + LANG[st.lang];
      // Arriba del medio va la categoría de la noticia (⚽ Fútbol, 🏛️ Política...), si la edición la trae.
      var cat = (secciones || {})[st.seccion];
      if (cat) c.appendChild(el("span", "cat", cat.emoji + " " + cat.title));
      if (src) c.appendChild(el("span", "src", src));
      c.appendChild(el("h3", "", partes[0]));
      if (partes[1]) c.appendChild(el("p", "more", partes[1]));
      var row = el("div", "row");
      row.appendChild(etiqueta(st));
      if (esHttps(st.url)) row.appendChild(boton("ghost", st.url));
      c.appendChild(row);
      rail.appendChild(c);
      var d = el("button");
      d.type = "button";
      d.setAttribute("aria-label", "Noticia " + (i + 1) + " de " + sec.stories.length);
      if (i === 0) d.setAttribute("aria-current", "true");
      d.addEventListener("click", function () { ir(i); });
      dots.appendChild(d);
    });
    rail.addEventListener("scroll", function () {
      var i = actual();
      cuenta.textContent = (i + 1) + " de " + total;
      atras.disabled = i === 0;
      adelante.disabled = i === total - 1;
      Array.prototype.forEach.call(dots.children, function (d, k) {
        if (k === i) d.setAttribute("aria-current", "true"); else d.removeAttribute("aria-current");
      });
    }, { passive: true });
    g.appendChild(rail);
    var atras = el("button", "nav", "‹");
    atras.type = "button";
    atras.setAttribute("aria-label", "Noticia anterior");
    atras.disabled = true;
    atras.addEventListener("click", function () { ir(actual() - 1); });
    var adelante = el("button", "nav", "›");
    adelante.type = "button";
    adelante.setAttribute("aria-label", "Noticia siguiente");
    adelante.addEventListener("click", function () { ir(actual() + 1); });
    if (total > 1) {
      var pie = el("div", "rail-foot");
      pie.appendChild(atras);
      pie.appendChild(dots);
      pie.appendChild(adelante);
      g.appendChild(pie);
    }
    return g;
  }

  /* ---------- Tarjetas rápidas ---------- */
  function enPocas(items) {
    var c = el("section", "card a-brief");
    c.appendChild(el("h2", "", "En pocas palabras"));
    var ul = el("ul", "brief");
    items.forEach(function (r) {
      var li = el("li");
      li.appendChild(el("span", "e", r.emoji));
      li.appendChild(el("span", "", r.text));
      ul.appendChild(li);
    });
    c.appendChild(ul);
    return c;
  }
  function numero(s) {
    var t = String(s || "").replace(/[^\d.,]/g, "").replace(/\./g, "").replace(",", ".");
    var n = parseFloat(t);
    return isNaN(n) ? null : n;
  }
  function tasas(rates) {
    var c = el("section", "card a-rates");
    c.appendChild(el("h2", "", "Tasas de hoy"));
    var dl = el("dl", "rates");
    var cajas = {};
    [["dolar", "Dólar TRM"], ["libra", "Libra"], ["real", "£ a real"]].forEach(function (x) {
      var w = el("div", "rate");
      w.appendChild(el("dt", "", x[1]));
      var val = (rates && rates[x[0]]) || "No disponible";
      var n = numero(val);
      // Los pesos se muestran sin centavos para que quepan en el celular.
      if (n !== null && n >= 1000) val = val.replace(/,\d+\s*$/, "");
      var dd = el("dd", "", val);
      dd.title = (rates && rates[x[0]]) || "";
      w.appendChild(dd);
      dl.appendChild(w);
      cajas[x[0]] = dd;
    });
    c.appendChild(dl);
    c.comparar = function (antes) {
      Object.keys(cajas).forEach(function (k) {
        var a = numero(antes && antes[k]), b = numero(rates && rates[k]);
        if (a === null || b === null || !a) return;
        var p = (b - a) / a * 100;
        // Cuánto subió o bajó en plata (pesos sin centavos, reales con dos decimales) y en porcentaje.
        var d = Math.abs(b - a);
        var enReales = /R\$/.test(rates[k]);
        var plata = enReales
          ? "R$ " + d.toFixed(2).replace(".", ",")
          : "$" + Math.round(d).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
        var txt = Math.abs(p) < 0.05 ? "= igual"
          : (p > 0 ? "▲ " : "▼ ") + Math.abs(p).toFixed(1).replace(".", ",") + "%\n" + (p > 0 ? "+" : "-") + plata;
        var v = el("span", "var", txt);
        v.title = "Frente a la edición anterior";
        cajas[k].appendChild(v);
      });
    };
    return c;
  }

  /* ---------- Clima ---------- */
  var WMO = [
    [[0], "Despejado", "☀️", "🌙", "soleada", "despejada"],
    [[1], "Mayormente despejado", "🌤️", "🌙", "soleada", "despejada"],
    [[2], "Parcialmente nublado", "⛅", "☁️", "parcialmente nublada", "parcialmente nublada"],
    [[3], "Nublado", "☁️", "☁️", "nublada", "nublada"],
    [[45, 48], "Niebla", "🌫️", "🌫️", "con niebla", "con niebla"],
    [[51, 53, 55, 56, 57], "Llovizna", "🌦️", "🌧️", "con llovizna", "con llovizna"],
    [[61, 63, 65, 66, 67, 80, 81, 82], "Lluvia", "🌧️", "🌧️", "lluviosa", "lluviosa"],
    [[71, 73, 75, 77, 85, 86], "Nieve", "🌨️", "🌨️", "con nieve", "con nieve"],
    [[95, 96, 99], "Tormenta", "⛈️", "⛈️", "con tormenta", "con tormenta"]
  ];
  function wmo(code) {
    for (var i = 0; i < WMO.length; i++) if (WMO[i][0].indexOf(code) !== -1) return WMO[i];
    return WMO[3];
  }
  function icono(code, dia) { var w = wmo(code); return dia ? w[2] : w[3]; }
  function grados(t) { return Math.round(t) + "°"; }
  function hora12(iso) {
    var h = Number(String(iso).slice(11, 13));
    return (h % 12 || 12) + (h < 12 ? " am" : " pm");
  }
  function distancia(a, b, c, d) {
    var r = Math.PI / 180, x = (c - a) * r, y = (d - b) * r;
    var s = Math.sin(x / 2) * Math.sin(x / 2) + Math.cos(a * r) * Math.cos(c * r) * Math.sin(y / 2) * Math.sin(y / 2);
    return 12742 * Math.asin(Math.sqrt(s));
  }
  function pronostico(lats, lons) {
    var url = "https://api.open-meteo.com/v1/forecast?latitude=" + lats.join(",") + "&longitude=" + lons.join(",") +
      "&current=temperature_2m,weather_code,is_day&hourly=temperature_2m,weather_code,is_day" +
      "&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=2";
    return recordarPedido(url, function () {
      return cargar(url, {}).then(function (r) { return Array.isArray(r) ? r : [r]; });
    });
  }
  function nombreLugar(lat, lon) {
    return cargar("https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=" + lat + "&longitude=" + lon + "&localityLanguage=es", {})
      .then(function (r) { return r.city || r.locality || r.principalSubdivision || "Tu ubicación"; })
      .catch(function () { return "Tu ubicación"; });
  }
  function ciudadesBox(cercana) {
    var otras = CIUDADES.filter(function (c) { return c !== cercana; });
    var box = el("div", "cities");
    if (otras.length > 2) box.className += " three";
    pronostico(otras.map(function (c) { return c.lat; }), otras.map(function (c) { return c.lon; })).then(function (rs) {
      rs.forEach(function (r, i) {
        var cur = r.current;
        var d = el("div", "city");
        d.appendChild(el("span", "i", icono(cur.weather_code, cur.is_day)));
        var t = el("div");
        t.appendChild(el("b", "", grados(cur.temperature_2m)));
        t.appendChild(el("span", "", otras[i].nombre));
        d.appendChild(t);
        box.appendChild(d);
      });
    }).catch(function () { box.hidden = true; });
    return box;
  }
  function clima() {
    var g = el("section", "group a-weather");
    var lead = el("p", "lead", "¿Qué tiempo hace donde estás?");
    var c = el("div", "card weather");
    var h2 = el("h2", "", "El tiempo");
    var lugar = el("small");
    lugar.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-6.5-6.1-6.5-11a6.5 6.5 0 0 1 13 0c0 4.9-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/></svg>';
    var lugarTxt = el("span");
    lugar.appendChild(lugarTxt);
    lugar.hidden = true;
    h2.appendChild(lugar);
    c.appendChild(h2);
    var cuerpo = el("div");
    c.appendChild(cuerpo);
    g.appendChild(lead);
    g.appendChild(c);

    // La ubicación se guarda en este teléfono para no volver a pedirla en cada visita.
    function recordar(lat, lon) {
      try { localStorage.setItem("nicoprensa-ubicacion", JSON.stringify({ lat: lat, lon: lon })); } catch (e) {}
    }
    function recordada() {
      try {
        var u = JSON.parse(localStorage.getItem("nicoprensa-ubicacion") || "null");
        return u && typeof u.lat === "number" && typeof u.lon === "number" ? u : null;
      } catch (e) { return null; }
    }
    function pedir() {
      if (!navigator.geolocation) return sinPermiso("Este navegador no puede compartir la ubicación.");
      btn.disabled = true;
      btn.textContent = "Buscando tu ubicación…";
      navigator.geolocation.getCurrentPosition(function (pos) {
        recordar(pos.coords.latitude, pos.coords.longitude);
        mostrar(pos.coords.latitude, pos.coords.longitude);
      }, function (e) {
        sinPermiso(e && e.code === 1
          ? "No diste permiso de ubicación. Puedes activarlo en los ajustes del navegador para este sitio."
          : "No pudimos encontrar tu ubicación. Inténtalo de nuevo.");
      }, { enableHighAccuracy: false, timeout: 15000, maximumAge: 1800000 });
    }
    function sinPermiso(msg) {
      cuerpo.textContent = "";
      cuerpo.appendChild(el("p", "", msg));
      btn.disabled = false;
      btn.textContent = "Usar mi ubicación";
      cuerpo.appendChild(btn);
      cuerpo.appendChild(ciudadesBox(null));
    }
    function mostrar(lat, lon) {
      var cercana = null;
      CIUDADES.forEach(function (ci) { if (distancia(lat, lon, ci.lat, ci.lon) < 150) cercana = ci; });
      Promise.all([pronostico([lat], [lon]), cercana ? Promise.resolve(cercana.nombre) : nombreLugar(lat, lon)]).then(function (res) {
        var r = res[0][0], nombre = res[1];
        var cur = r.current, w = wmo(cur.weather_code);
        var horaLocal = Number(String(cur.time).slice(11, 13));
        var m = momento(horaLocal);
        var saludo = document.getElementById("saludo");
        if (saludo) saludo.textContent = ["Mañana", "Tarde", "Noche"][m] + " " + (cur.is_day ? w[4] : w[5]);
        var cuando = document.getElementById("cuando");
        if (cuando && !cuando.dataset.t) { cuando.dataset.t = "1"; cuando.textContent += " · " + grados(cur.temperature_2m) + " en " + nombre; }
        lead.textContent = w[1] + " en " + nombre + ". Máxima " + grados(r.daily.temperature_2m_max[0]) + "C, mínima " + grados(r.daily.temperature_2m_min[0]) + "C.";
        lugarTxt.textContent = nombre;
        lugar.hidden = false;
        cuerpo.textContent = "";
        var hrs = el("div", "hours");
        var desde = r.hourly.time.indexOf(String(cur.time).slice(0, 13) + ":00");
        if (desde < 0) desde = 0;
        for (var i = desde; i < desde + 6 && i < r.hourly.time.length; i++) {
          var d = el("div");
          d.appendChild(el("span", "", i === desde ? "Ahora" : hora12(r.hourly.time[i])));
          d.appendChild(el("span", "i", icono(r.hourly.weather_code[i], r.hourly.is_day[i])));
          d.appendChild(el("b", "", grados(i === desde ? cur.temperature_2m : r.hourly.temperature_2m[i])));
          hrs.appendChild(d);
        }
        cuerpo.appendChild(hrs);
        cuerpo.appendChild(ciudadesBox(cercana));
        var otra = el("button", "relocate", "Actualizar mi ubicación");
        otra.type = "button";
        otra.addEventListener("click", function () { otra.disabled = true; otra.textContent = "Buscando tu ubicación…"; pedir(); });
        cuerpo.appendChild(otra);
      }).catch(function () { sinPermiso("No pudimos cargar el clima. Inténtalo de nuevo."); });
    }

    var btn = el("button", "locbtn", "Usar mi ubicación");
    btn.type = "button";
    btn.addEventListener("click", pedir);
    cuerpo.appendChild(el("p", "", "Comparte tu ubicación para ver el clima de tu ciudad hora por hora."));
    cuerpo.appendChild(btn);
    cuerpo.appendChild(ciudadesBox(null));

    // Si ya diste permiso antes, el clima aparece solo.
    var guardada = recordada();
    if (guardada) mostrar(guardada.lat, guardada.lon);
    return g;
  }

  /* ---------- Secciones ---------- */
  function seccion(s, abierta) {
    var d = el("details", "sec c-" + s.id);
    d.id = "sec-" + s.id;
    d.open = abierta;
    var sum = el("summary");
    sum.appendChild(el("span", "ico", s.emoji));
    sum.appendChild(el("span", "t", s.title));
    sum.appendChild(el("span", "n", plural((s.stories || []).length + (s.tambien || []).length)));
    d.appendChild(sum);
    var ul = el("ul");
    (s.stories || []).forEach(function (st) {
      var li = el("li");
      li.appendChild(el("p", "", st.text));
      var meta = el("div", "meta");
      meta.appendChild(etiqueta(st));
      if (esHttps(st.url)) meta.appendChild(boton("read", st.url));
      if (LANG[st.lang]) meta.appendChild(el("span", "lang", LANG[st.lang]));
      li.appendChild(meta);
      ul.appendChild(li);
    });
    d.appendChild(ul);
    var mas = (s.tambien || []).filter(function (t) { return t && t.text && esHttps(t.url); });
    if (mas.length) {   // titulares con link, sin resumen
      var caja = el("div", "also");
      caja.appendChild(el("h4", "", "También hoy"));
      var lista = el("ul");
      mas.forEach(function (t) {
        var li = el("li");
        li.appendChild(el("p", "", t.text));
        var meta = el("div", "meta");
        meta.appendChild(etiqueta(t));
        meta.appendChild(boton("read", t.url));
        if (LANG[t.lang]) meta.appendChild(el("span", "lang", LANG[t.lang]));
        li.appendChild(meta);
        lista.appendChild(li);
      });
      caja.appendChild(lista);
      d.appendChild(caja);
    }
    return d;
  }
  function omitidas(items) {
    var d = el("details", "sec");
    d.id = "sec-omitidas";
    var sum = el("summary");
    sum.appendChild(el("span", "ico", "🗂️"));
    sum.appendChild(el("span", "t", "Lo que quedó por fuera"));
    sum.appendChild(el("span", "n", plural(items.length)));
    d.appendChild(sum);
    var ul = el("ul");
    items.forEach(function (o) {
      var li = el("li");
      li.appendChild(el("p", "", o.title));
      li.appendChild(el("p", "why", (NIVEL[o.level] ? "Importancia " + NIVEL[o.level].toLowerCase() + ". " : "") + mayus(String(o.reason || "")) + "."));
      ul.appendChild(li);
    });
    d.appendChild(ul);
    return d;
  }

  function pintar(ed, esUltima, anterior) {
    app.textContent = "";
    app.appendChild(saludo(ed, esUltima));
    var secs = ed.sections || [];
    var top = secs.filter(function (s) { return s.id === "top"; })[0];
    var resto = secs.filter(function (s) { return s !== top; });
    var porId = {};
    (ed.sections || []).forEach(function (x) { if (x.id !== "top") porId[x.id] = x; });
    if (top && top.stories && top.stories.length) app.appendChild(carrusel(top, porId));
    if (ed.resumen && ed.resumen.length) app.appendChild(enPocas(ed.resumen));
    var t = tasas(ed.rates);
    app.appendChild(t);
    if (anterior) anterior.then(function (a) { t.comparar(a.rates); }).catch(function () {});
    if (esUltima) app.appendChild(clima());
    var g = el("section", "group a-news");
    g.appendChild(el("p", "lead", "Todas las noticias"));
    var box = el("div", "secs");
    // En celular las secciones se abren y cierran. En pantallas anchas son pestañas:
    // se ve una sección a la vez, con sus noticias en varias columnas.
    var ancho = window.matchMedia("(min-width:760px)");
    var tabs = el("div", "tabs");
    tabs.setAttribute("role", "tablist");
    var paneles = [];
    function elegirTab(k) {
      paneles.forEach(function (p, n) {
        p.d.classList.toggle("active", n === k);
        p.b.setAttribute("aria-selected", String(n === k));
        if (n === k && ancho.matches) p.d.open = true;
      });
    }
    resto.forEach(function (s, i) {
      var d = seccion(s, i === 0);
      var b = el("button", "tab");
      b.type = "button";
      b.setAttribute("role", "tab");
      b.appendChild(el("span", "", s.emoji));
      b.appendChild(el("span", "", s.title));
      b.addEventListener("click", function () { elegirTab(i); });
      tabs.appendChild(b);
      paneles.push({ d: d, b: b });
      box.appendChild(d);
    });
    elegirTab(0);
    g.appendChild(tabs);
    if (ed.omitidas && ed.omitidas.length) box.appendChild(omitidas(ed.omitidas));
    g.appendChild(box);
    app.appendChild(g);
    // El pie explica las etiquetas de esta edición.
    var pie = document.getElementById("pie");
    var conMedios = secs.some(function (s) { return (s.stories || []).some(function (st) { return typeof st.medios === "number"; }); });
    if (pie) {
      pie.textContent = "";
      if (conMedios) {
        pie.appendChild(el("span", "", "El número de medios indica cuántos periódicos y portales traen la misma noticia. Cuantos más, más grande es."));
      } else {
        pie.appendChild(el("span", "chip ok", "Confirmada"));
        pie.appendChild(el("span", "", "2 o más fuentes"));
        pie.appendChild(el("span", "chip one", "Una fuente"));
        pie.appendChild(el("span", "", "sin segunda confirmación"));
      }
    }
    document.title = "NicoPrensa · " + fechaLarga(ed.date);
    window.scrollTo(0, 0);
  }

  // Calendario de ediciones: un mes a la vez, con los días que tienen edición.
  function menuDias(eds, actual) {
    var con = {};
    eds.forEach(function (e, i) { con[e.date] = i === 0 ? "./" : "?fecha=" + encodeURIComponent(e.date); });
    var meses = [];
    eds.forEach(function (e) { var c = String(e.date).slice(0, 7); if (meses.indexOf(c) < 0) meses.push(c); });
    meses.sort();
    var pos = Math.max(0, meses.indexOf(String(actual).slice(0, 7)));
    function pintarMes() {
      list.textContent = "";
      var p = meses[pos].split("-").map(Number);
      var cab = el("div", "cal-head");
      var antes = el("button", "nav", "‹");
      antes.type = "button";
      antes.setAttribute("aria-label", "Mes anterior");
      antes.disabled = pos === 0;
      antes.addEventListener("click", function () { pos -= 1; pintarMes(); });
      var despues = el("button", "nav", "›");
      despues.type = "button";
      despues.setAttribute("aria-label", "Mes siguiente");
      despues.disabled = pos === meses.length - 1;
      despues.addEventListener("click", function () { pos += 1; pintarMes(); });
      cab.appendChild(antes);
      cab.appendChild(el("strong", "", mayus(MESES[p[1] - 1]) + " " + p[0]));
      cab.appendChild(despues);
      list.appendChild(cab);
      var grid = el("div", "cal");
      ["L", "M", "X", "J", "V", "S", "D"].forEach(function (d) { grid.appendChild(el("span", "cal-dow", d)); });
      var primero = (new Date(p[0], p[1] - 1, 1).getDay() + 6) % 7;   // lunes = 0
      var dias = new Date(p[0], p[1], 0).getDate();
      for (var v = 0; v < primero; v++) grid.appendChild(el("span", "cal-empty"));
      for (var d = 1; d <= dias; d++) {
        var iso = meses[pos] + "-" + (d < 10 ? "0" + d : d);
        if (con[iso]) {
          var a = el("a", "cal-day", String(d));
          a.href = con[iso];
          (function (fecha) {
            a.addEventListener("click", function (ev) {
              if (ev.metaKey || ev.ctrlKey || ev.shiftKey) return;
              ev.preventDefault();
              menu.hidden = true;
              menuBtn.setAttribute("aria-expanded", "false");
              irA(fecha, true);
            });
          })(iso);
          a.title = fechaLarga(iso);
          if (iso === actual) a.setAttribute("aria-current", "page");
          grid.appendChild(a);
        } else {
          grid.appendChild(el("span", "cal-day off", String(d)));
        }
      }
      list.appendChild(grid);
    }
    pintarMes();
  }
  menuBtn.addEventListener("click", function () {
    menu.hidden = !menu.hidden;
    menuBtn.setAttribute("aria-expanded", String(!menu.hidden));
  });
  // Cambiar de día sin recargar la página entera.
  var ediciones = [];
  function edicion(fecha) {
    // La última edición puede cambiar durante el día; las anteriores no, y el navegador las guarda.
    var ultima = ediciones.length && fecha === ediciones[0].date;
    return recordarPedido("ed:" + fecha, function () {
      return cargar("data/" + fecha + ".json", { cache: ultima ? "no-cache" : "default" });
    });
  }
  function irA(fecha, anotar) {
    var pos = 0;
    ediciones.forEach(function (x, i) { if (x.date === fecha) pos = i; });
    var e = ediciones[pos];
    if (anotar) history.pushState({ fecha: e.date }, "", pos === 0 ? "./" : "?fecha=" + encodeURIComponent(e.date));
    menuDias(ediciones, e.date);
    var anterior = ediciones[pos + 1] ? edicion(ediciones[pos + 1].date) : null;
    return edicion(e.date).then(function (ed) { pintar(ed, pos === 0, anterior); }).catch(error);
  }
  window.addEventListener("popstate", function () {
    irA(new URLSearchParams(location.search).get("fecha"), false);
  });
  document.querySelector(".logo").addEventListener("click", function (ev) {
    if (!ediciones.length || ev.metaKey || ev.ctrlKey || ev.shiftKey) return;
    ev.preventDefault();
    irA(ediciones[0].date, true);
  });
  cargar("data/index.json").then(function (idx) {
    ediciones = idx.editions || [];
    if (!ediciones.length) throw new Error("vacío");
    return irA(new URLSearchParams(location.search).get("fecha"), false);
  }).catch(error);
})();
