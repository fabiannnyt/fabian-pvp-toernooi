(async () => {
  "use strict";
  const { el, NAAM, pop, tier, datum, getal, naarSpeler, api } = window.B, $ = (id) => document.getElementById(id);
  const naam = (new URLSearchParams(location.search).get("naam") || "").trim();
  const melding = (t) => { $("melding").textContent = t; $("melding").hidden = !t; };
  $("pop").append(pop(naam));
  if (!NAAM.test(naam)) { melding("Vul hieronder een Minecraft-naam in om een profiel te bekijken."); return; }
  $("naam").textContent = naam;
  document.title = `${naam}, Fabian PvP Toernooi`;
  let p;
  try { p = await api("rpc/profiel", { p_naam: naam }); } catch { melding("Het profiel laden lukte niet. Ververs de pagina om het opnieuw te proberen."); return; }
  const s = p.stand;
  $("naam").textContent = s?.naam || p.aanmelding?.naam || naam;
  if (p.aanmelding) $("onder").replaceChildren(tier(p.aanmelding) || "");
  if (!s) { melding(p.aanmelding ? `${p.aanmelding.naam} is aangemeld, maar speelde nog geen match.` : `Van ${naam} zijn nog geen uitslagen bewaard.`); return; }
  $("punten").textContent = `Plek ${s.plek} op de ranglijst, ${s.punten} punten`;
  $("punten").hidden = false;
  const totaal = s.gewonnen + s.verloren;
  $("stand").replaceChildren(...[["Toernooien gewonnen", s.titels], ["Toernooien gespeeld", s.toernooien], ["Matches gewonnen", `${s.gewonnen} van ${totaal}`],
    ["Winstpercentage", `${Math.round((s.gewonnen / totaal) * 100)}%`], ["Kills", getal(s.kills)], ["Hits", getal(s.hits)], ["Beste combo", s.combo]]
    .map(([k, v]) => el("div", {}, el("dt", {}, k), el("dd", {}, String(v)))));
  $("cijfers").hidden = false;
  $("matchlijst").replaceChildren(...p.matches.map((m) => el("li", { class: m.gewonnen ? "gewonnen" : "verloren" },
    el("b", {}, `${m.voor}-${m.tegen}`),
    el("div", {}, el("strong", {}, m.gewonnen ? "Gewonnen van " : "Verloren van ", ...m.tegenstanders.flatMap((t, i) => [i ? ", " : "", naarSpeler(t)])),
      el("span", {}, `${m.ronde}, ${m.toernooi}, ${datum(m.tijd)}${m.reden && m.reden !== "gewonnen" ? ` (${m.reden})` : ""}`)),
    el("button", { type: "button", onclick: () => kaart(m) }, "Uitslag"))));
  $("matches").hidden = false;

  async function kaart(m) {
    let ploeg = [m.naam];
    try { ploeg = (await api(`resultaten?select=naam&toernooi_id=eq.${m.toernooi_id}&match_id=eq.${m.match_id}&gewonnen=eq.${m.gewonnen}&order=id`)).map((x) => x.naam); } catch { /* dan alleen deze speler */ }
    window.Kaart.toon({ kop: m.ronde, onder: `${m.toernooi}, ${m.specialiteit}`,
      links: { naam: m.team || ploeg.join(" & "), spelers: ploeg, score: m.voor, wint: m.gewonnen },
      rechts: { naam: m.tegenstanders.join(" & "), spelers: m.tegenstanders, score: m.tegen, wint: !m.gewonnen } }, m.toernooi_id, m.match_id);
  }
})();
