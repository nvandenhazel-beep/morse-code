# Morse-Code

**Morse-Code** is een interactieve, donkere studio/radio casual microlearning-game voor het **herkennen**, **vertalen** en **zelf uitsturen** van hedendaagse Internationale Morsecode (**ITU-R M.1677-1**), ontworpen als los speelbare webapplicatie (desktop & mobiel) én als host-overlay-module voor de *Casual Games*-suite.

> **Alle rechten voorbehouden (geen open source).**
> Deze repository is openbaar deelbaar om in te zien, maar de broncode mag niet zonder uitdrukkelijke toestemming van de eigenaar worden gekopieerd, verspreid of commercieel hergebruikt.

## Inhoud & Speldidactiek
- **30 campagnelevels** verspreid over **5 hedendaagse werelden** (6 levels per wereld, opgebouwd volgens **Zaagtandcurve** & ***Kishōtenketsu*** met FTUE, *worked examples*, bruglevels en storings-/twistlevels):
  1. **Wereld 1 — Eerste Signalen & Noodoproep** (*Basispost*): Koch-start (`K M U R E S O`), 18/6 WPM Farnsworth, Straight Key en het internationale `<SOS>`-prosign.
  2. **Wereld 2 — Off-Grid & Noodcommunicatie** (*Veldpost*): `N A P T L W I`, Nederlandse noodwoorden en signaalfading (`QSB`).
  3. **Wereld 3 — Luchtvaartbakens (VOR & ILS)** (*Vluchtleiding*): `J Z F Y C V G`, authentieke **1020 Hz** cockpit-toon, Nederlandse bakens (`SPL`, `RTM`, `PAM`, `AMS`, `EEL`, `SPY`) en onderhoudsbaken `TEST`.
  4. **Wereld 4 — Zeevaart, Seinlamp & Cijfers** (*Kustwacht*): Volledig alfabet (`H B D X Q`), symmetrische 5-elementen cijfers (`0–9`), SOLAS **Aldis-daglichtseinlamp** en optische radiostilte (`EMCON`).
  5. **Wereld 5 — Moderne Radioamateur (CW)** (*Zendstation*): Leestekens (`. , ? / @`), prosigns (`<AR>`, `<SK>`, `<KN>`, `<BT>`), Q-codes (`CQ`, `QTH`, `QSL`, `QRS`, `RST 599`, `73`), QRN-bandruis en vloeiende 20 WPM QSO's.
- **0-fouten meesterschap + herhaalronde**: Fouten breken de les niet af — gemiste tekens oefen je direct aan het einde van de ronde extra, en het level wordt ontgrendeld zodra je het in één keer met **0 fouten** haalt (met **1–3 kwaliteitssterren** op puur gehoor en strakke Straight Key ritme-ratio).
- **5× `∞` Eindeloze modi** + **Herhaal-oproep** (*Spaced Retrieval*), **Seinrang (`SEIN-I` t/m `SEIN-V`)**, **Vaardigheidskaart met letter-heatmap**, **Compact Seindossier** (met klikbare 18 WPM voorbeluistering), **Live Signaal-Inspecteur (`CW {}`)**, **Vrije Seinbank & Vertaler** en **JSON backup/herstel**.

## Projectstructuur
- `morse-code.html` — Hoofd-instappagina voor lokale server / hosting
- `morse-code-standalone.html` — Zelfstandig enkel HTML-bestand (offline speelbaar)
- `server.js` — Zero-dependency Node.js statische server (geschikt voor Cloud Run)
- `css/morse.css` — Donkere studio/radio styling (scoped met `.mc-*`)
- `data/morse/` — Werelden (`worlds.json`), 30 campagnelevels (`levels.json`) en naslagdata (`dictionary.json`)
- `js/engine/morse/` — Pure DOM-vrije spelmotor (`morseTable`, `timing`, `keyDecoder`, `scoring`, `hints`, `progress`, `generator`, `storage`)
- `js/ui/morse/` — Responsive UI (`worldMapView`, `lessonView`, `sandboxView`, `seindossierView`, `signalInspectorView`, `morseAudio`, `morseOverlay`)
- `tests/morse/` — Geautomatiseerde unit tests (`node --test`)
- `tools/` — Content-validator (`validate_morse_content.py`) en standalone HTML-builder (`build_standalone_html.py`)

## Lokaal starten & testen
Vereist **Node.js 22+** (geen `npm install` nodig, nul externe runtime-dependencies):

```bash
# Start lokale ontwikkelserver (standaard op poort 8080)
npm start

# Draai alle geautomatiseerde unit tests
npm test

# Valideer alle JSON-data (5 werelden, 30 levels, ITU-tekens)
npm run validate

# Bouw opnieuw het losse standalone HTML-bestand
npm run build:standalone
```

## Koppelen aan een hoofdgame (Overlay API)
Importeer `openMorseCode` of `mountMorseCode` uit `js/ui/morse/morseOverlay.js`:

```js
import { openMorseCode } from './js/ui/morse/morseOverlay.js';

const overlay = await openMorseCode({
  storageKey: 'morse_code_v1',
  onStatsChange: (progress) => {
    // Synchroniseer voortgang / Seinrang met de hoofdgame
  },
});
```

## Licentie
**Alle rechten voorbehouden (UNLICENSED).** Deze code is geen open-sourcesoftware.
