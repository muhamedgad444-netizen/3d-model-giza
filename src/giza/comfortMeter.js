import {
  ORIGIN_GPS,
  computeComfortScore,
  getZoneHeatProfile,
} from '../utils/gizaLogic';

// Deterministic Giza Plateau seasonal fallback when Open-Meteo is offline or blocked
const FALLBACK_WEATHER = {
  temp: 28.5,
  uv: 7.4,
  wind: 13.5,
  radiation: 640,
};

const ZONE_LABELS = {
  sphinx_trench: { en: 'Sphinx Trench', ar: 'خندق أبو الهول' },
  limestone_plaza: { en: 'Limestone Plaza', ar: 'ساحة الحجر الجيري' },
  menkaure_ridge: { en: 'Menkaure Ridge', ar: 'مرتفع منكاورع' },
  plateau_general: { en: 'Open Plateau', ar: 'الهضبة المفتوحة' },
};

function getRecommendation(evalResult, solarHour, isAr) {
  if (evalResult.level === 'green') {
    if (solarHour < 8.0) {
      return isAr
        ? 'ظروف مثالية للزيارة المبكرة — حرارة منخفضة وإقبال خفيف قبل حافلات السياحة.'
        : 'Ideal early window — cool desert air and light crowds before tour buses arrive.';
    }
    if (solarHour >= 16.0) {
      return isAr
        ? 'توقيت مريح في أواخر الظهيرة — شمس ذهبية مائلة وتراجع ملحوظ في الزحام.'
        : 'Comfortable late-afternoon window — softer angled sun and easing crowd flow.';
    }
    return isAr
      ? 'ظروف مريحة حالياً — مناسب للمشي بين المعالم مع الحفاظ على شرب الماء.'
      : 'Comfortable conditions — great for walking between monuments with normal hydration.';
  }
  if (evalResult.level === 'yellow') {
    if (evalResult.crowdLoad >= evalResult.heatStress) {
      return isAr
        ? 'زحام متوسط إلى مرتفع — يُنصح بالتوجه نحو مرتفع منكاورع (1.0×) لتجنب التكدس.'
        : 'Moderate-to-high crowd wave — consider Menkaure Ridge (1.0×) for quieter paths.';
    }
    return isAr
      ? 'إجهاد حراري متوسط — استخدم قبعة وواقي شمس وتجنب التوقف الطويل في خندق أبو الهول.'
      : 'Moderate heat stress — wear sun protection and limit prolonged stops in the Sphinx Trench.';
  }
  return isAr
    ? 'ذروة الإجهاد الحراري والزحام — يُفضل الزيارة قبل 8:00 ص أو بعد 4:00 م مع الإكثار من الماء.'
    : 'Peak heat and crowd stress — shift visit before 08:00 or after 16:00 and hydrate frequently.';
}

