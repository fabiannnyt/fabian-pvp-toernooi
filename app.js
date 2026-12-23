(() => {
  "use strict";
  const { C, NAAM, KLEUREN, el, zelfde, gezicht, tierTekst, naarSpeler, datum, uur, tier: tierVak, pop, api } = window.B;
  const $ = (id) => document.getElementById(id);
  const TIERS = ["HT1", "HT2", "HT3", "HT4", "HT5", "LT1", "LT2", "LT3", "LT4", "LT5"];
  const VOLGORDE = ["HT1", "LT1", "HT2", "LT2", "HT3", "LT3", "HT4", "LT4", "HT5", "LT5", "GEEN"];

  let toernooi = null, spelers = [], sleutel = "", focus = false, gekozenRonde = null, mislukt = 0;

  // ---- hulp ----

  const bewaard = {
    lees() { try { return localStorage.getItem("fpt-naam") || ""; } catch { return ""; } },
    schrijf(n) { try { localStorage.setItem("fpt-naam", n); } catch { /* dan niet */ } },
  };
  let ik = bewaard.lees();
  const ploeg = (t) => t.naam || t.spelers.join(" & ");
  const vorm = (t) => `${t.team_grootte}v${t.team_grootte}`;
  /** Wie er meedoen en wie er reserve staan. Tijdens het toernooi tellen de teams, want reserves kunnen ingevallen zijn. */
  function verdeel() {
    const t = toernooi, teams = t.staat?.teams;
    if (!teams?.length) return [spelers.slice(0, t.max_spelers), spelers.slice(t.max_spelers)];
    const mee = new Set(teams.flatMap((x) => x.spelers.map((n) => n.toLowerCase())));
    return [spelers.filter((x) => mee.has(x.naam.toLowerCase())), spelers.filter((x) => !mee.has(x.naam.toLowerCase()))];
  }

  // ---- ophalen ----

  async function ververs() {
    try {
      // Eerst alleen het versienummer. De rest wordt pas opgehaald als er iets veranderd is.
      const [kop] = await api("toernooien?select=id,versie&order=aangemaakt.desc&limit=1");
      const nieuw = kop ? `${kop.id}:${kop.versie}` : "geen";
      if (nieuw !== sleutel) {
        if (kop) {
          const [t, s] = await Promise.all([
            api(`toernooien?select=*&id=eq.${kop.id}`),
            api(`inschrijvingen?select=naam,specialiteit,tier,team,kleur,tier_bron,tier_echt&toernooi_id=eq.${kop.id}&order=id`),
          ]);
          toernooi = t[0] || null;
          spelers = s;
        } else {
          toernooi = null;
          spelers = [];
        }
        sleutel = nieuw;
        teken();
        ranglijst();
        if (toernooi?.fase === "klaar") eerdere();
      }
      if (mislukt > 0) melding("");
      mislukt = 0;
    } catch {
      mislukt++;
      if (mislukt === 2) melding("De site kan de laatste stand even niet ophalen. We blijven het proberen.");
    }
  }

  async function lus() {
    if (!document.hidden) await ververs();
    const rust = !toernooi || toernooi.fase === "klaar";
    setTimeout(lus, mislukt ? 15000 : rust ? 20000 : toernooi.fase === "bezig" ? 5000 : 10000);
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) ververs(); });

  function melding(tekst) {
    $("melding").textContent = tekst;
    $("melding").hidden = !tekst;
  }

  // ---- tekenen ----

  function teken() {
    const t = toernooi;
    document.title = t ? `${t.naam}` : "Fabian PvP Toernooi";
    $("titel").textContent = t ? t.naam : "Fabian PvP Toernooi";
    $("feiten").textContent = t
      ? `${t.specialiteit}, ${vorm(t)}, best of ${t.best_of}` + (t.best_of_finale !== t.best_of ? ` met een finale best of ${t.best_of_finale}` : "")
      : "Er staat nu geen toernooi gepland. Kom snel terug!";
    klok();
    podium();
    $("aanmelden").hidden = !t || t.fase !== "open";
    $("aanmeldkop").textContent = spelers.some((s) => ik && zelfde(s.naam, ik)) ? "Nog iemand aanmelden?" : "Meld je aan";
    $("veld-team").hidden = !t || t.team_grootte < 2;
    if (t) teamKeuze();
    $("volmelding").hidden = !t || spelers.length < t.max_spelers;
    const prijzen = t?.staat?.prijzen || [];
    if (t && t.fase !== "open") $("bracket").after($("prijzen")); else $("aanmelden").before($("prijzen"));
    $("prijzen").hidden = !prijzen.some(Boolean);
    $("prijslijst").replaceChildren(...prijzen.map((x, i) => x && el("li", { class: `p${i + 1}` }, el("span", {}, `${i + 1}e plek`), el("strong", {}, x))).filter(Boolean));
    tekenBracket();
    tekenSpelers();
  }

  function klok() {
    const k = $("klok"), t = toernooi;
    if (!t || !t.start_op || (t.fase !== "open" && t.fase !== "gesloten")) { k.hidden = true; return; }
    const start = new Date(t.start_op), over = Math.floor((start - Date.now()) / 1000);
    const wanneer = start.toLocaleString("nl-NL", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
    const d = Math.floor(over / 86400), u = Math.floor(over / 3600) % 24, m = Math.floor(over / 60) % 60, s = over % 60;
    const n2 = (x) => String(x).padStart(2, "0");
    k.textContent = over <= 0 ? "Het begint elk moment" : `${wanneer}, nog ${d ? d + (d === 1 ? " dag " : " dagen ") : ""}${n2(u)}:${n2(m)}:${n2(s)}`;
    k.hidden = false;
  }
  setInterval(klok, 1000);

  function hoek(kleur, naam, onder, leeg) {
    return el("div", { class: `hoek ${kleur}` }, el("p", { class: "plaat" }, naam || leeg, onder ? el("small", {}, onder) : null), pop(naam));
  }

  /** Bovenin: jij tegen iemand die al meedoet, live matches, of de kampioen. */
  function podium() {
    const p = $("podium"), t = toernooi;
    if (!t) { p.replaceChildren(); return; }
    if (t.fase === "klaar") {
      const w = winnaar();
      p.replaceChildren(w ? el("div", { class: "kampioen" },
        el("p", { class: "plaat" }, ploeg(w)), el("p", { class: "bij" }, w.spelers.length > 1 ? `Kampioenen: ${w.spelers.join(", ")}` : "Kampioen van dit toernooi"),
        el("button", { type: "button", class: "kaartknop", onclick: () => toonUitslag(rondes().at(-1)[0]) }, "Uitslag van de finale"),
        el("div", { class: "figuren" }, ...w.spelers.map(pop))) : el("p", { class: "rust" }, "Dit toernooi eindigde zonder winnaar."));
      return;
    }
    if (t.fase === "bezig") {
      const live = alle().filter((m) => m.st === "bezig" || m.st === "oproep").sort((a, b) => (a.st === b.st ? a.id - b.id : a.st === "bezig" ? -1 : 1));
      p.replaceChildren(live.length ? el("div", { class: "livelijst" }, ...live.slice(0, 5).map(liveKaart))
        : el("p", { class: "rust" }, t.staat.gepauzeerd ? "Even pauze. We gaan zo verder." : "De volgende match komt eraan."));
      return;
    }
    duel();
  }

  function duel() {
    const naam = $("f-naam").value.trim() || ik;
    const zelf = spelers.find((s) => zelfde(s.naam, naam));
    const anderen = spelers.filter((s) => !zelfde(s.naam, naam));
    const ander = anderen.length ? anderen[Math.floor(Date.now() / 6e5) % anderen.length] : null;
    const tier = document.querySelector('input[name="tier"]:checked')?.value;
    const spec = $("f-spec").value;
    const info = (s) => `${s.specialiteit} ${tierTekst(s.tier)}`;
    $("podium").replaceChildren(el("div", { class: "duel" },
      hoek("rood", NAAM.test(naam) ? naam : "", zelf ? `${info(zelf)}, doet mee` : [spec, tier && tierTekst(tier)].filter(Boolean).join(" ") || null, "Jij"),
      el("p", { class: "tegen" }, "vs"),
      hoek("blauw", ander?.naam, ander && info(ander), "Wie durft?")));
  }

  function liveKaart(m) {
    const kant = (id, k) => { const t = team(id); return el("div", { class: `kant ${k}` }, gezicht(t.spelers[0]), el("span", { title: t.spelers.join(", ") }, ploeg(t))); };
    return el("div", { class: "livekaart" }, kant(m.a, "a"),
      el("div", { class: "stand" }, el("b", {}, m.st === "bezig" ? `${m.sa} - ${m.sb}` : "vs"), el("span", {}, m.st === "bezig" ? rondeNaam(rondeVan(m)) : "maken zich klaar")),
      kant(m.b, "b"));
  }

  // ---- bracket ----

  const rondes = () => toernooi?.staat?.rondes || [];
  const alle = () => rondes().flat();
  const team = (id) => (id > 0 ? toernooi.staat.teams[id - 1] : null);
  const winnaar = () => { const r = rondes(); return r.length ? team(r[r.length - 1][0].w) : null; };
  const rondeVan = (m) => rondes().findIndex((r) => r.includes(m));
  const mijnTeam = () => (ik && toernooi?.staat?.teams ? toernooi.staat.teams.find((t) => t.spelers.some((s) => zelfde(s, ik))) : null);
  const vrij = (m) => m.reden === "vrije ronde";

  function rondeNaam(r) {
    const over = rondes().length - r;
    return { 1: "Finale", 2: "Halve finale", 3: "Kwartfinale", 4: "Achtste finale" }[over] || `Ronde ${r + 1}`;
  }
  function pad(id) {
    const uit = new Set();
    let laatste = null, weg = false;
    rondes().forEach((r, i) => r.forEach((m, j) => {
      if (m.a === id || m.b === id) { uit.add(m); laatste = [i, j]; if (m.st === "klaar" && m.w !== id) weg = true; }
    }));
    if (laatste && !weg) for (let [i, j] = laatste; ++i < rondes().length;) { j >>= 1; uit.add(rondes()[i][j]); }
    return uit;
  }

  function toonUitslag(m) {
    const kant = (id, score) => { const t = team(id); return { naam: ploeg(t), spelers: t.spelers, score, wint: m.w === id }; };
    window.Kaart.toon({ kop: rondeNaam(rondeVan(m)), onder: `${toernooi.naam}, ${toernooi.specialiteit}`, links: kant(m.a, m.sa), rechts: kant(m.b, m.sb) }, toernooi.id, m.id);
  }

  function matchVak(m, kant, mijn) {
    const rij = (id, score) => {
      const t = team(id), ikzelf = t && mijn && t === mijn;
      const tekst = t ? ploeg(t) : id === -1 ? "vrij" : "nog onbekend";
      const klas = ["rij", !t && "leeg", m.st === "klaar" && t && (m.w === id ? "winst" : "verlies"), ikzelf && "ik"].filter(Boolean).join(" ");
      return el("div", { class: klas, kleur: t?.kleur }, t?.kleur ? el("i", { class: "vlag" }) : null, el("span", { title: t ? t.spelers.join(", ") : tekst }, tekst), t && !vrij(m) && m.st !== "wacht" ? el("b", {}, String(score)) : null);
    };
    const live = m.st === "bezig" || m.st === "oproep";
    const uitslag = m.st === "klaar" && m.a > 0 && m.b > 0 && !vrij(m);
    const vak = el(uitslag ? "button" : "div", { class: `match ${kant}${live ? " live" : ""}`, ...(uitslag ? { type: "button", title: "Bekijk de uitslag", onclick: () => toonUitslag(m) } : {}) }, rij(m.a, m.sa), rij(m.b, m.sb));
    if (m.st === "wacht" && m.rond) vak.append(el("p", { class: "rond" }, `rond ${uur(m.rond)}`));
    if (live) vak.append(el("p", { class: "nu" }, m.st === "bezig" ? "Nu live" : "Maken zich klaar"));
    return vak;
  }

  function tekenBracket() {
    const R = rondes().length;
    $("bracket").hidden = !R;
    if (!R) return;
    const mijn = mijnTeam(), route = mijn ? pad(mijn.id) : new Set();
    const smal = matchMedia("(max-width: 860px)").matches;
    if (document.activeElement !== $("f-focus")) $("f-focus").value = ik;
    $("namen").replaceChildren(...toernooi.staat.teams.flatMap((t) => t.spelers).map((n) => el("option", { value: n })));
    $("focusknop").textContent = focus ? "Toon alles" : "Focus op mij";
    $("focusknop").setAttribute("aria-pressed", String(focus));
    routeTekst(mijn);

    const s = $("schema");
    s.classList.toggle("gefocust", focus && !!mijn);
    const links = s.scrollLeft;
    if (smal) {
      if (gekozenRonde === null || gekozenRonde >= R) {
        const open = rondes().findIndex((r) => r.some((m) => m.st !== "klaar"));
        gekozenRonde = open < 0 ? R - 1 : open;
      }
      $("rondeknoppen").replaceChildren(...rondes().map((_, i) => el("button", {
        type: "button", "aria-pressed": String(i === gekozenRonde), onclick: () => { gekozenRonde = i; tekenBracket(); },
      }, rondeNaam(i))));
      const helft = rondes()[gekozenRonde].length / 2;
      s.replaceChildren(el("div", { class: "rondelijst" }, ...rondes()[gekozenRonde].map((m, j) => {
        const v = matchVak(m, helft < 1 ? "finale" : j < helft ? "links" : "rechts", mijn);
        if (route.has(m)) v.classList.add("pad");
        return v;
      })));
      return;
    }

    // Twee kanten die naar de finale in het midden lopen.
    const kolommen = 2 * (R - 1) + 1, perKant = Math.max(1, 1 << Math.max(0, R - 2));
    const breed = Math.max(118, Math.min(230, (s.clientWidth - (kolommen - 1) * 22) / kolommen)), gat = 22, hoog = 65, stap = 96, kop = 40;
    const B = kolommen * breed + (kolommen - 1) * gat, H = kop + perKant * stap + 10;
    const plek = (r, j) => {
      if (r === R - 1) return { k: R - 1, y: kop + (perKant * stap) / 2, kant: "finale" };
      const helft = 1 << (R - 2 - r), rechts = j >= helft, i = rechts ? j - helft : j;
      return { k: rechts ? 2 * (R - 1) - r : r, y: kop + (i + 0.5) * (1 << r) * stap, kant: rechts ? "rechts" : "links" };
    };
    const x = (k) => k * (breed + gat);
    const veld = el("div", { class: "veldje" });
    veld.style.width = `${B}px`;
    veld.style.height = `${H}px`;
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("width", B);
    svg.setAttribute("height", H);
    svg.setAttribute("aria-hidden", "true");
    veld.append(svg);
    for (let k = 0; k < kolommen; k++) {
      const n = el("p", { class: "rondenaam" }, rondeNaam(k < R ? k : kolommen - 1 - k));
      n.style.cssText = `left:${x(k)}px;width:${breed}px`;
      veld.append(n);
    }
    const goud = [];
    rondes().forEach((ronde, r) => ronde.forEach((m, j) => {
      const p = plek(r, j), v = matchVak(m, p.kant, mijn);
      v.style.cssText = `left:${x(p.k)}px;top:${p.y - hoog / 2}px;width:${breed}px`;
      if (route.has(m)) v.classList.add("pad");
      veld.append(v);
      if (r < R - 1) {
        const q = plek(r + 1, j >> 1), van = p.kant === "links" ? x(p.k) + breed : x(p.k), naar = p.kant === "links" ? x(q.k) : x(q.k) + breed, mid = (van + naar) / 2;
        const l = document.createElementNS("http://www.w3.org/2000/svg", "path");
        l.setAttribute("d", `M${van} ${p.y}H${mid}V${q.y}H${naar}`);
        if (route.has(m) && route.has(rondes()[r + 1][j >> 1])) { l.setAttribute("class", "mijn"); goud.push(l); }
        else svg.append(l);
      }
    }));
    svg.append(...goud);   // eigen route bovenop
    s.replaceChildren(veld);
    s.scrollLeft = links;
  }

  function routeTekst(mijn) {
    const r = $("route");
    if (!mijn) {
      r.hidden = !focus;
      r.textContent = ik ? `${ik} doet niet mee aan dit toernooi.` : "Vul je Minecraft-naam in om jouw route te zien.";
      return;
    }
    const m = alle().find((x) => (x.a === mijn.id || x.b === mijn.id) && x.st !== "klaar");
    const wie = ploeg(mijn);
    if (!m) r.textContent = winnaar() === mijn ? `${wie}: kampioen!` : `${wie}: uitgeschakeld.`;
    else {
      const ander = team(m.a === mijn.id ? m.b : m.a), naam = rondeNaam(rondeVan(m)).toLowerCase();
      r.textContent = m.st === "bezig" ? `${wie}: nu live in de ${naam} tegen ${ploeg(ander)}.`
        : `${wie}: ${naam.startsWith("ronde") ? naam : "de " + naam} tegen ${ander ? ploeg(ander) : "een nog onbekende tegenstander"}.${m.st === "wacht" && m.rond ? ` Je bent rond ${uur(m.rond)} aan de beurt.` : ""}`;
    }
    r.hidden = false;
  }

  function naarMij() {
    const mijn = mijnTeam();
    if (!mijn) return;
    const m = alle().filter((x) => x.a === mijn.id || x.b === mijn.id).pop();
    if (matchMedia("(max-width: 860px)").matches) { gekozenRonde = rondeVan(m); tekenBracket(); return; }
    const s = $("schema"), v = s.querySelectorAll(".match .ik");
    const vak = v.length && v[v.length - 1].parentElement;
    if (vak) s.scrollTo({ left: vak.offsetLeft - s.clientWidth / 2 + vak.offsetWidth / 2, behavior: "smooth" });
  }

  $("focus").addEventListener("submit", (e) => {
    e.preventDefault();
    const n = $("f-focus").value.trim();
    focus = !(focus && zelfde(n, ik));
    ik = n;
    bewaard.schrijf(n);
    tekenBracket();
    tekenSpelers();
    if (focus) naarMij();
  });

  // ---- spelers ----

  function tekenSpelers() {
    const t = toernooi;
    $("spelers").hidden = !t || (!spelers.length && t.fase !== "open");
    if (!t) return;
    const [mee, reserve] = verdeel(), klaar = t.fase === "bezig" || t.fase === "klaar";
    $("spelerskop").textContent = t.fase === "open" ? `${mee.length} van de ${t.max_spelers} plekken bezet` : `${mee.length} spelers`;
    const eruit = new Set();
    alle().forEach((m) => { if (m.st === "klaar") [m.a, m.b].forEach((id) => { if (id > 0 && id !== m.w) team(id).spelers.forEach((s) => eruit.add(s.toLowerCase())); }); });
    const teamVan = (s) => { const x = t.staat?.teams?.find((q) => q.spelers.some((n) => zelfde(n, s.naam))); return x ? { naam: x.naam, kleur: x.kleur } : { naam: s.team, kleur: s.kleur }; };
    const rij = (s, i) => {
      const q = t.team_grootte > 1 ? teamVan(s) : {};
      return el("li", { class: [eruit.has(s.naam.toLowerCase()) && "uit", ik && zelfde(s.naam, ik) && "ik"].filter(Boolean).join(" ") },
        gezicht(s.naam), el("div", {}, el("strong", {}, naarSpeler(s.naam)), tierVak(s), q.naam ? el("span", { class: "teamnaam", kleur: q.kleur }, el("i", { class: "vlag" }), q.naam) : null, i === undefined ? null : el("span", {}, `Reserve ${i + 1}`)));
    };
    const l = [...mee].sort((a, b) => VOLGORDE.indexOf(a.tier) - VOLGORDE.indexOf(b.tier));
    $("spelerlijst").replaceChildren(...(l.length ? l.map((s) => rij(s)) : [el("li", {}, "Nog niemand. Wees de eerste.")]));
    $("reserves").hidden = !reserve.length || klaar;
    $("reservelijst").replaceChildren(...reserve.map(rij));
  }

  let alles = false;
  async function ranglijst() {
    try {
      const l = await api(`ranglijst?select=plek,naam,punten,titels,gewonnen,verloren&order=plek.asc&limit=${alles ? 200 : 10}`);
      $("ranglijst").hidden = !l.length;
      $("meer").hidden = alles || l.length < 10;
      $("rangrijen").replaceChildren(...l.map((s) => el("tr", { class: [s.plek <= 3 && `p${s.plek}`, ik && zelfde(s.naam, ik) && "ik"].filter(Boolean).join(" ") },
        el("td", { class: "plek" }, String(s.plek)), el("th", { scope: "row" }, gezicht(s.naam), naarSpeler(s.naam)), el("td", { class: "punten" }, String(s.punten)),
        el("td", {}, String(s.titels)), el("td", {}, `${s.gewonnen} / ${s.verloren}`))));
    } catch { /* dit blok blijft dan zoals het was */ }
  }
  $("meer").addEventListener("click", () => { alles = true; ranglijst(); });

  async function eerdere() {
    try {
      const l = await api("toernooien?select=id,naam,specialiteit,team_grootte,kampioen,bijgewerkt&fase=eq.klaar&kampioen=not.is.null&order=aangemaakt.desc&limit=10");
      $("eerder").hidden = !l.length;
      $("kampioenen").replaceChildren(...l.map((t) => el("li", {}, t.team_grootte === 1 ? gezicht(t.kampioen) : null, el("strong", {}, t.team_grootte === 1 ? naarSpeler(t.kampioen) : t.kampioen),
        el("span", {}, `${t.naam}, ${t.specialiteit}, ${datum(t.bijgewerkt)}`))));
    } catch { /* niet erg: dit blok blijft dan weg */ }
  }

  // ---- aanmelden ----

  /** Vult de lijst met bestaande teams en laat zien bij wie je komt. Bestaat het team al, dan ligt de kleur vast. */
  function teamKeuze() {
    const teams = new Map();
    spelers.forEach((s) => { if (s.team) teams.set(s.team.toLowerCase(), [...(teams.get(s.team.toLowerCase()) || []), s]); });
    $("teams").replaceChildren(...[...teams.values()].filter((l) => l.length < toernooi.team_grootte).map((l) => el("option", { value: l[0].team })));
    const l = teams.get($("f-team").value.trim().toLowerCase()), typt = $("f-team").value.trim();
    $("teamhulp").textContent = l ? (l.length >= toernooi.team_grootte ? `${l[0].team} is al vol.` : `Je komt bij ${l.map((s) => s.naam).join(" en ")}.`)
      : typt ? "Nieuw team. Kies hieronder een kleur." : `Teams zijn ${toernooi.team_grootte} spelers. Kies een team of verzin een naam. Laat je het leeg, dan loten we er een.`;
    $("veld-kleur").hidden = !typt || !!l || toernooi.team_grootte < 2;
  }

  function bouwFormulier() {
    $("kleuren").append(...Object.keys(KLEUREN).map((k) => el("label", { kleur: k }, el("input", { type: "radio", name: "kleur", value: k }), el("span", {}, k))));
    $("f-spec").append(...C.specialiteiten.map((s) => el("option", { value: s }, s)));
    const knop = (t, tekst, klas) => el("label", { class: klas }, el("input", { type: "radio", name: "tier", value: t }), el("span", {}, tekst));
    $("tiers").append(...TIERS.map((t) => knop(t, t)), knop("GEEN", "Nog geen tier", "geen"));
    $("f-naam").value = ik;
    let wacht;
    $("formulier").addEventListener("input", (e) => {
      e.target.removeAttribute("aria-invalid");
      formFout("");
      if (e.target.id === "f-team") teamKeuze();
      clearTimeout(wacht);
      wacht = setTimeout(() => { if (toernooi?.fase === "open") duel(); }, e.target.id === "f-naam" ? 500 : 0);
    });
  }

  function formFout(tekst, veld) {
    $("formfout").textContent = tekst;
    $("formfout").hidden = !tekst;
    const id = { naam: "f-naam", echte_naam: "f-echt", specialiteit: "f-spec", team: "f-team" }[veld];
    if (id) { $(id).setAttribute("aria-invalid", "true"); $(id).focus(); }
    else if (veld === "tier") document.querySelector('input[name="tier"]').focus();
  }

  $("formulier").addEventListener("submit", async (e) => {
    e.preventDefault();
    const naam = $("f-naam").value.trim(), echt = $("f-echt").value.trim(), spec = $("f-spec").value;
    const tier = document.querySelector('input[name="tier"]:checked')?.value, groep = $("f-team").value.trim();
    if (!NAAM.test(naam)) return formFout("Vul een geldige Minecraft-naam in: 3 tot 16 letters, cijfers of _.", "naam");
    if (!echt) return formFout("Vul je naam in.", "echte_naam");
    if (!spec) return formFout("Kies je specialiteit.", "specialiteit");
    if (!tier) return formFout("Kies je tier, of 'Nog geen tier'.", "tier");
    formFout("");
    $("verstuur").disabled = true;
    $("verstuur").textContent = "Bezig met aanmelden";
    try {
      const r = await api("rpc/aanmelden2", { p_toernooi: toernooi.id, p_naam: naam, p_echte_naam: echt, p_specialiteit: spec, p_tier: tier,
        p_team: toernooi.team_grootte > 1 && groep ? groep : null, p_kleur: document.querySelector('input[name="kleur"]:checked')?.value || null });
      if (!r.ok) { formFout(r.fout, r.veld); return; }
      ik = r.naam;
      bewaard.schrijf(ik);
      e.target.reset();
      $("f-naam").value = "";
      melding(r.reserve ? `${ik} staat op de reservelijst, plek ${r.reserve}. Valt er iemand af, dan schuif je vanzelf door. Kom ook gewoon online: wie er niet is, wordt vervangen.` : `${ik} is aangemeld. Kom op tijd online: je wordt vanzelf opgeroepen als je aan de beurt bent.`);
      await ververs();
      scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      formFout("Aanmelden lukte niet door een verbindingsprobleem. Probeer het nog eens.");
    } finally {
      $("verstuur").disabled = false;
      $("verstuur").textContent = "Meld me aan";
    }
  });

  // ---- start ----

  if (C.serverIp) { $("serverip").append("Server: ", el("strong", {}, C.serverIp)); $("serverip").hidden = false; }
  let breedte = innerWidth;
  addEventListener("resize", () => { if (innerWidth !== breedte) { breedte = innerWidth; tekenBracket(); } });
  bouwFormulier();
  ranglijst();
  eerdere();
  lus();
})();
