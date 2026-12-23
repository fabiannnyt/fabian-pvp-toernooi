# Fabian PvP Toernooi: website

Aanmelden en live bracket. Gewone HTML, CSS en JavaScript, gemaakt voor GitHub Pages (elke push naar `main` publiceert).

- `config.js`: Supabase-adres, server-IP (nog leeg) en de lijst met specialiteiten.
- Data staat in het Supabase-project `fabian-pvp-toernooi`, tabellen `toernooien` en `inschrijvingen`. De plugin is de baas en stuurt elke paar seconden de stand.
- Echte namen zijn niet via de site op te vragen, alleen de plugin krijgt ze.
- Toernooi weghalen uit "Eerdere kampioenen": rij verwijderen in de tabel `toernooien`.
- Een gratis Supabase-project kan na een tijd zonder gebruik op pauze gaan. Zet het dan weer aan in het Supabase-dashboard.
