// Matchoverzicht en de uitslagkaart die je kunt downloaden of delen.
window.Kaart = (() => {
  "use strict";
  const { el, skin, getal, naarSpeler, api } = window.B;
  const W = 1200, H = 675;

  const beeld = (n) => new Promise((ok) => {
    const i = new Image();
    i.crossOrigin = "anonymous";
    i.onload = () => ok(i);
    i.onerror = () => ok(null);
    setTimeout(() => ok(null), 6000);
    i.src = `https://mc-heads.net/body/${skin(n)}/300`;
  });

  function passend(c, tekst, font, groot, breed) {
    do { c.font = `${groot}px ${font}`; groot -= 2; } while (c.measureText(tekst).width > breed && groot > 18);
  }

  /** m: {kop, onder, links, rechts} met per kant {naam, spelers, score, wint}. */
  async function maak(m) {
    await Promise.all([document.fonts.load('40px "Bowlby"'), document.fonts.load('700 40px "Barlow C"')]);
    const c = el("canvas", { width: W, height: H, role: "img" }), x = c.getContext("2d");
    c.setAttribute("aria-label", `${m.kop}: ${m.links.naam} ${m.links.score} - ${m.rechts.score} ${m.rechts.naam}`);
    x.fillStyle = "#d92d3a"; x.fillRect(0, 0, W, H);
    x.fillStyle = "#1f5fd6";      // zelfde trap van blokken als bovenaan de site
    for (let i = 0; i < 8; i++) x.fillRect(W / 2 + (3.5 - i) * 40, (H / 8) * i, W, H / 8 + 1);
    const poppen = await Promise.all([m.links, m.rechts].map((k) => Promise.all(k.spelers.slice(0, 5).map(beeld))));
    x.imageSmoothingEnabled = false;
    [m.links, m.rechts].forEach((k, z) => {
      const l = poppen[z], n = l.length, hoog = n > 2 ? 270 : 330, breed = hoog / 2.4, stap = n > 1 ? Math.min(breed * 0.86, 380 / n) : 0, mid = z ? 905 : 295;
      l.forEach((img, i) => {
        const cx = mid + (i - (n - 1) / 2) * stap, y = 575 - hoog;
        x.save();
        x.globalAlpha = k.wint ? 1 : 0.55;
        x.translate(cx, y);
        if (z) x.scale(-1, 1);
        if (img) { const b = (hoog * img.width) / img.height; x.drawImage(img, -b / 2, 0, b, hoog); }
        else { x.globalAlpha *= 0.4; x.fillStyle = "#fff"; const e = hoog / 32; x.fillRect(-4 * e, 0, 8 * e, 8 * e); x.fillRect(-8 * e, 8 * e, 16 * e, 12 * e); x.fillRect(-4 * e, 20 * e, 8 * e, 12 * e); }
        x.restore();
      });
    });
    x.textAlign = "center"; x.textBaseline = "middle"; x.fillStyle = "#fff";
    passend(x, m.kop, '"Bowlby"', 54, 1080); x.fillText(m.kop, W / 2, 68);
    passend(x, m.onder, '"Barlow C"', 32, 1000); x.fillText(m.onder, W / 2, 122);
    x.font = '120px "Bowlby"'; x.fillText(`${m.links.score}-${m.rechts.score}`, W / 2, 390);
    [m.links, m.rechts].forEach((k, z) => {
      const l = z ? 620 : 20;
      x.fillStyle = k.wint ? "#ffc531" : "#1b2440"; x.fillRect(l, 575, 560, 80);
      x.fillStyle = k.wint ? "#1b2440" : "#fff";
      passend(x, k.naam, '"Bowlby"', 40, 520); x.fillText(k.naam, l + 280, 617);
    });
    return c;
  }

  const bestand = (c) => new Promise((ok) => c.toBlob(ok, "image/png"));

  /** Opent het venster met de uitslag, de cijfers per speler en de kaart. */
  async function toon(m, toernooiId, matchId) {
    const v = document.getElementById("uitslag"), vak = el("div", { class: "kaartvak" }, el("p", {}, "De kaart wordt gemaakt."));
    const cijfers = el("div", { class: "cijfers" }), knoppen = el("div", { class: "knoppen" });
    v.replaceChildren(el("h2", {}, m.kop), vak, knoppen, cijfers, el("form", { method: "dialog" }, el("button", {}, "Sluiten")));
    if (!v.open) v.showModal();
    maak(m).then((c) => {
      vak.replaceChildren(c);
      const naam = `uitslag-${m.links.naam}-${m.rechts.naam}.png`.replace(/[^\w.-]+/g, "_");
      const kopie = el("button", { type: "button", onclick: async () => {
        const a = el("a", { href: URL.createObjectURL(await bestand(c)), download: naam });
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      } }, "Uitslagkaart downloaden");
      knoppen.replaceChildren(kopie);
      if (navigator.canShare?.({ files: [new File([""], naam, { type: "image/png" })] }))
        knoppen.append(el("button", { type: "button", onclick: async () => { try { await navigator.share({ files: [new File([await bestand(c)], naam, { type: "image/png" })] }); } catch { /* geannuleerd */ } } }, "Delen"));
    }).catch(() => vak.replaceChildren(el("p", {}, "De kaart maken lukte niet in deze browser.")));
    try {
      const l = await api(`resultaten?select=naam,hits,combo,schade,kills&toernooi_id=eq.${toernooiId}&match_id=eq.${matchId}&order=id`);
      if (!l.length) return;
      cijfers.replaceChildren(el("div", { class: "tabelvak" }, el("table", {}, el("thead", {}, el("tr", {}, ...["Speler", "Kills", "Hits", "Combo", "Schade"].map((k) => el("th", { scope: "col" }, k)))),
        el("tbody", {}, ...l.map((s) => el("tr", {}, el("th", { scope: "row" }, naarSpeler(s.naam)), ...[s.kills, s.hits, s.combo, s.schade].map((k) => el("td", {}, getal(k)))))))),
      el("p", { class: "hulp" }, "Schade is in halve hartjes. De inventory's bekijk je in-game met /toernooi overzicht."));
    } catch { /* cijfers zijn extra */ }
  }
  return { toon };
})();
