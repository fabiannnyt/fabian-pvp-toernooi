(() => {
  "use strict";
  const C = window.FPT, $ = (id) => document.getElementById(id);
  const TIERS = ["HT1", "LT1", "HT2", "LT2", "HT3", "LT3", "HT4", "LT4", "HT5", "LT5", "GEEN"];
  const opslag = {
    get: () => { try { return sessionStorage.getItem("fpt-beheer"); } catch { return null; } },
    set: (v) => { try { v ? sessionStorage.setItem("fpt-beheer", v) : sessionStorage.removeItem("fpt-beheer"); } catch { /* dan alleen in het geheugen */ } },
  };
  let token = opslag.get(), d = null, timer = 0, wachtOp = new Map(), vorige = {};

  function el(tag, attrs = {}, ...kinderen) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === "class") e.className = v;
      else if (k in e) e[k] = v;
      else e.setAttribute(k, v);
    }
    e.append(...kinderen.filter((x) => x !== null && x !== undefined && x !== false));
    return e;
  }
  const knop = (tekst, actie, klas = "", uit = false) => el("button", { type: "button", class: klas, onclick: actie, disabled: uit }, tekst);

  async function rpc(naam, body) {
    const r = await fetch(`${C.supabaseUrl}/rest/v1/rpc/${naam}`, {
      method: "POST", cache: "no-store", headers: { apikey: C.sleutel, "Content-Type": "application/json" },
      body: JSON.stringify(body), signal: AbortSignal.timeout(12000),
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const j = await r.json();
    if (j.uitgelogd) { naarLogin("Je sessie is verlopen. Log opnieuw in."); throw new Error("uitgelogd"); }
    return j;
  }

  let toastTijd;
  function toast(tekst, soort = "") {
    const t = $("toast");
    t.textContent = tekst;
    t.className = `toast ${soort}`;
    t.hidden = false;
    clearTimeout(toastTijd);
    toastTijd = setTimeout(() => { t.hidden = true; }, soort === "fout" ? 8000 : 4000);
  }

  function vraag(tekst, ja) {
    return new Promise((ok) => {
      const v = $("vraag");
      $("vraagtekst").textContent = tekst;
      $("vraagja").textContent = ja;
      v.returnValue = "nee";
      v.addEventListener("close", () => ok(v.returnValue === "ja"), { once: true });
      v.showModal();
    });
  }

  // ---- in- en uitloggen ----

  function naarLogin(tekst = "") {
    token = null;
    opslag.set(null);
    clearTimeout(timer);
    $("paneel").hidden = true;
    $("wie").hidden = true;
    $("login").hidden = false;
    $("loginfout").textContent = tekst;
    $("loginfout").hidden = !tekst;
  }

  $("loginform").addEventListener("submit", async (e) => {
    e.preventDefault();
    $("loginknop").disabled = true;
    $("loginfout").hidden = true;
    try {
      const r = await rpc("admin_login", { p_naam: $("l-naam").value, p_wachtwoord: $("l-ww").value });
      if (!r.ok) { $("loginfout").textContent = r.fout; $("loginfout").hidden = false; return; }
      token = r.token;
      opslag.set(token);
      $("l-ww").value = "";
      open();
    } catch {
      $("loginfout").textContent = "Inloggen lukte niet door een verbindingsprobleem. Probeer het nog eens.";
      $("loginfout").hidden = false;
    } finally { $("loginknop").disabled = false; }
  });
  $("uit").addEventListener("click", async () => {
    const t = token;
    naarLogin();
    try { await rpc("admin_uitloggen", { p_token: t }); } catch { /* sessie verloopt vanzelf */ }
  });

  $("wwform").addEventListener("submit", async (e) => {
    e.preventDefault();
    const fout = (t) => { $("wwfout").textContent = t; $("wwfout").hidden = !t; };
    fout("");
    try {
      const r = await rpc("admin_wachtwoord", { p_token: token, p_oud: $("w-oud").value, p_nieuw: $("w-nieuw").value });
      if (!r.ok) { fout(r.fout); return; }
      e.target.reset();
      $("ww-details").open = false;
      toast("Je wachtwoord is gewijzigd.", "goed");
      ophalen();
    } catch (x) { if (x.message !== "uitgelogd") fout("Dat lukte niet door een verbindingsprobleem."); }
  });

  function open() {
    $("login").hidden = true;
    vorige = {};
    ophalen();
  }

  // ---- gegevens en opdrachten ----

  async function ophalen() {
    clearTimeout(timer);
    if (!token) return;
    try {
      d = await rpc("admin_data", { p_token: token });
      for (const o of d.opdrachten) {
        if (!wachtOp.has(o.id) || o.status === "nieuw" || o.status === "verstuurd") continue;
        toast(o.status === "klaar" ? wachtOp.get(o.id) : o.antwoord, o.status === "klaar" ? "goed" : "fout");
        wachtOp.delete(o.id);
      }
      teken();
    } catch (e) {
      if (e.message !== "uitgelogd" && d) toast("Geen verbinding. Ik probeer het opnieuw.", "fout");
    }
    if (token) timer = setTimeout(ophalen, document.hidden ? 15000 : wachtOp.size ? 1200 : 3500);
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden && token) ophalen(); });

  async function doe(actie, data = {}, gelukt = "Gelukt.") {
    try {
      const r = await rpc("admin_opdracht", { p_token: token, p_actie: actie, p_data: data });
      if (!r.ok) { toast(r.fout, "fout"); return; }
      wachtOp.set(r.id, gelukt);
      toast("Bezig...");
      ophalen();
    } catch (e) { if (e.message !== "uitgelogd") toast("De opdracht is niet verstuurd. Probeer het nog eens.", "fout"); }
  }
  const zeker = async (tekst, ja, ...rest) => { if (await vraag(tekst, ja)) doe(...rest); };

  /** Tekent een blok alleen opnieuw als er iets veranderd is en je er niet in aan het typen bent. */
  function blok(id, gegevens, maak) {
    const s = JSON.stringify(gegevens), v = $(id);
    v.hidden = gegevens === null;
    if (gegevens === null || vorige[id] === s) return;
    const a = document.activeElement;
    if (v.contains(a) && /INPUT|SELECT/.test(a.tagName) && a.type !== "checkbox") return;
    vorige[id] = s;
    v.replaceChildren(...maak().filter(Boolean));
  }

  // ---- tekenen ----

  const verbonden = () => d.server && d.server.geleden < 20;
  const info = () => d.server?.data || {};
  const rondes = () => d.toernooi?.staat?.rondes || [];
  const team = (id) => (id > 0 ? d.toernooi.staat.teams[id - 1] : null);
  const teamNaam = (id) => (team(id) ? team(id).naam || team(id).spelers.join(" & ") : "nog onbekend");
  function rondeNaam(r) {
    const over = rondes().length - r;
    return { 1: "Finale", 2: "Halve finale", 3: "Kwartfinale", 4: "Achtste finale" }[over] || `Ronde ${r + 1}`;
  }

  function teken() {
    $("paneel").hidden = false;
    $("wie").hidden = false;
    $("wienaam").textContent = d.naam;
    $("w-naam").value = d.naam;
    $("ww-blok").hidden = !d.standaard;
    if (d.standaard && !vorige.wwopen) { $("ww-details").open = true; vorige.wwopen = true; }
    $("wis").disabled = !d.geschiedenis;
    const t = d.toernooi, i = info(), loopt = t && t.fase !== "klaar", ok = verbonden();

    blok("status", [ok, i.versie, i.tps, i.online, loopt && t.fase !== "bezig" ? [i.problemen, i.waarschuwingen] : 0, !!d.server], () => [
      el("p", { class: "statusregel" }, el("span", { class: `lamp${ok ? " aan" : ""}` }), ok ? "Server verbonden" : "Server niet verbonden"),
      ok ? el("p", {}, `${i.online.length === 1 ? "1 speler" : `${i.online.length} spelers`} online, TPS ${String(i.tps).replace(".", ",")}, plugin ${i.versie}`)
        : el("p", {}, d.server ? "Staat de server uit? Opdrachten hieronder werken pas als hij weer aan staat." : "Zet plugin 1.1.0 op de server en start hem. Daarna kun je hier alles bedienen."),
      ok && loopt && t.fase !== "bezig" ? el("ul", { class: "meldingen" }, ...i.problemen.map((x) => el("li", { class: "erg" }, x)), ...i.waarschuwingen.map((x) => el("li", {}, x))) : null,
    ]);

    blok("toernooi", [ok, t && [t.id, t.naam, t.fase, t.kampioen, t.staat.gepauzeerd, t.max_spelers], d.spelers.length], () => {
      if (!loopt) {
        const naam = el("input", { id: "n-naam", maxLength: 40, value: "Fabian PvP Toernooi" });
        return [el("h2", {}, "Nieuw toernooi"), t ? el("p", {}, `${t.naam} is afgelopen. Kampioen: ${t.kampioen || "niemand"}.`) : null,
          el("form", { class: "nieuw", onsubmit: (e) => { e.preventDefault(); naam.blur(); doe("nieuw", { naam: naam.value }, "Het toernooi staat klaar en de aanmeldingen zijn open."); } },
            el("div", { class: "veld" }, el("label", { htmlFor: "n-naam" }, "Naam"), naam), el("button", { type: "submit", class: "goed", disabled: !ok }, "Toernooi maken"))];
      }
      const fase = { open: "Aanmeldingen open", gesloten: "Aanmeldingen dicht", bezig: t.staat.gepauzeerd ? "Gepauzeerd" : "Bezig" }[t.fase];
      const stop = knop("Toernooi stoppen", () => zeker("Het toernooi stoppen? Lopende matches stoppen direct en dit kan niet terug.", "Stoppen", "stop", {}, "Toernooi gestopt."), "gevaar", !ok);
      return [el("div", { class: "kop" }, el("h2", {}, t.naam), el("p", { class: "fase" }, fase)), el("p", {}, `${d.spelers.length} van de ${t.max_spelers} spelers`),
        el("div", { class: "knoppen" }, ...(t.fase === "bezig" ? [
          t.staat.gepauzeerd ? knop("Verder gaan", () => doe("verder", {}, "Het toernooi gaat verder."), "goed", !ok) : knop("Pauzeren", () => doe("pauze", {}, "Gepauzeerd. Lopende matches gaan door."), "", !ok),
          knop("Opnieuw loten", () => zeker("De bracket opnieuw loten? Dit kan alleen als er nog niet gespeeld is.", "Loten", "herloot", {}, "Opnieuw geloot."), "", !ok)] : [
          knop("Start toernooi", () => zeker(`Starten met ${d.spelers.length} spelers? De aanmeldingen gaan dicht.`, "Starten", "start", {}, "Het toernooi is begonnen!"), "goed", !ok),
          t.fase === "open" ? knop("Aanmeldingen sluiten", () => doe("dicht", {}, "Aanmeldingen zijn dicht."), "", !ok) : knop("Aanmeldingen openen", () => doe("open", {}, "Aanmeldingen zijn open."), "", !ok),
          knop("8 testspelers erbij", () => doe("test", { aantal: 8 }, "Testspelers toegevoegd."), "stil", !ok),
          knop("Testspelers weg", () => doe("testweg", {}, "Testspelers verwijderd."), "stil", !ok)]), stop)];
    });

    blok("server", i.themas ? [i.effecten, ok] : null, () => {
      const tekst = el("input", { id: "o-tekst", maxLength: 200, autocomplete: "off" });
      return [el("h2", {}, "Server"),
        el("form", { class: "nieuw", onsubmit: (e) => { e.preventDefault(); if (!tekst.value.trim()) return; tekst.blur(); doe("omroep", { tekst: tekst.value }, "Bericht verstuurd."); tekst.value = ""; } },
          el("div", { class: "veld" }, el("label", { htmlFor: "o-tekst" }, "Bericht aan iedereen in de game"), tekst), el("button", { type: "submit", disabled: !ok }, "Versturen")),
        el("div", { class: "knoppen" }, knop("Spelers naar de lobby", () => zeker("Alle aangemelde spelers naar de lobby halen? Wie vecht blijft in zijn match.", "Ophalen", "haal", {}, "De spelers staan in de lobby."), "", !ok),
          knop(i.effecten ? "Effecten uitzetten" : "Effecten aanzetten", () => doe("effecten", { aan: !i.effecten }, `Effecten staan ${i.effecten ? "uit" : "aan"}.`), "stil", !ok))];
    });
    tekenMatches(t, i, ok);
    tekenInstellingen(loopt ? t : null, i, ok);
    tekenSpelers(t, i, ok);
    blok("arenas", i.arenas ? [i.arenas, ok] : null, () => [
      el("div", { class: "kop" }, el("h2", {}, "Arena's"), knop("Alles herbouwen", () => doe("herbouw", {}, "De arena's worden herbouwd."), "stil klein", !ok)),
      el("p", {}, "Na elke ronde herstellen de arena's zichzelf. Herbouwen zet een arena helemaal terug naar het originele ontwerp."),
      el("ul", { class: "rijen" }, ...i.arenas.map((a) => el("li", {},
        el("div", { class: "info" }, el("strong", {}, a.naam), el("small", {}, `${a.bron.replace("thema:", "Thema ").replace("schematic:", "Schematic ")}, ${!a.aan ? "uitgezet" : a.probleem || { vrij: "vrij", bezet: "in gebruik", herstelt: "wordt hersteld", bouwt: "wordt gebouwd" }[a.staat]}`)),
        el("div", { class: "knoppen" }, a.bron !== "leeg" ? knop("Herbouwen", () => doe("herbouw", { naam: a.naam }, `${a.naam} wordt herbouwd.`), "stil klein", !ok || a.staat !== "vrij") : null,
          knop(a.aan ? "Uitzetten" : "Aanzetten", () => doe("arena", { naam: a.naam, aan: !a.aan }, `${a.naam} staat ${a.aan ? "uit" : "aan"}.`), "stil klein", !ok),
          i.themas ? knop("Verwijderen", () => zeker(`${a.naam} verwijderen? Alles in de arena verdwijnt en dit kan niet terug.`, "Verwijderen", "arenaweg", { naam: a.naam }, `${a.naam} wordt verwijderd.`), "stil klein", !ok || a.staat !== "vrij") : null)))),
      i.themas ? el("div", { class: "knoppen" }, el("span", { class: "fase" }, "Nieuwe arena:"), ...i.themas.map((x) => knop(x[0].toUpperCase() + x.slice(1), () => doe("arenamaak", { thema: x }, "De arena wordt gebouwd."), "klein", !ok))) : null]);
    if (vorige.log !== JSON.stringify(i.log)) {
      vorige.log = JSON.stringify(i.log);
      $("log").replaceChildren(...[...(i.log || [])].reverse().map((r) => el("li", { class: r.fout ? "erg" : "" }, el("time", {}, r.tijd), r.tekst)));
    }
  }

  function tekenMatches(t, i, ok) {
    const l = rondes().flatMap((r, n) => r.map((m) => ({ ...m, r: n }))).filter((m) => m.reden !== "vrije ronde" && (m.a > 0 || m.b > 0));
    const volg = (m) => (m.st === "bezig" ? 0 : m.st === "oproep" ? 1 : m.st === "wacht" ? 2 : 3);
    blok("matches", l.length && t.fase !== "geannuleerd" ? [t.staat, i.gevechten?.map((g) => [g.id, g.staat]), ok] : null, () => {
      l.sort((a, b) => volg(a) - volg(b) || (volg(a) === 3 ? b.id - a.id : a.id - b.id));
      return [el("h2", {}, "Matches"), el("ul", { class: "rijen" }, ...l.map((m) => {
        const g = i.gevechten?.find((x) => x.id === m.id), beide = m.a > 0 && m.b > 0;
        const st = m.st === "klaar" ? `Winnaar: ${m.w > 0 ? teamNaam(m.w) : "niemand"} (${m.reden})`
          : m.st === "bezig" ? `Live in ${m.arena}${g?.staat === "wacht_op_speler" ? ", wacht op een speler" : ""}` : m.st === "oproep" ? "Spelers maken zich klaar" : "Nog niet begonnen";
        const wint = (id) => zeker(`${teamNaam(id)} als winnaar aanwijzen van match ${m.id}?`, "Aanwijzen", "win", { match: m.id, team: id }, `${teamNaam(id)} wint.`);
        return el("li", {}, el("div", { class: "info" },
          el("strong", {}, el("span", { class: "rood" }, teamNaam(m.a)), ` ${m.sa} - ${m.sb} `, el("span", { class: "blauwt" }, teamNaam(m.b))),
          el("small", {}, `${rondeNaam(m.r)}, match ${m.id}. ${st}`)),
        el("div", { class: "knoppen" },
          m.st === "oproep" ? knop("Nu beginnen", () => doe("begin", { match: m.id }, "De match begint."), "goed klein", !ok) : null,
          m.st === "oproep" ? knop("Nog eens oproepen", () => doe("roepop", { match: m.id }, "Spelers opnieuw opgeroepen."), "stil klein", !ok) : null,
          beide && m.w !== m.a ? knop("Rood wint", () => wint(m.a), "stil klein", !ok) : null,
          beide && m.w !== m.b ? knop("Blauw wint", () => wint(m.b), "stil klein", !ok) : null,
          m.st !== "wacht" ? knop("Opnieuw", () => zeker(`Match ${m.id} opnieuw laten spelen vanaf 0-0?`, "Opnieuw spelen", "opnieuw", { match: m.id }, "De match wordt opnieuw gespeeld."), "stil klein", !ok) : null));
      }))];
    });
  }

  function prijsVak(prijzen, ok) {
    const l = [0, 1, 2].map((n) => el("input", { id: `p-${n}`, maxLength: 60, value: prijzen[n] || "", autocomplete: "off" }));
    return el("form", { onsubmit: (e) => { e.preventDefault(); document.activeElement.blur(); doe("instelling", { veld: "prijzen", waarde: l.map((x) => x.value.trim()) }, "Prijzen opgeslagen."); } },
      el("div", { class: "raster" }, ...l.map((x, n) => el("div", { class: "veld" }, el("label", { htmlFor: x.id }, `Prijs voor plek ${n + 1}`), x))),
      el("div", { class: "knoppen" }, el("button", { type: "submit", class: "stil", disabled: !ok }, "Prijzen opslaan")));
  }

  function tekenInstellingen(t, i, ok) {
    const s = i.instellingen;
    blok("instellingen", t && s ? [t.naam, t.fase, t.specialiteit, t.team_grootte, t.best_of, t.best_of_finale, t.max_spelers, t.kit, t.start_op, s, i.kits, ok] : null, () => {
      const vast = t.fase === "bezig", zet = (veld, waarde) => doe("instelling", { veld, waarde }, "Opgeslagen.");
      let n = 0;
      const veld = (label, invoer) => { invoer.id = `i-${n++}`; return el("div", { class: "veld" }, el("label", { htmlFor: invoer.id }, label), invoer); };
      const keuze = (label, sleutel, waarde, opties, getal, uit) => {
        const e = el("select", { disabled: !ok || uit });
        if (!opties.some(([w]) => String(w) === String(waarde))) opties = [[waarde, String(waarde)], ...opties];
        e.append(...opties.map(([w, tekst]) => el("option", { value: w, selected: String(w) === String(waarde) }, tekst)));
        e.onchange = () => { const w = getal ? Number(e.value) : e.value; e.blur(); zet(sleutel, w); };
        return veld(label, e);
      };
      const vink = (label, sleutel, waarde, uit) => el("label", { class: "vink" }, el("input", { type: "checkbox", checked: waarde, disabled: !ok || uit, onchange: (e) => zet(sleutel, e.target.checked) }), label);
      const bo = [1, 3, 5, 7, 9].map((x) => [x, `Best of ${x}`]);
      const naam = el("input", { value: t.naam, maxLength: 40, disabled: !ok, onchange: (e) => zet("naam", e.target.value) });
      const lokaal = t.start_op ? new Date(new Date(t.start_op) - new Date(t.start_op).getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : "";
      const start = el("input", { type: "datetime-local", value: lokaal, disabled: !ok || vast, onchange: (e) => { const w = e.target.value; e.target.blur(); zet("start_op", w ? new Date(w).toISOString() : null); } });
      return [el("h2", {}, "Instellingen"), vast ? el("p", {}, "Teams en best of staan vast zolang het toernooi loopt.") : null,
        el("div", { class: "raster" }, veld("Naam", naam),
          keuze("Teams", "team_grootte", t.team_grootte, [1, 2, 3, 4, 5].map((x) => [x, `${x}v${x}`]), true, vast),
          keuze("Matches", "best_of", t.best_of, bo, true, vast), keuze("Finale", "best_of_finale", t.best_of_finale, bo, true, vast),
          s.kits ? null : keuze("Kit", "kit", t.kit, (i.kits || []).map((k) => [k, k])),
          keuze("Specialiteit", "specialiteit", t.specialiteit, C.specialiteiten.map((x) => [x, x])),
          keuze("Maximum spelers", "max_spelers", t.max_spelers, [4, 8, 16, 32, 64, 128, 256].map((x) => [x, String(x)]), true),
          keuze("Verlies bij afwezigheid na", "afwezig", s.afwezig, [[30, "30 seconden"], [60, "1 minuut"], [120, "2 minuten"], [180, "3 minuten"], [300, "5 minuten"], [600, "10 minuten"]], true),
          keuze("Tijdslimiet per ronde", "ronde_limiet", s.ronde_limiet, [[0, "Geen"], ...[3, 5, 10, 15, 20].map((x) => [x, `${x} minuten`])], true),
          s.aftellen ? keuze("Aftellen per ronde", "aftellen", s.aftellen, [3, 5, 10, 15].map((x) => [x, `${x} seconden`]), true) : null,
          s.aftellen ? keuze("Rust tussen twee matches", "rust", s.rust, [[0, "Geen"], [15, "15 seconden"], [30, "30 seconden"], [60, "1 minuut"], [120, "2 minuten"], [300, "5 minuten"]], true) : null,
          s.tier_check ? keuze("Tiers controleren", "tier_check", s.tier_check, [["corrigeren", "Ja, en corrigeren"], ["tonen", "Alleen laten zien"], ["uit", "Nee"]]) : null,
          veld("Starttijd", start)),
        s.kits ? el("fieldset", { class: "groep" }, el("legend", {}, "Kits"), el("p", {}, "Eén kit: iedereen speelt altijd daarmee. Meer kits: elke ronde een willekeurige, nooit twee keer dezelfde tegen één tegenstander."),
          el("div", { class: "raster" }, ...(i.kits || []).map((k) => el("label", { class: "vink" }, el("input", { type: "checkbox", checked: s.kits.includes(k), disabled: !ok || (s.kits.length === 1 && s.kits[0] === k),
            onchange: (e) => zet("kits", e.target.checked ? [...s.kits, k] : s.kits.filter((x) => x !== k)) }), k)))) : null,
        s.prijzen ? prijsVak(s.prijzen, ok) : null,
        el("div", { class: "raster" }, vink("Automatisch starten op de starttijd", "auto_start", s.auto_start, vast || !t.start_op), vink("Spelers melden zich klaar", "klaar_check", s.klaar_check),
          vink("Sterksten komen elkaar laat tegen", "seed_op_tier", s.seed_op_tier, vast), vink("Blokken plaatsen mag", "bouwen", s.bouwen), vink("Arena slopen mag", "slopen", s.slopen),
          vink("Leven herstelt door eten", "natuurlijk_herstel", s.natuurlijk_herstel),
          ...(s.aftellen ? [vink("Spelers delen hun kit zelf in", "kit_indeling", s.kit_indeling), vink("Honger", "honger", s.honger), vink("Teamgenoot raken kan", "team_schade", s.team_schade),
            vink("Meekijken mag", "kijkers", s.kijkers), vink("Willekeurige arena", "arena_willekeurig", s.arena_willekeurig), vink("Spelers gloeien door muren", "gloeien", s.gloeien)] : []),
          ...(s.kits ? [vink("Finaleshow, iedereen kan rondvliegen", "finale_show", s.finale_show), vink("Reserves vallen in bij de start", "reserve_invallen", s.reserve_invallen, vast)] : []))];
    });
  }

  function tekenSpelers(t, i, ok) {
    blok("spelers", t && t.fase !== "geannuleerd" ? [d.spelers, t.fase, t.team_grootte, i.online, ok, d.standaard] : null, () => {
      const online = new Set((i.online || []).map((x) => x.toLowerCase())), voor = t.fase === "open" || t.fase === "gesloten";
      const uit = [el("h2", {}, `Spelers (${d.spelers.length})`)];
      if (voor) {
        const inv = (id, extra = {}) => el("input", { id, autocomplete: "off", spellcheck: false, ...extra });
        const naam = inv("v-naam", { maxLength: 17 }), echt = inv("v-echt", { maxLength: 40 }), groep = inv("v-team", { maxLength: 20 });
        const spec = el("select", { id: "v-spec" }, ...C.specialiteiten.map((x) => el("option", { value: x, selected: x === t.specialiteit }, x)));
        const tier = el("select", { id: "v-tier" }, ...TIERS.map((x) => el("option", { value: x, selected: x === "GEEN" }, x === "GEEN" ? "Geen tier" : x)));
        const v = (l, e) => el("div", { class: "veld" }, el("label", { htmlFor: e.id }, l), e);
        uit.push(el("form", { class: "voeg", onsubmit: (e) => {
          e.preventDefault();
          document.activeElement.blur();
          doe("voegtoe", { naam: naam.value.trim(), echte_naam: echt.value.trim() || null, specialiteit: spec.value, tier: tier.value, team: groep.value.trim() || null }, `${naam.value.trim()} staat op de lijst.`);
        } }, v("Minecraft-naam", naam), v("Echte naam", echt), v("Specialiteit", spec), v("Tier", tier), t.team_grootte > 1 ? v("Team", groep) : null,
        el("button", { type: "submit", disabled: !ok }, "Toevoegen")));
      }
      uit.push(el("ul", { class: "rijen" }, ...(d.spelers.length ? d.spelers.map((s, n) => el("li", {},
        el("div", { class: "info" }, el("strong", { class: online.has(s.naam.toLowerCase()) ? "online" : "", title: online.has(s.naam.toLowerCase()) ? "Online" : "Offline" }, s.naam),
          el("small", {}, [s.echte_naam || (d.standaard ? null : "naam onbekend"), `${s.specialiteit} ${s.tier === "GEEN" ? "geen tier" : s.tier}`, s.team && `team ${s.team}`, s.tier_bron === "-" ? "staat op geen tierlijst" : s.tier_bron?.length > 1 && (s.tier === s.tier_echt ? `klopt met ${s.tier_bron}` : `${s.tier_bron} zegt ${s.tier_echt}`), voor && n >= t.max_spelers && `reserve ${n + 1 - t.max_spelers}`].filter(Boolean).join(", "))),
        el("div", { class: "knoppen" }, voor ? knop("Verwijderen", () => zeker(`${s.naam} van de lijst halen?`, "Verwijderen", "verwijder", { naam: s.naam }, `${s.naam} is verwijderd.`), "stil klein", !ok)
          : t.fase === "bezig" ? knop("Diskwalificeren", () => zeker(`${s.naam} diskwalificeren? De tegenstander gaat door.`, "Diskwalificeren", "dq", { naam: s.naam }, `${s.naam} ligt eruit.`), "stil klein", !ok) : null)))
        : [el("li", {}, "Nog geen aanmeldingen.")])));
      return uit;
    });
  }

  $("wisranglijst").addEventListener("click", () => zeker("De hele ranglijst en alle profielen wissen? Alle uitslagen verdwijnen en dit kan niet terug.", "Wissen", "wisranglijst", {}, "Ranglijst en profielen zijn leeg."));
  $("wis").addEventListener("click", () => zeker("Alle afgelopen en gestopte toernooien van de site wissen? Dit kan niet terug.", "Wissen", "wis", {}, "De site is opgeruimd."));

  if (token) open(); else naarLogin();
})();
