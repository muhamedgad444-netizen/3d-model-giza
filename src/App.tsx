import { useEffect, useRef, useState } from 'react';
import { initGizaScene } from './giza/scene.js';
import './giza/giza.css';

type GizaApi = ReturnType<typeof initGizaScene>['api'];

export default function App() {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const apiRef = useRef<GizaApi | null>(null);
  const [searchText, setSearchText] = useState('');
  const [gpsInput, setGpsInput] = useState('');
  const isCompactInitial = typeof window !== 'undefined' && window.innerWidth <= 780;

  useEffect(() => {
    const host = canvasHostRef.current;
    const root = rootRef.current;
    if (!host || !root) return;

    const { api, dispose } = initGizaScene(host, root);
    apiRef.current = api;

    return () => {
      apiRef.current = null;
      dispose();
    };
  }, []);

  const call = <K extends keyof GizaApi>(fn: K, ...args: Parameters<GizaApi[K]>) => {
    const target = apiRef.current?.[fn] as ((...a: Parameters<GizaApi[K]>) => void) | undefined;
    if (target) target(...args);
  };

  return (
    <div ref={rootRef} className="giza-app" data-testid="giza-app">
      {/* Dedicated empty Three.js WebGL host — never mixed with React children */}
      <div ref={canvasHostRef} className="giza-canvas-host" data-testid="giza-canvas-host" />

      {/* Loading overlay */}
      <div id="loadingScreen" aria-live="polite">
        <div className="loading-title">Giza Plateau 3D</div>
        <div className="loading-sub">WGS84 Archaeological Survey · Photorealistic Limestone PBR</div>
        <div className="loading-track">
          <div id="loadingBar" />
        </div>
      </div>

      {/* 3D Projected Monument Labels */}
      <div id="labelsContainer" aria-label="3D monument labels" />

      {/* Non-blocking Toast Container */}
      <div id="toastContainer" aria-live="polite" />

      {/* Guided Tour Banner */}
      <div id="tourBanner" role="region" aria-label="Guided tour">
        <div className="tour-head">
          <span id="tourStepLabel">Guided Tour</span>
          <div className="panel-header-actions">
            <button id="btnTourPrev" type="button" className="icon-btn" onClick={() => call('nextTour', -1)}>
              Prev
            </button>
            <button id="btnTourNext" type="button" className="icon-btn" onClick={() => call('nextTour', 1)}>
              Next
            </button>
            <button id="btnTourEnd" type="button" className="icon-btn" onClick={() => call('toggleTour')}>
              End
            </button>
          </div>
        </div>
        <div id="tourText" />
      </div>

      {/* Geofence Proximity Alert Banner */}
      <div id="proximityBanner" role="region" aria-label="Monument proximity alert">
        <div className="prox-inner">
          <button id="proximityActionBtn" type="button" />
          <button
            type="button"
            className="icon-btn"
            aria-label="Dismiss proximity alert"
            onClick={() => call('dismissProximityAlert')}
          >
            ✕
          </button>
        </div>
      </div>

      {/* Left Panel: Controls, Era, Solar, Comfort Meter, Layers */}
      <aside id="ui" className={`panel${isCompactInitial ? ' collapsed' : ''}`} aria-label="Scene controls">
        <div className="panel-header">
          <div className="panel-title-wrap">
            <span id="appTitle" className="panel-title">Giza Plateau 3D</span>
          </div>
          <div className="panel-header-actions">
            <span id="fpsBadge">-- FPS</span>
            <button id="btnLang" type="button" className="icon-btn" onClick={() => call('toggleLang')}>
              AR
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label="Toggle controls panel"
              onClick={() => call('togglePanel', 'ui')}
            >
              ▾
            </button>
          </div>
        </div>

        <div className="panel-body">
          {/* Era */}
          <div className="section">
            <div className="section-head">
              <span id="secEraText">Time Era</span>
            </div>
            <div className="btn-row">
              <button id="btnModern" type="button" className="ctrl-btn active" onClick={() => call('setEra', 'modern')}>
                Modern Today
              </button>
              <button id="btnAncient" type="button" className="ctrl-btn" onClick={() => call('setEra', 'ancient')}>
                2500 BC Built
              </button>
            </div>
          </div>

          {/* Solar Time */}
          <div className="section">
            <div className="section-head">
              <span id="secSunText">Egypt Solar Time</span>
              <span id="sunTimeBadge" className="mono-val">10:15 EET</span>
            </div>
            <input
              id="sunSlider"
              type="range"
              min="0"
              max="24"
              step="0.25"
              defaultValue="10.25"
              aria-label="Egypt solar time"
              onChange={(e) => call('setSun', Number(e.target.value))}
            />
            <div className="btn-row btn-row-4">
              <button id="btnDawn" type="button" className="ctrl-btn" onClick={() => call('setSun', 6.5)}>
                Dawn
              </button>
              <button id="btnNoon" type="button" className="ctrl-btn" onClick={() => call('setSun', 12.5)}>
                Noon
              </button>
              <button id="btnSunset" type="button" className="ctrl-btn" onClick={() => call('setSun', 17.5)}>
                Sunset
              </button>
              <button id="btnNight" type="button" className="ctrl-btn" onClick={() => call('setSun', 21.5)}>
                Night
              </button>
            </div>
          </div>

          {/* Smart Comfort Meter */}
          <div id="comfortSection" className="section">
            <button
              id="comfortToggleBtn"
              type="button"
              className="comfort-header-btn"
              aria-expanded="true"
              onClick={() => call('toggleComfort')}
            >
              <span id="comfortTitleText" className="section-head">Smart Comfort Meter</span>
              <span className="comfort-score-wrap">
                <span id="comfortScoreBadge" className="comfort-level-yellow">-- / 100</span>
                <span id="comfortChevron">▾</span>
              </span>
            </button>
            <div className="comfort-body">
              <div className="comfort-gauge-track">
                <div id="comfortGaugeFill" />
              </div>
              <div className="comfort-meta-row">
                <span id="comfortStatusText" className="comfort-level-yellow">Moderate Caution</span>
                <span id="comfortZoneTag">Limestone Plaza (1.20×)</span>
              </div>
              <div className="wx-grid">
                <div className="wx-cell">
                  <span className="wx-lbl">Temp</span>
                  <span id="wxTemp" className="wx-val">--°C</span>
                </div>
                <div className="wx-cell">
                  <span className="wx-lbl">UV</span>
                  <span id="wxUv" className="wx-val">--</span>
                </div>
                <div className="wx-cell">
                  <span className="wx-lbl">Wind</span>
                  <span id="wxWind" className="wx-val">--</span>
                </div>
                <div className="wx-cell">
                  <span className="wx-lbl">Rad</span>
                  <span id="wxRad" className="wx-val">--</span>
                </div>
              </div>
              <div className="comfort-factors-row">
                <span id="comfortFactors">Crowd: --% · Heat: --%</span>
                <span id="comfortSourceTag">Giza Seasonal Model</span>
              </div>
              <div id="comfortRec" />
            </div>
          </div>

          {/* Navigation & Layers */}
          <div className="section">
            <div className="section-head">
              <span id="secNavText">Navigation & Layers</span>
            </div>
            <div className="btn-row">
              <button id="btnOrbit" type="button" className="ctrl-btn active" onClick={() => call('setNavMode', 'orbit')}>
                Orbit
              </button>
              <button id="btnWalk" type="button" className="ctrl-btn" onClick={() => call('setNavMode', 'walk')}>
                Walk & Climb
              </button>
            </div>
            <div id="modeHint" className="hint-line">
              Mouse: Orbit/Zoom · WASD/Arrows move · Space/C up/down
            </div>
            <div className="btn-row">
              <button id="btnXRay" type="button" className="ctrl-btn" onClick={() => call('toggleXRay')}>
                X-Ray Chambers
              </button>
              <button id="btnTour" type="button" className="ctrl-btn" onClick={() => call('toggleTour')}>
                Guided Tour
              </button>
              <button id="btnMeasure" type="button" className="ctrl-btn" onClick={() => call('toggleMeasure')}>
                Measure 2-Pt
              </button>
              <button id="btnLabels" type="button" className="ctrl-btn active" onClick={() => call('toggleLabels')}>
                3D Labels
              </button>
              <button id="btnGrid" type="button" className="ctrl-btn" onClick={() => call('toggleGrid')}>
                GPS Grid
              </button>
              <button id="btnAlign" type="button" className="ctrl-btn" onClick={() => call('toggleAlignments')}>
                Alignments
              </button>
              <button id="btnOverview" type="button" className="ctrl-btn" onClick={() => call('resetOverview')}>
                Overview
              </button>
              <button id="btnPano" type="button" className="ctrl-btn" onClick={() => call('flyToPanorama')}>
                Panorama
              </button>
              <button id="btnShare" type="button" className="ctrl-btn" onClick={() => call('shareView')}>
                Share View
              </button>
              <button id="btnHelp" type="button" className="ctrl-btn" onClick={() => call('toggleHelp')}>
                Help (?)
              </button>
            </div>
            <div id="measureResult" className="status-line" />
          </div>

          {/* Visual Quality */}
          <div className="section">
            <div className="section-head">
              <span id="secQualityText">Visual Quality</span>
            </div>
            <div className="btn-row btn-row-3">
              <button id="btnQHigh" type="button" className="ctrl-btn" onClick={() => call('setQuality', 'high')}>
                HIGH
              </button>
              <button id="btnQMed" type="button" className="ctrl-btn" onClick={() => call('setQuality', 'med')}>
                MED
              </button>
              <button id="btnQLow" type="button" className="ctrl-btn" onClick={() => call('setQuality', 'low')}>
                LOW
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Right Panel: Live GPS, Custom Coordinates, Walking Route & Monument Directory */}
      <aside id="rightPanel" className={`panel${isCompactInitial ? ' collapsed' : ''}`} aria-label="Monuments and GPS">
        <div className="panel-header">
          <div className="panel-title-wrap">
            <span id="dirTitle" className="panel-title">Monuments & GPS</span>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="Toggle monuments panel"
            onClick={() => call('togglePanel', 'rightPanel')}
          >
            ▾
          </button>
        </div>

        <div className="panel-body">
          {/* Live Visitor Tracker */}
          <div className="section">
            <div className="section-head">
              <span id="secTrackerText">Live Visitor Tracker</span>
            </div>
            <div className="btn-row">
              <button id="btnLiveGps" type="button" className="ctrl-btn" onClick={() => call('toggleLiveGps')}>
                Live GPS
              </button>
              <button id="btnSimWalk" type="button" className="ctrl-btn" onClick={() => call('toggleSimWalk')}>
                Simulated Walk
              </button>
            </div>
            <div id="gpsTrackerStatus" className="status-line">
              Idle — start Live GPS or Demo Walk
            </div>
          </div>

          {/* Jump to WGS84 GPS */}
          <div className="section">
            <div className="section-head">
              <span id="secGpsJumpText">Jump to WGS84 GPS</span>
            </div>
            <div className="field-row">
              <input
                id="gpsInput"
                type="text"
                className="text-input"
                placeholder="29.97526, 31.13758"
                value={gpsInput}
                onChange={(e) => setGpsInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') call('goToCustomGPS');
                }}
              />
              <button id="btnGpsGo" type="button" className="ctrl-btn" onClick={() => call('goToCustomGPS')}>
                Go
              </button>
            </div>
          </div>

          {/* Walking Route */}
          <div className="section">
            <div className="section-head">
              <span id="secRouteText">Walking Route</span>
            </div>
            <select id="routeFrom" className="select-input" aria-label="Route origin" />
            <select id="routeTo" className="select-input" aria-label="Route destination" />
            <div className="btn-row">
              <button id="btnRouteGo" type="button" className="ctrl-btn" onClick={() => call('buildRoute')}>
                Route
              </button>
              <button id="btnRouteClear" type="button" className="ctrl-btn" onClick={() => call('clearRoute')}>
                Clear
              </button>
            </div>
            <div id="routeResult" className="status-line" />
          </div>

          {/* Monument Directory */}
          <div className="section">
            <input
              id="monSearch"
              type="text"
              className="text-input"
              placeholder="Filter monuments..."
              value={searchText}
              onChange={(e) => {
                setSearchText(e.target.value);
                call('filterMonuments', e.target.value);
              }}
            />
            <div id="monList" role="list" aria-label="Monument directory" />
          </div>
        </div>
      </aside>

      {/* Monument Info Card */}
      <section id="infoCard" aria-label="Monument details">
        <div className="ic-header">
          <div>
            <h2 id="icTitle">Monument</h2>
            <div id="icEra" />
            <span id="icApprox" />
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="Close monument details"
            onClick={() => call('closeInfoCard')}
          >
            ✕
          </button>
        </div>
        <div id="icDims" />
        <div id="icGps" />
        <p id="icDesc" />
        <div id="icSources" />
        <div className="ic-actions">
          <button id="icPrevBtn" type="button" className="ctrl-btn" onClick={() => call('stepInfoCard', -1)}>
            Prev
          </button>
          <button id="icNextBtn" type="button" className="ctrl-btn" onClick={() => call('stepInfoCard', 1)}>
            Next
          </button>
        </div>
      </section>

      {/* Compass & Minimap */}
      <div id="compass" aria-hidden="true">
        <div id="compassNeedle">
          <span>▲</span>
          <span>N</span>
        </div>
      </div>

      <div id="minimapBox">
        <div id="minimapLabel">Plateau Map</div>
        <canvas id="minimap" width={168} height={168} aria-label="Giza Plateau minimap" />
      </div>

      {/* Bottom WGS84 Telemetry Bar */}
      <footer id="telemetryBar" aria-label="Live WGS84 coordinates">
        <span id="hudLat">--</span>
        <span className="tel-sep">·</span>
        <span id="hudLon">--</span>
        <span className="tel-sep">·</span>
        <span id="hudElev">-- m ASL</span>
        <span className="tel-sep tel-utm-sep">·</span>
        <span id="hudUtm">36R --</span>
      </footer>

      {/* Mobile Touch Navigation */}
      <div id="touchControls">
        <div id="joyBase">
          <div id="joyKnob" />
        </div>
        <div className="touch-vert">
          <button id="touchUpBtn" type="button" className="icon-btn" aria-label="Move up">
            ▲
          </button>
          <button id="touchDownBtn" type="button" className="icon-btn" aria-label="Move down">
            ▼
          </button>
        </div>
      </div>

      {/* Help Modal */}
      <div
        id="helpModal"
        role="dialog"
        aria-modal="true"
        aria-label="Navigation shortcuts and guide"
        onClick={(e) => {
          if (e.target === e.currentTarget) call('toggleHelp');
        }}
      >
        <div className="help-card">
          <div className="ic-header">
            <h2 className="panel-title">Giza Plateau 3D — Controls & Shortcuts</h2>
            <button type="button" className="icon-btn" onClick={() => call('toggleHelp')}>
              ✕
            </button>
          </div>
          <ul className="help-list">
            <li><strong>Drag / Scroll</strong> — Orbit, pan, and zoom across the 1:1 WGS84 plateau.</li>
            <li><strong>WASD / Arrows + Space / C</strong> — Fly or walk across terrain & stepped pyramids (Shift boosts speed).</li>
            <li><strong>M</strong> — Toggle 2-point geodesic distance, bearing & slope measurement.</li>
            <li><strong>L / T / H</strong> — Toggle 3D labels, Guided Tour, or this Help modal.</li>
            <li><strong>Live GPS / Simulated Walk</strong> — Track real coordinates or demo per-monument geofences (Khufu 150m, Khafre 135m, Menkaure 90m, Sphinx 80m).</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
