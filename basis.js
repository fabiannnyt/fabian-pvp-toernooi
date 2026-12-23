// Gedeeld door de toernooipagina en de spelerpagina.
window.B = (() => {
  "use strict";
  const C = window.FPT;
  const NAAM = /^\.?[A-Za-z0-9_]{3,16}$/;
  const KLEUREN = { rood: "#d92d3a", blauw: "#1f5fd6", groen: "#1f9d55", geel: "#f2c200", paars: "#7a3fd1", roze: "#e85fa8", oranje: "#f07a1a", turquoise: "#12a5a5", wit: "#ffffff" };

  /** Maakt een element. Tekst gaat altijd via textContent, dus namen kunnen nooit code worden. */
  function el(tag, attrs = {}, ...kinderen) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === "class") e.className = v;
      else if (k === "kleur") e.style.setProperty("--team", KLEUREN[v] || "transparent");
      else if (k in e && k !== "list") e[k] = v;
      else e.setAttribute(k, v);
    }
    e.append(...kinderen.filter((k) => k !== null && k !== undefined && k !== false));
    return e;
  }
  const zelfde = (a, b) => a.toLowerCase() === b.toLowerCase();
  const isTest = (n) => n.startsWith("Test_");
  const skin = (n) => (isTest(n) || n.startsWith(".") ? "MHF_Steve" : encodeURIComponent(n));
  const gezicht = (n) => el("img", { src: `https://mc-heads.net/avatar/${skin(n)}/88`, alt: "", loading: "lazy", width: 44, height: 44 });
  const tierTekst = (t) => (t === "GEEN" ? "geen tier" : t);
  const naarSpeler = (n) => (isTest(n) ? el("span", {}, n) : el("a", { href: `speler.html?naam=${encodeURIComponent(n)}` }, n));
  const datum = (d) => new Date(d).toLocaleDateString("nl-NL", { day: "numeric", month: "long", year: "numeric" });
  const uur = (s) => new Date(s * 1000).toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit" });
  const getal = (x) => Number(x).toLocaleString("nl-NL", { maximumFractionDigits: 1 });

  /** Tier met erachter of hij klopt met de tierlijsten. */
  function tier(s) {
    const op = s.tier_bron && s.tier_bron.length > 1, klopt = op && s.tier === s.tier_echt;
    return el("span", {}, `${s.specialiteit} ${tierTekst(s.tier)}`,
      klopt ? el("span", { class: "klopt", title: `Gecontroleerd via ${s.tier_bron}` }, "gecontroleerd") : op ? `, volgens ${s.tier_bron} ${s.tier_echt}` : null);
  }

  function pop(naam) {
    const f = el("div", { class: "figuur" });
    if (!naam || !NAAM.test(naam)) { f.append(el("div", { class: "leegpop" })); return f; }
    const img = el("img", { src: `https://mc-heads.net/body/${skin(naam)}/300`, alt: `Skin van ${naam}` });
    img.onerror = () => f.replaceChildren(el("div", { class: "leegpop" }));
    f.append(img);
    return f;
  }

  async function api(pad, body) {
    const r = await fetch(`${C.supabaseUrl}/rest/v1/${pad}`, {
      method: body ? "POST" : "GET", body: body && JSON.stringify(body), cache: "no-store",
      headers: { apikey: C.sleutel, "Content-Type": "application/json" }, signal: AbortSignal.timeout(12000),
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  }

  return { C, NAAM, KLEUREN, el, zelfde, isTest, skin, gezicht, tierTekst, naarSpeler, datum, uur, getal, tier, pop, api };
})();
