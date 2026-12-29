# Giza Plateau 3D — WGS84 Archaeological Explorer

Interactive 1:1 WGS84 3D explorer of the Giza Plateau built with **React**, **TypeScript**, and **Three.js**. Renders the Great Pyramid of Khufu, Khafre, Menkaure, and the Great Sphinx with procedural limestone PBR materials, live WGS84/UTM36R GPS tracking, monument geofencing, 2500 BC time-era reconstruction, and a real-time Smart Comfort Meter.

## Key Features

- **1:1 WGS84 Geospatial Mapping:** Converts real-world latitude/longitude coordinates to Three.js world space with DMS formatting, UTM Zone 36R projection, geodesic distance metrics, and per-monument geofencing (`src/utils/gizaLogic.ts`).
- **Procedural 3D Monuments & Terrain:** Modular Three.js scene (`EffectComposer`, `UnrealBloomPass`, `RoomEnvironment` PBR, instanced geometry, OrbitControls, and smooth camera fly-to animations).
- **Smart Comfort Meter:** Combines Open-Meteo temperature, UV, wind, and solar radiation data (with deterministic offline fallback) against Giza microclimate heat profiles (`Sphinx Trench`, `Limestone Plaza`, `Menkaure Ridge`, `Open Plateau`) and crowd-load scoring.
- **Bilingual UI (EN / AR):** Full English and Arabic archaeological dossiers and navigation controls.

## Architecture

```text
3d-model-giza/
├── src/
│   ├── App.tsx                 # React UI shell, search, GPS input, controls & overlays
│   ├── giza/
│   │   ├── scene.js            # Three.js renderer, lighting, post-processing, camera loop
│   │   ├── monuments.js        # Khufu, Khafre, Menkaure, Sphinx geometry & EN/AR metadata
│   │   ├── terrain.js          # Plateau elevation model, materials & instancing helpers
│   │   ├── gps.js              # Live browser geolocation & coordinate display bindings
│   │   └── comfortMeter.js     # Open-Meteo weather integration & zone comfort scoring
│   └── utils/
│       ├── gizaLogic.ts        # Pure WGS84/UTM36R math, geofencing & comfort calculations
│       └── gizaLogic.test.ts   # Node test suite for geospatial & comfort logic
├── index.html
├── package.json
└── vite.config.ts
```

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons
- **3D / WebGL:** Three.js (`OrbitControls`, `RoomEnvironment`, `EffectComposer`, `UnrealBloomPass`)
- **Weather / Geo:** Open-Meteo API, Browser Geolocation API, WGS84 / UTM36R projection

## Setup & Local Development

```bash
git clone https://github.com/muhamedgad444-netizen/3d-model-giza.git
cd 3d-model-giza
npm install
npm run dev
```

Open `http://localhost:3000`.

### Scripts

```bash
npm run lint                            # TypeScript type-check (tsc --noEmit)
npm run build                           # Production Vite build
npx tsx --test src/utils/gizaLogic.test.ts  # Run geospatial & comfort unit tests
```