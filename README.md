# Roll Ready (Deliverable A prototype)

A browser-based check for a wheelchair user planning an outdoor rolling session in Bournemouth.

## Files
| File | Purpose |
|---|---|
| `index.html` | Semantic page structure and live regions |
| `style.css` | Layout, typography, status colours and high-contrast theme |
| `app.js` | Loads settings, calls Open-Meteo, assesses conditions, updates the page |
| `config.json` | Activity profile, locations, thresholds, labels, advice and checklist |
| `README.md` | These instructions |

## Run locally
1. Open the `rolling-prototype` folder in VS Code.
2. Install the **Live Server** extension (by Ritwick Dey).
3. Right-click `index.html` and choose **Open with Live Server**.

Opening `index.html` by double-clicking will not work, because browsers block reading `config.json` from `file://`. An internet connection is required; no API key is needed.

## Edit `config.json`
Save the file, then let Live Server reload the page or press **Refresh data**.

| Key | Effect |
|---|---|
| `defaultLocation`, `otherLocations` | Locations in the menu and their coordinates |
| `thresholds` | `maxWindSpeedKmh`, `minTempC`, `maxTempC`, `maxPm25` |
| `cautionMargin` | How close to a limit triggers "Roll with care" |
| `statusLabels` | Icon and wording for each status |
| `recommendations` | Advice text; `{value}` and `{limit}` are filled in automatically |
| `checklist` | Pre-departure items |

Keep valid JSON: double quotes around text, numbers without quotes, no trailing commas.

Try it: set `maxWindSpeedKmh` to `1` and refresh. Unless the air is almost still, the verdict changes to "Postpone your session".

## How status is decided
The worst of the three readings sets the overall status. A value beyond a limit means postpone; a value within the caution margin means take care.

## Accessibility (designed towards WCAG 2.2 AA)
Semantic landmarks, skip link, visible focus, `aria-live="polite"` advice, high-contrast mode, targets of at least 48px, icons and text alongside colour, and reduced-motion support.

**Still to test:** keyboard-only use, a screen reader (NVDA or VoiceOver), 200% and 400% zoom, and an automated check (axe or Lighthouse).

## Limitations
Thresholds are illustrative assumptions, not clinically validated. The app does not check rain, gusts, gradients or surface conditions.
