# AirGuard — Severe Winter Smog & Air Quality Assistant

AirGuard is a GenAI-powered web application helping families and residential communities navigate severe winter smog and urban air pollution through live telemetry, science-grounded exposure modeling, budget-matched indoor air hygiene, and collective neighborhood action.

---

## Problem Statement Alignment
Winter thermal inversions trap PM2.5, PM10, and traffic NO₂ near ground level, turning routine commutes and indoor habits into major respiratory hazards. AirGuard translates real-time air quality into structured, actionable guidance across two dedicated modes:
- **Family Mode**: Time-blocked daily routines (`Morning`, `Midday`, `Evening`, `Night`), budget-tiered indoor air quality hacks (`Free`, `DIY Low-Cost`, `Device`) with **Smog Myth vs. Fact** busting, and lifestyle swaps.
- **Community / RWA Mode**: Collective neighborhood initiatives (carpool rosters, no-idling school/gate zones, zero leaf/waste burning watches) and a one-click copyable **WhatsApp / Society Notice** generator.
- **Direct Impact & Live Weekly Calculator**: Every recommendation surfaces a **Direct Impact** block (Personal Health Benefit, Community/Emission Benefit, Why This Works), while checking off habits dynamically recalculates weekly PM2.5 dose avoided, cigarette-equivalents, and CO₂/NOₓ/PM2.5 savings via deterministic equations.

---

## Architecture Diagram

```text
+-----------------------------------------------------------------------------+
|                              React UI (Tailwind v4)                         |
|  HeaderBar (City Autocomplete + Demo/Key Modal)                             |
|  AqiDashboard (Telemetry + Best Ventilation Window + 24h PM2.5 Sparkline)   |
|  ProfileBar (Family / Community Toggle + Draft -> Commit Action)            |
|  ActionHub (Tabs + Direct Impact + WeeklyImpactSummary) | CommunityHub | Chat|
+-------------------+-----------------------------------+---------------------+
                    |                                   |
                    v                                   v
+---------------------------------------+  +----------------------------------+
|     useAirQuality / airQualityService |  |  useSmogAssistant / geminiService |
|  - Open-Meteo Geocoding + AQI + Weather|  |  - Lazy @google/genai SDK        |
|  - AbortSignal stale-request cancel   |  |  - responseSchema + Zod parsing  |
|  - 15m TTL coord cache (cacheService) |  |  - 2.5s cooldown + 429/503 retry |
|  - Curated offline presets fallback   |  |  - Deterministic Demo Mode       |
+-------------------+-------------------+  +----------------+-----------------+
                    |                                       |
                    +-------------------+-------------------+
                                        v
                     +------------------------------------+
                     |   Pure Domain, Security & Science  |
                     |  - sanitize.ts (XSS/place guards)  |
                     |  - impactCalculator.ts             |
                     |  - iaqBaselines.ts & schemas.ts    |
                     +------------------------------------+
```

---

## Setup Instructions

### 1. Install Dependencies
```bash
npm install
```

### 2. Zero-Key Demo Mode (Default)
Run immediately without any API key:
```bash
npm run dev
```
Without `VITE_GEMINI_API_KEY`, AirGuard runs in **Demo Mode**, generating schema-compliant plans and Q&A replies deterministically from live/fallback AQI data, `impactCalculator.ts`, and `iaqBaselines.ts`.

### 3. Live Gemini Mode (Optional)
Create `.env` from `.env.example`:
```bash
cp .env.example .env
```
Set your key in `.env`:
```env
VITE_GEMINI_API_KEY=your_gemini_api_key_here
```
Alternatively, click the **Demo Mode** badge in the top header to enter a temporary key stored **only in `sessionStorage`** for the active browser tab.

---

## Security & Efficiency Highlights
- **Zero Persistent Secret Storage**: Optional runtime API keys are stored strictly in `sessionStorage` (never `localStorage`, never hardcoded).
- **Prompt Injection & XSS Defense**: `sanitizeUserInput` strips control characters, `<script>`/`<style>` blocks, and HTML brackets; `validateLocationQuery` validates raw place names before network calls; `promptBuilder.ts` hardens system instructions against rule overrides; React JSX renders all AI text safely without `dangerouslySetInnerHTML`.
- **Schema Validation**: All structured Gemini outputs pass strict Zod runtime validation (`ActionPlanResponseSchema`, `ChatReplySchema`), falling back cleanly to Demo Mode if malformed.
- **Token & Bandwidth Efficiency**:
  - `@google/genai` is dynamically imported only when a live key is active.
  - AQI telemetry caches for 15 minutes keyed by 2-decimal rounded lat/lon (`sessionStorage` + memory).
  - Generated plans cache by `city + AQI bucket + profile hash`.
  - `AbortController` cancels stale city/autocomplete/AI requests; live AI calls enforce a 2.5s client cooldown and up to 2 exponential-backoff retries on `429`/`503`.

---

## Scripts & Testing
```bash
npm test              # Run Vitest unit test suite (npx vitest run)
npx tsc --noEmit      # Strict TypeScript check
npm run lint          # Run oxlint static analysis
npm run build         # TypeScript project build + Vite production bundle
```