export function createComfortMeterController({ getLang, getSolarHour }) {
  let weather = { ...FALLBACK_WEATHER };
  let weatherSource = 'fallback'; // 'live' | 'fallback'
  let activeMonumentId = 'khufu';
  let collapsed = false;
  let aborted = false;
  const abortController = new AbortController();

  function render() {
    const isAr = getLang() === 'ar';
    const solarHour = getSolarHour();
    const res = computeComfortScore(weather, solarHour, activeMonumentId);
    const zoneName = ZONE_LABELS[res.zone.key]?.[isAr ? 'ar' : 'en'] || res.zone.key;

    const scoreBadge = document.getElementById('comfortScoreBadge');
    const gaugeFill = document.getElementById('comfortGaugeFill');
    const statusText = document.getElementById('comfortStatusText');
    const zoneTag = document.getElementById('comfortZoneTag');
    const wxTemp = document.getElementById('wxTemp');
    const wxUv = document.getElementById('wxUv');
    const wxWind = document.getElementById('wxWind');
    const wxRad = document.getElementById('wxRad');
    const factorsEl = document.getElementById('comfortFactors');
    const sourceEl = document.getElementById('comfortSourceTag');
    const recEl = document.getElementById('comfortRec');

    const levelColor =
      res.level === 'green' ? '#34d399' : res.level === 'yellow' ? '#fbbf24' : '#f87171';
    const levelClass = `comfort-level-${res.level}`;
    const levelLabel =
      res.level === 'green'
        ? isAr
          ? 'مريح'
          : 'Comfortable'
        : res.level === 'yellow'
          ? isAr
            ? 'متوسط الحذر'
            : 'Moderate Caution'
          : isAr
            ? 'إجهاد مرتفع'
            : 'High Stress';

    if (scoreBadge) {
      scoreBadge.textContent = `${res.score} / 100`;
      scoreBadge.className = levelClass;
    }
    if (gaugeFill) {
      gaugeFill.style.width = `${res.score}%`;
      gaugeFill.style.backgroundColor = levelColor;
    }
    if (statusText) {
      statusText.textContent = levelLabel;
      statusText.className = levelClass;
    }
    if (zoneTag) {
      zoneTag.textContent = `${zoneName} (${res.zone.multiplier.toFixed(2)}×)`;
    }
    if (wxTemp) wxTemp.textContent = `${weather.temp.toFixed(1)}°C`;
    if (wxUv) wxUv.textContent = weather.uv.toFixed(1);
    if (wxWind) wxWind.textContent = `${Math.round(weather.wind)} km/h`;
    if (wxRad) wxRad.textContent = `${Math.round(weather.radiation)} W/m²`;
    if (factorsEl) {
      factorsEl.textContent = isAr
        ? `الزحام: ${res.crowdLoad}% · الحرارة: ${res.heatStress}%`
        : `Crowd: ${res.crowdLoad}% · Heat: ${res.heatStress}%`;
    }
    if (sourceEl) {
      sourceEl.textContent =
        weatherSource === 'live'
          ? isAr
            ? 'Open-Meteo مباشر'
            : 'Open-Meteo Live'
          : isAr
            ? 'نموذج موسمي'
            : 'Giza Seasonal Model';
    }
    if (recEl) {
      recEl.textContent = getRecommendation(res, solarHour, isAr);
    }
  }

  function setZoneFromMonument(monumentId) {
    const nextId = monumentId || 'plateau';
    if (nextId === activeMonumentId) return;
    activeMonumentId = nextId;
    render();
  }

  function toggleCollapsed() {
    collapsed = !collapsed;
    const sec = document.getElementById('comfortSection');
    const btn = document.getElementById('comfortToggleBtn');
    const chev = document.getElementById('comfortChevron');
    if (sec) sec.classList.toggle('comfort-collapsed', collapsed);
    if (btn) btn.setAttribute('aria-expanded', String(!collapsed));
    if (chev) chev.textContent = collapsed ? '▸' : '▾';
  }

  async function fetchLiveWeather() {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${ORIGIN_GPS.lat}&longitude=${ORIGIN_GPS.lon}` +
      `&current=temperature_2m,wind_speed_10m,uv_index,shortwave_radiation&timezone=Africa%2FCairo`;
    const timer = window.setTimeout(() => abortController.abort(), 5000);
    try {
      const resp = await fetch(url, { signal: abortController.signal });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      const cur = data && data.current;
      if (!aborted && cur && Number.isFinite(cur.temperature_2m)) {
        weather = {
          temp: Number(cur.temperature_2m),
          uv: Number.isFinite(cur.uv_index) ? Number(cur.uv_index) : FALLBACK_WEATHER.uv,
          wind: Number.isFinite(cur.wind_speed_10m)
            ? Number(cur.wind_speed_10m)
            : FALLBACK_WEATHER.wind,
          radiation: Number.isFinite(cur.shortwave_radiation)
            ? Number(cur.shortwave_radiation)
            : FALLBACK_WEATHER.radiation,
        };
        weatherSource = 'live';
        render();
      }
    } catch {
      // Keep deterministic seasonal model silently when offline or restricted
      if (!aborted) {
        weatherSource = 'fallback';
        render();
      }
    } finally {
      window.clearTimeout(timer);
    }
  }

  function dispose() {
    aborted = true;
    abortController.abort();
  }

  render();
  fetchLiveWeather();

  return {
    render,
    setZoneFromMonument,
    toggleCollapsed,
    getActiveZone: () => getZoneHeatProfile(activeMonumentId),
    dispose,
  };
}
