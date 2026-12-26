# Fabian PvP Toernooi: website

Alleen om te kijken: live bracket, je eigen voortgang en statistieken. Aanmelden kan alleen in de game, bij de NPC in de lobby (vanaf plugin 1.17.0). Gewone HTML, CSS en JavaScript, gemaakt voor GitHub Pages (elke push naar `main` publiceert).

- `index.html?naam=...`: opent meteen de voortgang van die speler. De plugin stuurt deze link na het aanmelden.
- `beheer.html`: adminpagina met login. Opdrachten lopen via de database naar de plugin (vanaf versie 1.1.0) en verlopen na 45 seconden als de server uit staat.
- Admins staan in de tabel `intern.admins`, wachtwoorden alleen als hash.
- `speler.html?naam=...`: profiel van een speler. `kaart.js` maakt de uitslagkaart, `basis.js` is gedeelde code.
- Uitslagen staan in de tabel `resultaten`; de view `ranglijst` telt de punten. Die blijven staan als je oude toernooien wist.
- `overlay.html`: doorzichtige overlay voor OBS (1920 bij 1080), leest elke seconde de tabel `live`. `?demo=1` en `?demo=teams` tonen een voorbeeld. Uitleg staat op `obs.html`.
- `config.js`: Supabase-adres, server-IP (nog leeg) en de lijst met specialiteiten.
- Data staat in het Supabase-project `fabian-pvp-toernooi`, tabellen `toernooien` en `inschrijvingen`. De plugin is de baas en stuurt elke paar seconden de stand.
- Echte namen zijn niet via de site op te vragen, alleen de plugin krijgt ze.
- Toernooi weghalen uit "Eerdere kampioenen": rij verwijderen in de tabel `toernooien`.
- Een gratis Supabase-project kan na een tijd zonder gebruik op pauze gaan. Zet het dan weer aan in het Supabase-dashboard.
