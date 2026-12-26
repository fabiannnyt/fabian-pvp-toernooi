// Overlay voor OBS: haalt elke seconde op wat de caster ziet.
(() => {
  "use strict";
  const { el, api, skin } = window.B, $ = (id) => document.getElementById(id);
  const demo = new URLSearchParams(location.search).has("demo");
  const kop = (n) => el("img", { src: `https://mc-heads.net/avatar/${skin(n)}/128`, alt: "" });
  const tijd = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  const toon = (e, aan) => e.classList.toggle("weg", !aan);
  let vorm = "", vormPlaat = "", rijen = {}, gehad = new Set(), eerste = true, stemMatch = null, stemTot = 0;

  // De overlay is op 1920 bij 1080 gemaakt en schaalt mee met de bron in OBS.
  const schaal = () => { $("beeld").style.transform = `scale(${Math.min(innerWidth / 1920, innerHeight / 1080)})`; };
  addEventListener("resize", schaal); schaal();
  if (demo) document.body.classList.add("demo");

  // Harnas, in een klein vakje onder de balk: vier icoontjes met hoeveel procent er nog over is. Van de plugin: [helm, borst, broek, laarzen], null is leeg of kapot. Een heel stuk krijgt geen getal.
  const VORM = ["M3 3h10v1h2v9h-3V8H4v5H1V4h2z", "M2 2h4v2h4V2h4v2h1v5h-3v5H4V9H1V4h1z", "M4 1h8v14H9V6H7v9H4z", "M2 3h4v6h1v4H1V9h1zM10 3h4v6h1v4H9V9h1z"], DEEL = ["Helm", "Borst", "Broek", "Laarzen"];
  const icoon = (n) => {
    const v = document.createElementNS("http://www.w3.org/2000/svg", "svg"), p = document.createElementNS("http://www.w3.org/2000/svg", "path");
    v.setAttribute("viewBox", "1 1 14 14"); p.setAttribute("d", VORM[n]); v.append(p);
    return v;
  };
  function harnas(doos, delen) {
    const nieuw = JSON.stringify(delen || null);
    if (doos.dataset.nu === nieuw) return;
    doos.dataset.nu = nieuw;
    doos.replaceChildren(...(delen || []).map((x, n) => {
      const e = el("span", { class: `deel ${x === null ? "weg-stuk" : x < 20 ? "bijna" : x < 50 ? "half" : ""}`, title: DEEL[n] }, icoon(n), el("b", {}, x === null || x >= 100 ? "" : String(x)));
      e.style.setProperty("--over", `${x || 0}%`);
      return e;
    }));
  }

  function rij(s) {
    const d = { nu: el("i", { class: "nu" }), na: el("i", { class: "na" }), extra: el("i", { class: "extra" }), hp: el("span", { class: "hp" }), spul: el("div", { class: "spullen" }), harnas: el("div", { class: "harnas" }) };
    d.e = el("div", { class: "speler" }, el("div", { class: "kop" }, el("b", {}, s.naam), s.info ? el("span", { class: "info" }, s.info) : null, d.hp), el("div", { class: "leven" }, d.na, d.nu, d.extra), d.spul, d.harnas);
    rijen[s.naam] = d;
    return d.e;
  }

  function bouw(d) {
    const nieuw = JSON.stringify([d.id, d.a.spelers.map((s) => [s.naam, s.info]), d.b.spelers.map((s) => [s.naam, s.info])]);
    if (nieuw === vorm) return;
    vorm = nieuw; rijen = {};
    for (const [doos, t] of [[$("ta"), d.a], [$("tb"), d.b]]) {
      const veel = d.a.spelers.length > 1 || d.b.spelers.length > 1;
      doos.classList.toggle("veel", veel);
      doos.replaceChildren(veel ? el("div", { class: "teamnaam" }, t.naam) : el("div", { class: "gezicht" }, kop(t.spelers[0].naam)), ...t.spelers.map(rij));
    }
  }

  function speler(s, d) {
    const r = rijen[s.naam]; if (!r) return;
    const bezig = ["gevecht", "ronde_klaar"].includes(d.staat) || (d.staat === "afgelopen" && !!d.winnaar && !d[d.winnaar].spelers.some((x) => x.naam === s.naam));
    const max = s.max || 20, hp = s.leeft ? s.leven : bezig ? 0 : max, extra = s.leeft ? s.extra : 0;
    const pct = (x) => `${Math.max(0, Math.min(100, (x / max) * 100))}%`;
    r.nu.style.width = r.na.style.width = pct(hp);
    r.extra.style.width = pct(extra);
    r.hp.textContent = s.leeft ? `${(Math.ceil(hp + extra) / 2).toLocaleString("nl-NL")} ❤` : "";
    r.e.classList.toggle("laag", bezig && s.leeft && hp + extra <= 6);
    r.e.classList.toggle("uit", bezig && !s.leeft);
    r.e.classList.toggle("camera", d.camera === s.naam);
    const spul = [];
    if (d.staat === "oproep") spul.push(s.klaar ? "Staat klaar" : "Nog niet klaar");
    else for (const [k, e, m] of [["totems", "totem", "totems"], ["gapples", "gapple", "gapples"], ["pearls", "pearl", "pearls"]]) if (s[k] > 0) spul.push(`${s[k]} ${s[k] === 1 ? e : m}`);
    harnas(r.harnas, s.leeft && d.staat !== "oproep" ? s.harnas : null);
    r.spul.replaceChildren(...spul.map((x) => el("span", {}, x)));
  }

  function stand(id, x) {
    const e = $(id);
    if (e.textContent !== String(x)) {
      e.textContent = x;
      e.classList.remove("raak"); void e.offsetWidth;
      if (x > 0 && !eerste) e.classList.add("raak");
    }
  }

  function regel(d) {
    const delen = [el("span", {}, d.ronde), el("span", {}, d.nodig === 1 ? "Eén ronde" : `Eerst tot ${d.nodig}`)];
    if (d.kit) delen.push(el("span", {}, d.kit));
    if (d.prijs) delen.push(el("span", {}, `Prijs ${d.prijs}`));
    if (d.tijd !== undefined) delen.push(el("b", {}, tijd(d.tijd)));
    $("regel").replaceChildren(...delen);
  }

  function inzet(d) {
    const i = d.inzet, tot = i ? i.a + i.b : 0;
    // Na het sluiten blijft de uitslag nog 5 seconden staan, daarna is het beeld weer vrij.
    if (i && i.open) { stemMatch = d.id; stemTot = Date.now() + 5000; }
    toon($("inzet"), !!i && (i.open || (tot > 0 && d.staat !== "afgelopen" && stemMatch === d.id && Date.now() < stemTot)));
    if (!i) return;
    const p = tot ? Math.round((i.a / tot) * 100) : 50;
    $("inzet").style.top = `${$("balk").offsetTop + $("balk").offsetHeight + 14}px`;
    const aantal = (i.ua || 0) + (i.ub || 0), pct = tot > 0;
    $("ia").textContent = i.ka || "Rood"; $("ib").textContent = i.kb || "Blauw";
    $("pa").textContent = pct ? `${p}%` : ""; $("pb").textContent = pct ? `${100 - p}%` : "";
    // Zolang het open is, staat er altijd wat je moet doen.
    const getal = tot.toLocaleString("nl-NL"), stand = i.poll ? `${getal} ${tot === 1 ? "stem" : "stemmen"}` : `${getal} punten van ${aantal} ${aantal === 1 ? "kijker" : "kijkers"}`;
    $("ititel").textContent = i.open ? "Wie wint?" : i.poll ? "Stemmen is gesloten" : "Inzetten is gesloten";
    $("ikop").textContent = !i.open ? stand : i.poll ? "Stem in de poll bovenaan de Twitch-chat" : `Typ in de Twitch-chat: !bet ${i.ka || "rood"} 100 of !bet ${i.kb || "blauw"} 100`;
    $("istand").textContent = i.open && pct ? stand : "";
    $("im").style.width = `${p}%`;
  }

  function momenten(d) {
    for (const m of d.momenten || []) {
      const sleutel = `${d.id}-${m.nr}`;
      if (gehad.has(sleutel)) continue;
      gehad.add(sleutel);
      if (eerste) continue;
      const e = el("div", { class: `moment ${m.soort}` }, el("b", {}, m.speler), ` ${m.tekst}`), doos = $(m.kant === "b" ? "mb" : "ma");
      doos.append(e);
      while (doos.children.length > 4) doos.firstChild.remove();
      setTimeout(() => e.remove(), 4500);
    }
  }

  function plaat(soort, d) {
    toon($("plaat"), !!soort);
    if (!soort) return;
    const w = soort === "winst" ? d[d.winnaar] : d.a, nieuw = JSON.stringify([soort, w, d.b, d.ronde, d.toernooi, d.sa, d.sb].map((x) => (x && x.spelers ? x.spelers.map((s) => s.naam) : x)));
    if (nieuw === vormPlaat) return;
    vormPlaat = nieuw;
    if (soort === "hierna") {
      const kant = (t) => el("div", {}, kop(t.spelers[0].naam), el("div", {}, el("b", {}, t.naam), t.spelers.length === 1 ? el("span", {}, t.spelers[0].info || "") : null));
      $("plaat").replaceChildren(el("h2", {}, `Hierna: ${d.ronde}`), el("div", { class: "duel" }, kant(d.a), kant(d.b)));
      return;
    }
    const tekst = soort === "winst" ? `wint met ${Math.max(d.sa, d.sb)} - ${Math.min(d.sa, d.sb)}` : `Kampioen van ${d.toernooi}`;
    $("plaat").replaceChildren(el("div", { class: "winst" }, ...w.spelers.slice(0, 5).map((s) => kop(s.naam)), el("div", {}, el("b", {}, w.naam), el("span", {}, tekst))));
  }

  function teken(d) {
    const match = d.modus === "match";
    toon($("balk"), match);
    if (match) {
      bouw(d);
      stand("sa", d.sa); stand("sb", d.sb);
      for (const s of [...d.a.spelers, ...d.b.spelers]) speler(s, d);
      regel(d); momenten(d);
      eerste = false;
    } else { $("ma").replaceChildren(); $("mb").replaceChildren(); }
    inzet(match ? d : {});
    plaat(match && d.staat === "afgelopen" && d.winnaar ? "winst" : d.modus === "kampioen" ? "kampioen" : d.modus === "wacht" && d.a && d.b ? "hierna" : null, d);
  }

  // ---- voorbeeld zonder match ----
  function voorbeeld() {
    let t = 0;
    const s = (naam, info, o) => ({ naam, info, leeft: true, leven: 20, max: 20, extra: 0, totems: 2, gapples: 12, pearls: 8, klaar: true, ...o });
    const vast = new URLSearchParams(location.search).get("demo");
    setInterval(() => {
      t++;
      const x = t % 40, moe = [], kiezen = vast === "teams";
      if (x === 8) moe.push({ nr: t, soort: "totem", kant: "b", speler: "Notch", tekst: "gebruikt een totem" });
      if (x === 14) moe.push({ nr: t, soort: "laag", kant: "a", speler: "FabiannnYT", tekst: "heeft nog 3 hartjes" });
      if (x === 22) moe.push({ nr: t, soort: "ronde", kant: "a", speler: "FabiannnYT", tekst: "wint ronde 2" });
      const d = { modus: x > 33 ? "wacht" : "match", toernooi: "Fabian PvP Toernooi", id: 1, ronde: "Finale", staat: x < 3 ? "aftellen" : x < 22 ? "gevecht" : "afgelopen", sa: x < 22 ? 1 : 2, sb: 1, nodig: 2, kit: "Crystal", winnaar: x < 22 ? undefined : "a",
        a: { naam: "FabiannnYT", spelers: [s("FabiannnYT", "Crystal HT3", { leven: x < 3 ? 20 : Math.max(5, 20 - x), extra: x > 16 ? 4 : 0 })] },
        b: { naam: "Notch", spelers: [s("Notch", "Sword LT2", { leven: x >= 22 ? 0 : x === 8 ? 2 : 18 - (x % 6) * 2, leeft: x < 22, totems: x < 8 ? 2 : 1 })] },
        camera: "FabiannnYT", momenten: moe, inzet: { poll: !new URLSearchParams(location.search).has("bet"), open: x < 12, ka: "FabiannnYT", kb: "Notch", a: x < 2 ? 0 : 340 + Math.min(x, 12) * 90, b: x < 2 ? 0 : 520 + Math.min(x, 12) * 30, ua: Math.min(x, 12), ub: 4 } };
      if (x >= 3 && x < 22) d.tijd = 40 + x;
      if (kiezen) {
        d.a = { naam: "Team Rood", spelers: ["FabiannnYT", "Dream", "jeb_"].map((n, i) => s(n, "", { leven: 20 - i * 5 - (x % 4) })) };
        d.b = { naam: "Team Blauw", spelers: ["Notch", "Technoblade", "Grumm"].map((n, i) => s(n, "", { leven: 18 - i * 4, leeft: i < 2 })) };
      }
      teken(d);
    }, 1000);
  }

  // ---- zichzelf bijwerken ----
  // Kijkt elke minuut of er een nieuwe versie online staat. Dezelfde link in OBS blijft dus altijd goed.
  const BESTANDEN = ["overlay.html", "overlay.css", "config.js", "basis.js", "overlay.js"];
  let nieuweVersie = false;
  // "reload" zet de nieuwe bestanden meteen in de cache, anders zou herladen nog 10 minuten de oude pakken.
  const versie = async (cache) => (await Promise.all(BESTANDEN.map(async (b) => {
    const r = await fetch(b, { cache, signal: AbortSignal.timeout(12000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.text();
  }))).join("\n");
  async function bijwerken() {
    let draait = null, vorige = null;
    for (;;) {
      try {
        draait ??= await versie("force-cache");      // wat deze pagina zelf geladen heeft
        const nu = await versie("reload");
        nieuweVersie = nu !== draait && nu === vorige;   // twee keer hetzelfde gezien: alles staat er compleet op
        vorige = nu;
      } catch { nieuweVersie = false; }               // geen verbinding: gewoon zo laten staan
      await new Promise((k) => setTimeout(k, 60000));
    }
  }

  // ---- live ----
  let laatste = null, sinds = Date.now();
  async function haal() {
    let wacht = 1000;
    try {
      const [r] = await api("live?select=data&id=eq.1");
      if (r.data.n !== laatste) { laatste = r.data.n; sinds = Date.now(); }
      const stil = Date.now() - sinds > 12000;     // server uit of caster gestopt: dan niets tonen
      teken(stil ? { modus: "uit" } : r.data);
      if (stil || r.data.modus === "uit") wacht = 3000;
      if (nieuweVersie && (stil || r.data.modus !== "match")) return location.reload();   // nooit tijdens een match
    } catch { if (Date.now() - sinds > 12000) teken({ modus: "uit" }); }
    setTimeout(haal, wacht);
  }
  if (demo) voorbeeld(); else { haal(); bijwerken(); }
})();
