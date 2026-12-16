# Doek op

Speelse schoonmaak-app voor twee huisgenoten: een rood pixelart-gordijn, elke dag twee kleine taken. Gebouwd op de [md3-git-app-starter](../md3-git-app-starter): React, Vite, Material 3 (mtrl) voor het kader, git-as-backend voor de data, PWA plus optionele Tauri-app voor Android.

- **Kader (Material 3):** bovenbalk, onderbalk, Taken, Instellingen, dialogen. `src/App.tsx`, `src/views/`.
- **Podium (eigen ontwerp, geen Material):** gordijn, kaarten, pixelart, bubbels. Alles in `src/stage/`, met eigen kleuren in `stage.css`. Het volgt het thema niet.
- **Logica:** `src/plan.ts` (pure functies: frequenties, wie doet wat vandaag, afvinken, ongedaan maken). Getest in Node met `npm test`.
- **Data:** `doekop/tasks.json`, `rooms.json`, `people.json` in de repo die jullie kiezen. Zie het README in die map.
- **Oude demo en PDF:** staan alleen lokaal (niet in deze publieke repo); `scripts/make_pdf.py` maakt de PDF.

## Delen met je huisgenoot
1. Maak een privé-repo (bijv. `huis-data`) en voeg de ander toe als collaborator met schrijfrechten.
2. Beide telefoons: Instellingen, inloggen, dezelfde repo kiezen. Typ je naam (alleen jouw naam, op dat toestel; dezelfde naam op een tweede toestel is dezelfde persoon). Meer dan twee huisgenoten kan.
3. Wie welke taak krijgt volgt uit een hash van de dag en de taak-id, dus elk toestel rekent hetzelfde uit en twee telefoons pakken niet dezelfde taak. Wie niets meer van zichzelf heeft, pakt een taak van een ander.

## Meldingen
- **Android-app:** dagelijkse herinnering op een instelbare tijd (lokaal ingepland voor 14 dagen, overgeslagen als je al klaar bent) en een melding als je huisgenoot iets afvinkt. Die tweede komt pas wanneer de app de wijziging ophaalt (openen of terugkomen), want zonder server is er geen push op de achtergrond.
- **Browser/PWA:** alleen meldingen terwijl de pagina open staat; geen geplande herinneringen.
- Code: `src/notify.ts`, `src/Notifier.tsx`; Tauri plugin `tauri-plugin-notification`, recht `notification:default`.

## Commando's
```
npm run dev | build | test | test:ui
npm run test:android      # in de env-shell: debug-APK bouwen, emulator, installeren
```
Android: identifier `eu.mullerwager.doekop`. Na `npx tauri android init --ci` `MainActivity.kt` (inset-fix) opnieuw plaatsen, zie de starter.
Deploy: push naar `main`, GitHub Actions publiceert naar Pages (eerst Pages-bron op "GitHub Actions" zetten).
