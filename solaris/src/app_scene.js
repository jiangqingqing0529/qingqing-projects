/* =========================================================================
   SOLARIS · 3D Solar System — scene, camera choreography & interactions
   ========================================================================= */

let scene = null, camera = null, renderer = null;
let canvas = null, labelsRoot = null, navEl = null, overviewBtn = null, cardEl = null;
let hintEl = null, timeDock = null, playBtn = null, speedSlider = null, speedReadout = null, ticksEl = null;
let loaderEl = null, fatalEl = null;
let sunRoot = null, sunMesh = null, sunMaterial = null, sunCorona = null, sunHalo = null;
let pointLight = null, ambientLight = null, skySphere = null, starPoints = null, starMaterial = null;
let asteroidMesh = null, asteroidDummy = null, asteroids = [];
let asteroidScaleK = 1;
let earthRT = null, moonPivot = null, moonRT = null;
let ORIGIN = null, Y_AXIS = null, X_AXIS = null;
let MAX_ANISO_SET = false;
const runtime = {};
const runtimeList = [];
const planetRuntime = [];
const pickables = [];
const labelRuntime = [];
const tmpV1 = { v: null };
let tmpVec1 = null, tmpVec2 = null, tmpVec3 = null, tmpVec4 = null, tmpColor = null;

const SPEED_STEPS_UI = [0, 1, 10, 50];
const SPEED_LABELS_UI = ['暂停', '1×', '10×', '50×'];
const ORBIT_SCALE = 0.82;
const INITIAL_THETA = 0.68;
const OVERVIEW_PHI = 0.95;
const MIN_SUN_CAM_DIST = 11.0;

const state = {
  mode: 'overview',
  speedIndex: 1,
  lastRunningIndex: 1,
  animTime: 0,
  realTime: 0,
  hoverKey: null,
  ready: false,
  reducedMotion: false,
  overviewBase: 0,
  timings: null
};

const view = {
  focus: null,
  radius: 0,
  theta: 0.68,
  phi: 1.03,
  goal: { radius: 0, theta: 0.68, phi: 1.03 },
  flight: null,
  shift: 0,
  shiftGoal: 0,
  lastInteract: 0,
  dragging: false
};

const pointers = new Map();
let dragState = null;
let pinchState = null;
let lastFrame = 0;

/* -------------------------------------------------------------------------
   DOM helpers + UI construction
   ------------------------------------------------------------------------- */
function initDomRefs() {
  canvas = document.getElementById('scene');
  labelsRoot = document.getElementById('labels');
  navEl = document.getElementById('body-nav');
  overviewBtn = document.getElementById('overview-btn');
  cardEl = document.getElementById('info-card');
  hintEl = document.getElementById('hints');
  timeDock = document.getElementById('time-dock');
  playBtn = document.getElementById('play-btn');
  speedSlider = document.getElementById('speed-slider');
  speedReadout = document.getElementById('speed-readout');
  ticksEl = document.getElementById('ticks');
  loaderEl = document.getElementById('loader');
  fatalEl = document.getElementById('fatal');
}

function setLoaderText(text) {
  const el = document.getElementById('loader-text');
  if (el) el.textContent = text;
}

function nextFrame() {
  return new Promise(function (resolve) {
    requestAnimationFrame(function () { resolve(); });
  });
}
function nextPaint() {
  return new Promise(function (resolve) {
    requestAnimationFrame(function () { requestAnimationFrame(function () { resolve(); }); });
  });
}

function buildNav() {
  const parts = [];
  for (let i = 0; i < BODY_DEFS.length; i++) {
    const def = BODY_DEFS[i];
    if (!def.nav) continue;
    const orbClass = 'orb' + (def.key === 'sun' ? ' orb-sun' : '') + (def.key === 'saturn' ? ' orb-saturn' : '');
    parts.push(
      '<button class="nav-btn" type="button" data-key="' + def.key + '" style="--accent:' + def.accent + ';--orb:' + def.orb + ';" aria-label="飞往' + def.name + '并查看百科" title="' + def.name + ' · ' + def.en + '">' +
      '<span class="' + orbClass + '" aria-hidden="true"></span>' +
      '<span class="nav-name">' + def.name + '</span>' +
      '</button>'
    );
  }
  navEl.innerHTML = parts.join('');
  const btns = navEl.querySelectorAll('.nav-btn');
  for (let i = 0; i < btns.length; i++) {
    btns[i].addEventListener('click', function () {
      selectBody(this.getAttribute('data-key'));
    });
  }
}

function buildLabelElements() {
  labelsRoot.innerHTML = '';
  labelRuntime.length = 0;
  for (let i = 0; i < BODY_DEFS.length; i++) {
    const def = BODY_DEFS[i];
    if (!def.interactive) continue;
    const el = document.createElement('div');
    el.className = 'body-label';
    el.setAttribute('data-key', def.key);
    el.style.setProperty('--dot', def.accent);
    el.innerHTML = '<span class="label-chip"><i class="label-dot"></i><span>' + def.name + '</span></span>';
    labelsRoot.appendChild(el);
    labelRuntime.push({ def: def, el: el });
  }
}

function buildCardHTML(def) {
  const stats = [];
  for (let i = 0; i < def.stats.length; i++) {
    const s = def.stats[i];
    stats.push(
      '<div class="stat' + (s.highlight ? ' highlight' : '') + '">' +
      '<span class="stat-label">' + s.label + '</span>' +
      '<span class="stat-value">' + s.value + (s.unit ? '<span class="stat-unit">' + s.unit + '</span>' : '') + '</span>' +
      '</div>'
    );
  }
  const orbCls = 'orb orb-lg' + (def.key === 'sun' ? ' orb-sun' : '') + (def.key === 'saturn' ? ' orb-saturn' : '');
  return [
    '<div class="card-top">',
      '<div class="card-orb-wrap" aria-hidden="true"><span class="' + orbCls + '" style="--orb:' + def.orb + ';--accent:' + def.accent + ';"></span></div>',
      '<div class="card-heading">',
        '<div class="card-kicker">' + def.type + ' · ' + def.place + '</div>',
        '<div class="card-name-row"><h2 class="card-name">' + def.name + '</h2><span class="card-en">' + def.en + '</span></div>',
      '</div>',
      '<button class="card-close" id="card-close" type="button" aria-label="关闭百科并返回全景">',
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
      '</button>',
    '</div>',
    '<p class="card-desc">' + def.desc + '</p>',
    '<div class="stats-grid">' + stats.join('') + '</div>',
    '<div class="fact"><span class="fact-label">OBSERVATION · 观测笔记</span><p>' + def.fact + '</p></div>',
    '<div class="card-footer">',
      '<div class="follow-state"><span class="pulse-dot"></span><span>' + def.followText + '</span></div>',
      '<button class="card-home" id="card-home" type="button" aria-label="返回太阳系全景"><span>返回全景</span>',
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
      '</button>',
    '</div>'
  ].join('');
}

function showCard(def) {
  cardEl.style.setProperty('--accent', def.accent);
  cardEl.innerHTML = buildCardHTML(def);
  cardEl.scrollTop = 0;
  cardEl.classList.add('show');
  cardEl.setAttribute('aria-hidden', 'false');
  const closeBtn = document.getElementById('card-close');
  const homeBtn = document.getElementById('card-home');
  if (closeBtn) closeBtn.addEventListener('click', goOverview);
  if (homeBtn) homeBtn.addEventListener('click', goOverview);
}

function hideCard() {
  cardEl.classList.remove('show');
  cardEl.setAttribute('aria-hidden', 'true');
}

function updateNavActive() {
  const btns = navEl.querySelectorAll('.nav-btn');
  for (let i = 0; i < btns.length; i++) {
    const on = btns[i].getAttribute('data-key') === state.mode;
    btns[i].classList.toggle('active', on);
    btns[i].setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  overviewBtn.classList.toggle('active', state.mode === 'overview');
}

function syncSpeedUI() {
  const idx = state.speedIndex;
  const paused = idx === 0;
  speedSlider.value = String(idx);
  speedSlider.style.setProperty('--fill', ((idx / 3) * 100).toFixed(3) + '%');
  speedReadout.textContent = SPEED_LABELS_UI[idx];
  playBtn.classList.toggle('paused', paused);
  playBtn.setAttribute('aria-label', paused ? '继续时间流动' : '暂停时间');
  timeDock.classList.toggle('is-paused', paused);
  const tickEls = ticksEl.querySelectorAll('.tick');
  for (let i = 0; i < tickEls.length; i++) {
    const step = parseInt(tickEls[i].getAttribute('data-step'), 10);
    const on = step === idx;
    tickEls[i].classList.toggle('active', on);
    tickEls[i].setAttribute('aria-pressed', on ? 'true' : 'false');
  }
}

function setSpeedIndex(index) {
  index = clamp(Math.round(index), 0, 3);
  state.speedIndex = index;
  if (index > 0) state.lastRunningIndex = index;
  syncSpeedUI();
}

function togglePause() {
  if (state.speedIndex === 0) setSpeedIndex(state.lastRunningIndex || 1);
  else setSpeedIndex(0);
}

function initUI() {
  buildNav();
  buildLabelElements();
  syncSpeedUI();
  updateNavActive();
  for (let i = 0; i < BODY_DEFS.length; i++) {
    if (!BODY_DEFS[i].nav) continue;
  }
}

/* -------------------------------------------------------------------------
   Camera helpers / transitions
   ------------------------------------------------------------------------- */
function tanHalfFov() {
  return Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
}

function computeOverviewRadius() {
  const w = Math.max(1, window.innerWidth);
  const h = Math.max(1, window.innerHeight);
  const aspect = Math.max(0.36, w / h);
  const r = (138 / (tanHalfFov() * aspect)) * 1.05;
  return clamp(r, 158, 700);
}

function overviewPhi() {
  const aspect = window.innerWidth / Math.max(1, window.innerHeight);
  if (aspect >= 0.9) return OVERVIEW_PHI;
  return clamp(OVERVIEW_PHI - (0.9 - aspect) * 0.72, 0.52, OVERVIEW_PHI);
}

function framingDistance(def) {
  const aspect = camera && camera.aspect ? camera.aspect : (window.innerWidth / Math.max(1, window.innerHeight));
  const fit = (window.innerWidth <= 840 && aspect < 1) ? 1 + (1 - aspect) * 0.235 : 1;
  return (def.radius / (def.viewFrac * tanHalfFov())) * fit;
}

function phiBounds() {
  if (state.mode === 'overview') return [0.3, 1.36];
  return [0.16, Math.PI - 0.16];
}

function radiusBounds() {
  if (state.mode === 'overview') {
    const base = state.overviewBase || computeOverviewRadius();
    return [base * 0.32, base * 1.65];
  }
  const def = BODY_MAP[state.mode];
  const framing = framingDistance(def);
  return [def.radius * (def.minFactor || 2.4), framing * 2.9];
}

function startFlight(goalPos, endRadius, endTheta, endPhi) {
  const startFocus = view.focus.clone();
  const startTheta = view.theta;
  let delta = endTheta - startTheta;
  delta = ((delta + Math.PI) % TAU + TAU) % TAU - Math.PI;
  const endThetaResolved = startTheta + delta;
  const sinP = Math.sin(endPhi), cosP = Math.cos(endPhi);
  const estX = goalPos.x + endRadius * sinP * Math.sin(endThetaResolved);
  const estY = goalPos.y + endRadius * cosP;
  const estZ = goalPos.z + endRadius * sinP * Math.cos(endThetaResolved);
  const dx = estX - camera.position.x, dy = estY - camera.position.y, dz = estZ - camera.position.z;
  const travel = Math.sqrt(dx * dx + dy * dy + dz * dz);
  const duration = clamp(1.12 + travel * 0.0047, 1.28, 2.25);
  view.flight = {
    key: state.mode,
    elapsed: 0,
    duration: duration,
    startFocus: startFocus,
    startRadius: view.radius,
    endRadius: endRadius,
    startTheta: startTheta,
    endTheta: endThetaResolved,
    startPhi: view.phi,
    endPhi: endPhi
  };
  view.goal.radius = endRadius;
  view.goal.theta = endThetaResolved;
  view.goal.phi = endPhi;
}

function moonViewTheta(moonPos, earthPos) {
  const mx = moonPos.x - earthPos.x, mz = moonPos.z - earthPos.z;
  const ml = Math.hypot(mx, mz);
  if (ml < 0.001) return Math.atan2(earthPos.x, earthPos.z) + Math.PI + 0.6;
  let px = -mz / ml, pz = mx / ml;
  if (px * (-earthPos.x) + pz * (-earthPos.z) < 0) { px = -px; pz = -pz; }
  return Math.atan2(px, pz);
}

function selectBody(key) {
  if (!state.ready) return;
  const def = BODY_MAP[key];
  const rt = runtime[key];
  if (!def || !rt) return;
  state.mode = key;
  state.hoverKey = null;
  hideHoverState();
  updateNavActive();
  showCard(def);
  hintEl.classList.add('hidden');
  view.shiftGoal = 1;
  const pos = rt.worldPos;
  let endTheta;
  if (key === 'sun') {
    endTheta = view.theta + 0.4;
  } else if (key === 'moon' && earthRT) {
    endTheta = moonViewTheta(pos, earthRT.worldPos);
  } else {
    endTheta = Math.atan2(pos.x, pos.z) + Math.PI + (def.viewAzimuth || 0.5);
  }
  const endPhi = def.viewPhi;
  const endRadius = framingDistance(def);
  startFlight(pos, endRadius, endTheta, endPhi);
  view.lastInteract = performance.now();
}

function goOverview() {
  if (!state.ready) return;
  state.mode = 'overview';
  state.hoverKey = null;
  hideHoverState();
  updateNavActive();
  hideCard();
  hintEl.classList.remove('hidden');
  view.shiftGoal = 0;
  const base = computeOverviewRadius();
  state.overviewBase = base;
  startFlight(ORIGIN, base, view.theta, overviewPhi());
  view.lastInteract = performance.now();
}

function updateView(dt, now) {
  const rt = state.mode !== 'overview' ? runtime[state.mode] : null;
  const goalFocus = rt ? rt.worldPos : ORIGIN;

  if (state.mode === 'overview' && !view.flight && !view.dragging && !state.reducedMotion && (now - view.lastInteract > 3500)) {
    view.goal.theta += dt * 0.016;
  }

  if (view.flight) {
    const f = view.flight;
    f.elapsed += dt;
    const t = clamp(f.elapsed / f.duration, 0, 1);
    const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    view.focus.lerpVectors(f.startFocus, goalFocus, e);
    view.radius = Math.exp(lerp(Math.log(f.startRadius), Math.log(f.endRadius), e));
    view.theta = f.startTheta + (f.endTheta - f.startTheta) * e;
    view.phi = f.startPhi + (f.endPhi - f.startPhi) * e;
    if (t >= 1) {
      view.flight = null;
      view.focus.copy(goalFocus);
      view.radius = f.endRadius;
      view.theta = f.endTheta;
      view.phi = f.endPhi;
      view.goal.radius = f.endRadius;
      view.goal.theta = f.endTheta;
      view.goal.phi = f.endPhi;
      view.lastInteract = now;
    }
  } else {
    view.focus.copy(goalFocus);
    const k = 1 - Math.exp(-dt * 8.5);
    view.radius += (view.goal.radius - view.radius) * k;
    view.theta += (view.goal.theta - view.theta) * k;
    view.phi += (view.goal.phi - view.phi) * k;
  }

  view.shift += (view.shiftGoal - view.shift) * (1 - Math.exp(-dt * 5.0));

  const sinPhi = Math.sin(view.phi), cosPhi = Math.cos(view.phi);
  camera.position.set(
    view.focus.x + view.radius * sinPhi * Math.sin(view.theta),
    view.focus.y + view.radius * cosPhi,
    view.focus.z + view.radius * sinPhi * Math.cos(view.theta)
  );

  // Never let the camera slip inside the Sun or (while chasing the Moon) inside Earth
  const sunD2 = camera.position.x * camera.position.x + camera.position.y * camera.position.y + camera.position.z * camera.position.z;
  if (sunD2 < MIN_SUN_CAM_DIST * MIN_SUN_CAM_DIST) {
    const sd = Math.sqrt(sunD2);
    if (sd > 0.0001) camera.position.multiplyScalar(MIN_SUN_CAM_DIST / sd);
    else camera.position.set(0, 5, MIN_SUN_CAM_DIST);
  }
  if (state.mode === 'moon' && earthRT) {
    const ex = camera.position.x - earthRT.worldPos.x;
    const ey = camera.position.y - earthRT.worldPos.y;
    const ez = camera.position.z - earthRT.worldPos.z;
    const ed = Math.sqrt(ex * ex + ey * ey + ez * ez);
    const minEarthDist = 3.6;
    if (ed < minEarthDist) {
      const k = minEarthDist / Math.max(ed, 0.0001);
      camera.position.set(earthRT.worldPos.x + ex * k, earthRT.worldPos.y + ey * k, earthRT.worldPos.z + ez * k);
    }
  }

  camera.lookAt(view.focus);

  if (view.shift > 0.0006) {
    const frameH = 2 * view.radius * tanHalfFov();
    const frameW = frameH * camera.aspect;
    const right = tmpVec1.set(1, 0, 0).applyQuaternion(camera.quaternion);
    const up = tmpVec2.set(0, 1, 0).applyQuaternion(camera.quaternion);
    tmpVec3.copy(view.focus);
    if (window.innerWidth > 840) tmpVec3.addScaledVector(right, frameW * 0.108 * view.shift);
    else tmpVec3.addScaledVector(up, -frameH * 0.196 * view.shift);
    camera.lookAt(tmpVec3);
  }
  camera.updateMatrixWorld();
  if (skySphere) skySphere.position.copy(camera.position);
  if (starPoints) starPoints.position.copy(camera.position);
}

/* -------------------------------------------------------------------------
   Three.js scene base
   ------------------------------------------------------------------------- */
function initThreeBase() {
  renderer = new THREE.WebGLRenderer({
    canvas: document.getElementById('scene'),
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance'
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.14;
  renderer.setClearColor(0x02030a, 1);
  MAX_ANISO = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  MAX_ANISO_SET = true;

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(48, window.innerWidth / Math.max(1, window.innerHeight), 0.08, 5000);
  ORIGIN = new THREE.Vector3(0, 0, 0);
  Y_AXIS = new THREE.Vector3(0, 1, 0);
  X_AXIS = new THREE.Vector3(1, 0, 0);
  tmpVec1 = new THREE.Vector3();
  tmpVec2 = new THREE.Vector3();
  tmpVec3 = new THREE.Vector3();
  tmpVec4 = new THREE.Vector3();
  tmpColor = new THREE.Color();

  ambientLight = new THREE.AmbientLight(0x637dbb, 0.58);
  scene.add(ambientLight);
  pointLight = new THREE.PointLight(0xfff0db, 3.55, 0, 0);
  pointLight.position.set(0, 0, 0);
  scene.add(pointLight);
}

/* -------------------------------------------------------------------------
   Sky: procedural Milky Way + twinkling shader star layer
   ------------------------------------------------------------------------- */
function equirectDir(u, v) {
  const lon = u * TAU, lat = (0.5 - v) * Math.PI;
  const cl = Math.cos(lat);
  return new THREE.Vector3(-Math.cos(lon) * cl, Math.sin(lat), Math.sin(lon) * cl);
}

function computeSkyQuaternion() {
  const worldBack = new THREE.Vector3(
    -Math.sin(OVERVIEW_PHI) * Math.sin(INITIAL_THETA),
    -Math.cos(OVERVIEW_PHI),
    -Math.sin(OVERVIEW_PHI) * Math.cos(INITIAL_THETA)
  ).normalize();
  const localDir = equirectDir(GALAXY_CORE_U, 0.5);
  const align = new THREE.Quaternion().setFromUnitVectors(localDir, worldBack);
  const roll = new THREE.Quaternion().setFromAxisAngle(worldBack, -0.55);
  return roll.multiply(align);
}

function buildStarField(skyQuat) {
  const R = 780;
  const pos = [], sizes = [], phases = [], colors = [], flares = [];
  const rng = createRNG(9091);
  const fieldPalette = [[1, 1, 1], [0.76, 0.86, 1], [1, 0.92, 0.8], [0.68, 0.86, 1], [1, 0.8, 0.65], [0.82, 0.92, 1]];
  const warmPalette = [[1, 0.95, 0.84], [1, 0.86, 0.68], [1, 0.78, 0.58], [1, 0.98, 0.92], [1, 0.82, 0.72]];
  const coolPalette = [[0.72, 0.84, 1], [0.58, 0.74, 1], [0.82, 0.8, 1], [0.62, 0.9, 0.96], [0.9, 0.94, 1], [0.86, 0.78, 1]];

  function addStar(dir, size, col, bright, flare) {
    const len = Math.sqrt(dir.x * dir.x + dir.y * dir.y + dir.z * dir.z) || 1;
    const k = R / len;
    pos.push(dir.x * k, dir.y * k, dir.z * k);
    sizes.push(size);
    phases.push(rng() * TAU);
    colors.push(col[0] * bright, col[1] * bright, col[2] * bright);
    flares.push(flare ? 1 : 0);
  }

  // Uniform field stars
  for (let i = 0; i < 2600; i++) {
    const z = rng() * 2 - 1;
    const az = rng() * TAU;
    const s = Math.sqrt(Math.max(0, 1 - z * z));
    const dir = new THREE.Vector3(s * Math.cos(az), z, s * Math.sin(az));
    const size = 1.08 + Math.pow(rng(), 2.9) * 2.2;
    const col = fieldPalette[(rng() * fieldPalette.length) | 0];
    addStar(dir, size, col, 0.55 + rng() * 0.45, 0);
  }

  // Dense stars along the Milky Way band (baked with the same orientation as the sky glow)
  let bandAdded = 0, guard = 0;
  while (bandAdded < 7200 && guard < 12000) {
    guard++;
    let u;
    if (rng() < 0.56) {
      u = GALAXY_CORE_U + gaussian(rng) * 0.085;
      u = ((u % 1) + 1) % 1;
    } else {
      u = rng();
    }
    const width = galaxyBandWidth(u);
    const boost = galaxyCoreBoost(u);
    const bc = galaxyBandCenter(u);
    const v = bc + gaussian(rng) * width * 0.46;
    if (v < 0.015 || v > 0.985) continue;
    const dir = equirectDir(u, v).applyQuaternion(skyQuat);
    const off = Math.abs(v - bc) / width;
    let col, bright;
    if (boost > 0.3 && off < 0.52 && rng() < 0.62) {
      col = warmPalette[(rng() * warmPalette.length) | 0];
      bright = 0.72 + rng() * 0.28;
    } else {
      col = coolPalette[(rng() * coolPalette.length) | 0];
      bright = 0.5 + rng() * 0.45;
    }
    const size = (1.05 + Math.pow(rng(), 2.5) * 1.9) * (0.85 + boost * 0.45);
    addStar(dir, size, col, bright, 0);
    bandAdded++;
  }

  // Bright flare stars inside the galaxy band
  for (let i = 0; i < 78; i++) {
    let u = i < 54 ? GALAXY_CORE_U + gaussian(rng) * 0.1 : rng();
    u = ((u % 1) + 1) % 1;
    const width = galaxyBandWidth(u);
    const boost = galaxyCoreBoost(u);
    const v = clamp(galaxyBandCenter(u) + gaussian(rng) * width * 0.42, 0.03, 0.97);
    const dir = equirectDir(u, v).applyQuaternion(skyQuat);
    const col = (boost > 0.3 && rng() < 0.6) ? warmPalette[(rng() * warmPalette.length) | 0] : coolPalette[(rng() * coolPalette.length) | 0];
    const size = 8.5 + Math.pow(rng(), 1.6) * 9.5;
    addStar(dir, size, col, 0.9 + rng() * 0.1, 1);
  }

  // Bright flare stars scattered across the whole sky
  for (let i = 0; i < 58; i++) {
    const z = rng() * 2 - 1;
    const az = rng() * TAU;
    const s = Math.sqrt(Math.max(0, 1 - z * z));
    const dir = new THREE.Vector3(s * Math.cos(az), z, s * Math.sin(az));
    const col = fieldPalette[(rng() * fieldPalette.length) | 0];
    const size = 7.5 + Math.pow(rng(), 1.6) * 8.0;
    addStar(dir, size, col, 0.85 + rng() * 0.15, 1);
  }

  const count = sizes.length;
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geom.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(sizes), 1));
  geom.setAttribute('aPhase', new THREE.BufferAttribute(new Float32Array(phases), 1));
  geom.setAttribute('aColor', new THREE.BufferAttribute(new Float32Array(colors), 3));
  geom.setAttribute('aFlare', new THREE.BufferAttribute(new Float32Array(flares), 1));
  starMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: renderer.getPixelRatio() }
    },
    vertexShader: 'attribute float aSize; attribute float aPhase; attribute float aFlare; attribute vec3 aColor; uniform float uTime; uniform float uPixelRatio; varying vec3 vColor; varying float vTw; varying float vFlare; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; float speed = 1.1 + fract(aPhase * 0.37) * 1.3; float tw = 0.72 + 0.28 * sin(uTime * speed + aPhase); vColor = aColor; vTw = tw; vFlare = aFlare; gl_PointSize = aSize * uPixelRatio * mix(1.0, 0.94 + 0.06 * tw, aFlare); }',
    fragmentShader: 'varying vec3 vColor; varying float vTw; varying float vFlare; void main(){ vec2 p = gl_PointCoord - 0.5; float d = length(p); float a; if (vFlare > 0.5) { float core = exp(-d * d * 150.0); float halo = exp(-d * d * 20.0) * 0.32; float hx = max(0.0, 1.0 - abs(p.y) * 36.0) * pow(max(0.0, 1.0 - abs(p.x) * 2.0), 2.3); float hy = max(0.0, 1.0 - abs(p.x) * 36.0) * pow(max(0.0, 1.0 - abs(p.y) * 2.0), 2.3); a = core + halo + (hx + hy) * 0.52; } else { float core = exp(-d * d * 46.0); float halo = smoothstep(0.5, 0.0, d) * 0.2; a = core + halo; } a *= vTw; if (a < 0.012) discard; gl_FragColor = vec4(vColor * (0.86 + 0.34 * vFlare + 0.18 * max(0.0, 1.0 - d * 2.0)), a); }',
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: true
  });
  starPoints = new THREE.Points(geom, starMaterial);
  starPoints.frustumCulled = false;
  starPoints.renderOrder = -4;
  scene.add(starPoints);
}

function buildSky() {
  const galaxyTex = createGalaxyTexture();
  const skyGeo = new THREE.SphereGeometry(1600, 64, 40);
  const skyMat = new THREE.MeshBasicMaterial({
    map: galaxyTex,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    toneMapped: false,
    fog: false
  });
  skySphere = new THREE.Mesh(skyGeo, skyMat);
  const skyQuat = computeSkyQuaternion();
  skySphere.quaternion.copy(skyQuat);
  skySphere.renderOrder = -10;
  skySphere.frustumCulled = false;
  scene.add(skySphere);
  buildStarField(skyQuat);
}

/* -------------------------------------------------------------------------
   Sun
   ------------------------------------------------------------------------- */
function buildSun() {
  const def = BODY_MAP.sun;
  const tex = createSunTexture();
  sunMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: tex },
      uTime: { value: 0 }
    },
    vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform sampler2D uMap; uniform float uTime; varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ float t = uTime; vec2 uv = vUv; vec2 w1 = vec2(sin(uv.y * 28.0 + t * 0.85) * 0.006 + sin(uv.y * 11.0 - t * 0.5) * 0.012, cos(uv.x * 18.0 + t * 0.6) * 0.006); vec3 c1 = texture2D(uMap, uv + w1).rgb; vec3 c2 = texture2D(uMap, uv * vec2(1.03, 1.01) - w1 * 0.8 + vec2(t * 0.006, 0.0)).rgb; vec3 col = c1 * 0.62 + c2 * 0.56; float ndv = clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0); vec3 deep = col * vec3(1.0, 0.72, 0.5); col = mix(deep, col, smoothstep(0.0, 0.55, ndv)); float rim = pow(1.0 - ndv, 2.8); col += vec3(1.0, 0.5, 0.15) * rim * 1.1; col = clamp(col, 0.0, 1.0); gl_FragColor = vec4(pow(col, vec3(0.4545)), 1.0); }'
  });
  sunMesh = new THREE.Mesh(new THREE.SphereGeometry(def.radius, 72, 48), sunMaterial);
  sunRoot = new THREE.Group();
  sunRoot.add(sunMesh);
  scene.add(sunRoot);

  const haloMat = new THREE.SpriteMaterial({
    map: createHaloTexture(), color: 0xffffff, transparent: true,
    blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true,
    opacity: 0.6, toneMapped: false
  });
  sunHalo = new THREE.Sprite(haloMat);
  sunHalo.scale.setScalar(def.radius * 9.8);
  sunRoot.add(sunHalo);

  const coronaMat = new THREE.SpriteMaterial({
    map: createCoronaTexture(), color: 0xffffff, transparent: true,
    blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true,
    opacity: 0.94, toneMapped: false
  });
  sunCorona = new THREE.Sprite(coronaMat);
  sunCorona.scale.setScalar(def.radius * 6.6);
  sunRoot.add(sunCorona);

  runtime.sun = {
    def: def, anchor: sunRoot, mesh: sunMesh, worldPos: new THREE.Vector3(),
    orbitLine: null, orbitLineOpacity: 0, isSun: true
  };
  runtimeList.push(runtime.sun);
  pickables.push(runtime.sun);
}

/* -------------------------------------------------------------------------
   Orbit helpers + planet construction
   ------------------------------------------------------------------------- */
function orbitPosition(def, out) {
  const e = def.ecc;
  const M = def.phase;
  let E = M;
  for (let i = 0; i < 4; i++) {
    E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  }
  const x = def.orbitA * (Math.cos(E) - e);
  const z = def.orbitB * Math.sin(E);
  out.set(x, 0, z).applyAxisAngle(Y_AXIS, def.node).applyAxisAngle(X_AXIS, def.incl);
  return out;
}

function createOrbitLine(def) {
  const pts = [];
  const N = 300;
  const b = def.orbitB;
  for (let i = 0; i < N; i++) {
    const t = (i / N) * TAU;
    const x = def.orbitA * (Math.cos(t) - def.ecc);
    const z = b * Math.sin(t);
    const v = new THREE.Vector3(x, 0, z);
    v.applyAxisAngle(Y_AXIS, def.node).applyAxisAngle(X_AXIS, def.incl);
    pts.push(v);
  }
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineBasicMaterial({
    color: new THREE.Color(def.accent),
    transparent: true,
    opacity: 0.24,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false
  });
  const line = new THREE.LineLoop(geo, mat);
  line.renderOrder = 1;
  scene.add(line);
  return line;
}

function createAtmosphereMesh(radius, colorHex, strength, power) {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uStrength: { value: strength },
      uPower: { value: power }
    },
    vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform vec3 uColor; uniform float uStrength; uniform float uPower; varying vec3 vN; varying vec3 vV; void main(){ float rim = 1.0 - clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0); float a = pow(rim, uPower) * uStrength; gl_FragColor = vec4(uColor, a); }',
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.FrontSide,
    toneMapped: false
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 32), mat);
  mesh.renderOrder = 4;
  return mesh;
}

function buildPlanets() {
  const keys = ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'];
  const atmoColors = { venus: '#ffd58a', earth: '#5cb8ff', mars: '#ff9a74', jupiter: '#ffcf9e', saturn: '#ffe0a6', uranus: '#9feaf0', neptune: '#6d9bff' };
  const atmoCfg = {
    earth: [1.06, 3.0, 0.82], venus: [1.055, 2.6, 0.6], uranus: [1.05, 2.8, 0.42],
    neptune: [1.05, 2.8, 0.5], jupiter: [1.035, 3.0, 0.28], saturn: [1.035, 3.0, 0.26], mars: [1.045, 3.0, 0.24]
  };

  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    const def = BODY_MAP[key];
    def.orbitA = def.orbitA * ORBIT_SCALE;
    def.phase = def.phase0 || 0;
    def.angularSpeed = TAU / (EARTH_YEAR_SECONDS * Math.pow(def.periodYears, ORBIT_COMPRESSION));
    def.orbitB = def.orbitA * Math.sqrt(1 - def.ecc * def.ecc);

    const anchor = new THREE.Group();
    anchor.name = 'anchor-' + key;
    scene.add(anchor);

    const tiltGroup = new THREE.Group();
    tiltGroup.rotation.z = def.tilt || 0;
    anchor.add(tiltGroup);

    const texture = createPlanetTexture(key);
    const material = new THREE.MeshStandardMaterial({
      map: texture,
      roughness: key === 'earth' ? 0.58 : 0.92,
      metalness: 0.0
    });
    const heavy = (key === 'earth' || key === 'jupiter' || key === 'saturn');
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(def.radius, heavy ? 72 : 56, heavy ? 48 : 36), material);
    mesh.rotation.y = def.initialSpin || 0;
    tiltGroup.add(mesh);

    const rt = {
      def: def, anchor: anchor, tiltGroup: tiltGroup, mesh: mesh, texture: texture,
      worldPos: new THREE.Vector3(), orbitLine: null
    };

    if (key === 'earth') {
      const cloudTex = createEarthCloudsTexture();
      const cloudMat = new THREE.MeshStandardMaterial({
        map: cloudTex, transparent: true, opacity: 0.86, depthWrite: false,
        roughness: 1.0, metalness: 0.0
      });
      const clouds = new THREE.Mesh(new THREE.SphereGeometry(def.radius * 1.017, 64, 44), cloudMat);
      clouds.rotation.y = 0.3;
      clouds.renderOrder = 2;
      tiltGroup.add(clouds);
      rt.cloudMesh = clouds;
    }

    if (atmoColors[key]) {
      const cfg = atmoCfg[key];
      const atmo = createAtmosphereMesh(def.radius * cfg[0], atmoColors[key], cfg[2], cfg[1]);
      tiltGroup.add(atmo);
      rt.atmo = atmo;
    }

    if (key === 'saturn') {
      const layers = createSaturnRings();
      const ringGroup = new THREE.Group();
      for (let r = 0; r < layers.length; r++) {
        const ringMesh = new THREE.Mesh(layers[r].geometry, layers[r].material);
        ringMesh.scale.setScalar(def.radius);
        ringMesh.renderOrder = 3 + r;
        ringGroup.add(ringMesh);
      }
      tiltGroup.add(ringGroup);
      rt.rings = ringGroup;
    }

    rt.orbitLine = createOrbitLine(def);
    anchor.position.copy(orbitPosition(def, new THREE.Vector3()));

    runtime[key] = rt;
    runtimeList.push(rt);
    planetRuntime.push(rt);
    pickables.push(rt);
  }

  // Earth–Moon subsystem
  const earth = runtime.earth;
  const moonDef = BODY_MAP.moon;
  const moonPlane = new THREE.Group();
  moonPlane.rotation.x = 0.085;
  moonPlane.rotation.z = -0.06;
  earth.anchor.add(moonPlane);
  moonPivot = new THREE.Group();
  moonPlane.add(moonPivot);
  const moonAnchor = new THREE.Group();
  moonAnchor.position.set(moonDef.orbitRadius, 0, 0);
  moonPivot.add(moonAnchor);
  const moonTilt = new THREE.Group();
  moonTilt.rotation.z = moonDef.tilt;
  moonAnchor.add(moonTilt);
  const moonMesh = new THREE.Mesh(
    new THREE.SphereGeometry(moonDef.radius, 40, 28),
    new THREE.MeshStandardMaterial({ map: createPlanetTexture('moon'), roughness: 0.95, metalness: 0.0 })
  );
  moonTilt.add(moonMesh);
  moonPivot.rotation.y = 0.6;
  const moon = {
    def: moonDef, anchor: moonAnchor, mesh: moonMesh, worldPos: new THREE.Vector3(),
    orbitLine: null, isMoon: true
  };
  runtime.moon = moon;
  runtimeList.push(moon);
  pickables.push(moon);
  earthRT = earth;
  moonRT = moon;
}

/* -------------------------------------------------------------------------
   Asteroid belt (instanced meshes on individual Keplerian-ish orbits)
   ------------------------------------------------------------------------- */
function buildAsteroidBelt() {
  const COUNT = 1250;
  const geo = new THREE.IcosahedronGeometry(1, 0);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1.0, metalness: 0.02, flatShading: true, emissive: 0x3a3228, emissiveIntensity: 0.55 });
  asteroidMesh = new THREE.InstancedMesh(geo, mat, COUNT);
  asteroidMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  asteroidMesh.frustumCulled = false;
  asteroidDummy = new THREE.Object3D();
  const rng = createRNG(4242);
  const palette = [0xb3a896, 0x9f9484, 0xc0b3a0, 0x968b7c, 0xb7a792, 0xa39787];
  asteroids = [];
  for (let i = 0; i < COUNT; i++) {
    const a = (53.5 + Math.pow(rng(), 0.92) * 12.0) * ORBIT_SCALE;
    const ecc = rng() * 0.11;
    const yBase = (rng() - 0.5) * 2.2;
    const tilt = 0.4 + rng() * 1.4;
    const node = rng() * TAU;
    const periodYears = Math.pow(a / (35.5 * ORBIT_SCALE), 1.5);
    const angular = TAU / (EARTH_YEAR_SECONDS * Math.pow(periodYears, ORBIT_COMPRESSION));
    const sc = 0.08 + Math.pow(rng(), 2.4) * 0.42;
    const obj = {
      a: a, ecc: ecc, yBase: yBase, tilt: tilt, node: node,
      angle: rng() * TAU, angular: angular,
      sx: sc * (0.65 + rng() * 0.85), sy: sc * (0.55 + rng() * 0.7), sz: sc * (0.65 + rng() * 0.85),
      rx0: rng() * TAU, ry0: rng() * TAU, rz0: rng() * TAU,
      rxSpin: (rng() - 0.5) * 1.6, rySpin: (rng() - 0.5) * 1.6, rzSpin: (rng() - 0.5) * 1.6
    };
    asteroids.push(obj);
    tmpColor.setHex(palette[(rng() * palette.length) | 0]);
    asteroidMesh.setColorAt(i, tmpColor);
  }
  if (asteroidMesh.instanceColor) asteroidMesh.instanceColor.needsUpdate = true;
  scene.add(asteroidMesh);
  updateAsteroidBelt(0, true);
}

function updateAsteroidBelt(simDt, force) {
  if (!asteroidMesh) return;
  const dummy = asteroidDummy;
  for (let i = 0; i < asteroids.length; i++) {
    const o = asteroids[i];
    if (simDt !== 0) o.angle = (o.angle + o.angular * simDt) % TAU;
    const ang = o.angle;
    const r = o.a * (1 - o.ecc * Math.cos(ang + o.node * 0.35));
    dummy.position.set(
      Math.cos(ang) * r,
      o.yBase + Math.sin(ang + o.node) * o.tilt,
      Math.sin(ang) * r
    );
    dummy.rotation.set(
      o.rx0 + ang * o.rxSpin,
      o.ry0 + ang * o.rySpin,
      o.rz0 + ang * o.rzSpin
    );
    dummy.scale.set(o.sx * asteroidScaleK, o.sy * asteroidScaleK, o.sz * asteroidScaleK);
    dummy.updateMatrix();
    asteroidMesh.setMatrixAt(i, dummy.matrix);
  }
  asteroidMesh.instanceMatrix.needsUpdate = true;
}

/* -------------------------------------------------------------------------
   Simulation & per-frame updates
   ------------------------------------------------------------------------- */
function updateSimulation(dt) {
  const speed = SPEED_STEPS_UI[state.speedIndex];
  state.realTime += dt;
  const spinFactor = speed === 0 ? 0 : Math.sqrt(speed);
  state.animTime += dt * spinFactor;

  // Sun surface shader + corona breathing (ambient real-time; not frozen by pause)
  if (sunMaterial) sunMaterial.uniforms.uTime.value = state.realTime;
  if (sunMesh) sunMesh.rotation.y = state.realTime * 0.018;
  if (sunCorona) {
    const pulse = 1 + 0.032 * Math.sin(state.realTime * 1.35) + 0.014 * Math.sin(state.realTime * 2.7 + 1.0);
    sunCorona.scale.setScalar(BODY_MAP.sun.radius * 6.6 * pulse);
    sunCorona.material.rotation = state.realTime * 0.02;
    sunCorona.material.opacity = 0.88 + 0.07 * Math.sin(state.realTime * 1.9 + 0.4);
  }
  if (sunHalo) {
    sunHalo.scale.setScalar(BODY_MAP.sun.radius * 9.8 * (1 + 0.02 * Math.sin(state.realTime * 0.9 + 1.2)));
    sunHalo.material.opacity = 0.56 + 0.06 * Math.sin(state.realTime * 1.1);
  }

  // Planetary orbits
  if (speed > 0) {
    const dPhase = dt * speed;
    for (let i = 0; i < planetRuntime.length; i++) {
      const def = planetRuntime[i].def;
      def.phase = (def.phase + def.angularSpeed * dPhase) % TAU;
    }
  }
  const lineK = 1 - Math.exp(-dt * 7.0);
  for (let i = 0; i < planetRuntime.length; i++) {
    const rt = planetRuntime[i];
    const def = rt.def;
    orbitPosition(def, rt.anchor.position);
    rt.mesh.rotation.y = (def.initialSpin || 0) + state.animTime * (def.spinSpeed || 0);
    if (rt.cloudMesh) rt.cloudMesh.rotation.y = 0.3 + state.animTime * (def.spinSpeed || 0) * 1.14;
    let target = 0.23;
    if (state.mode === def.key) target = 0.86;
    else if (state.hoverKey === def.key) target = 0.44;
    const mat = rt.orbitLine.material;
    mat.opacity += (target - mat.opacity) * lineK;
  }

  // Moon orbit (tidally locked face)
  if (moonPivot) {
    moonPivot.rotation.y = 0.6 + state.animTime * BODY_MAP.moon.orbitalSpeed;
    moonRT.anchor.rotation.y = -moonPivot.rotation.y + 0.4;
  }

  // Asteroid belt (shrinks while chasing a planet so boulders never crowd close-ups)
  asteroidScaleK += ((state.mode === 'overview' ? 1 : 0.34) - asteroidScaleK) * (1 - Math.exp(-dt * 3.2));
  updateAsteroidBelt(speed > 0 ? dt * speed : 0, false);

  // Twinkling stars
  if (starMaterial) starMaterial.uniforms.uTime.value = state.realTime;
}

function updateWorldPositions() {
  for (let i = 0; i < runtimeList.length; i++) {
    runtimeList[i].anchor.getWorldPosition(runtimeList[i].worldPos);
  }
}

/* -------------------------------------------------------------------------
   2D projection, hovering, picking & labels
   ------------------------------------------------------------------------- */
function projectToScreen(world, W, H) {
  tmpVec4.copy(world).applyMatrix4(camera.matrixWorldInverse);
  if (tmpVec4.z > -0.08) return null;
  tmpVec3.copy(world).project(camera);
  return { x: (tmpVec3.x * 0.5 + 0.5) * W, y: (-tmpVec3.y * 0.5 + 0.5) * H, viewZ: tmpVec4.z };
}

function pickBodyAt(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const px = clientX - rect.left, py = clientY - rect.top;
  const W = rect.width, H = rect.height;
  const tanHalf = tanHalfFov();
  const earthScreen = earthRT ? projectToScreen(earthRT.worldPos, W, H) : null;
  let best = null, bestScore = Infinity;
  for (let i = 0; i < pickables.length; i++) {
    const rt = pickables[i];
    const scr = projectToScreen(rt.worldPos, W, H);
    if (!scr) continue;
    if (rt.def.key === 'moon' && earthScreen) {
      const sep = Math.hypot(scr.x - earthScreen.x, scr.y - earthScreen.y);
      if (sep < 14) continue;
    }
    const dist = Math.sqrt(tmpVec4.x * tmpVec4.x + tmpVec4.y * tmpVec4.y + tmpVec4.z * tmpVec4.z);
    const rAng = rt.def.pickRadius || rt.def.radius;
    const rPx = (rAng / (dist * tanHalf)) * (H * 0.5);
    const minPx = window.innerWidth < 700 ? 20 : 14;
    const hitR = Math.max(rPx * 1.06, minPx);
    const d = Math.hypot(scr.x - px, scr.y - py);
    if (d <= hitR) {
      const score = d / hitR;
      if (score < bestScore) { bestScore = score; best = rt; }
    }
  }
  return best;
}

function hideHoverState() {
  if (state.hoverKey !== null) {
    state.hoverKey = null;
    canvas.classList.remove('pointing');
    for (let i = 0; i < labelRuntime.length; i++) labelRuntime[i].el.classList.remove('hovered');
  }
}

function setHover(rt) {
  const key = rt ? rt.def.key : null;
  if (state.hoverKey === key) {
    canvas.classList.toggle('pointing', !!key && !view.dragging);
    return;
  }
  state.hoverKey = key;
  canvas.classList.toggle('pointing', !!key && !view.dragging);
  for (let i = 0; i < labelRuntime.length; i++) {
    labelRuntime[i].el.classList.toggle('hovered', labelRuntime[i].def.key === key);
  }
}

const LABEL_H = 26;
function labelChipWidth(name) { return 32 + name.length * 12; }

function updateLabels() {
  const W = window.innerWidth, H = window.innerHeight;
  const tanHalf = tanHalfFov();
  const earthScreen = earthRT ? projectToScreen(earthRT.worldPos, W, H) : null;

  for (let i = 0; i < labelRuntime.length; i++) {
    const lr = labelRuntime[i];
    lr._show = false;
    const key = lr.def.key;
    const rt = runtime[key];
    if (!rt) continue;
    let visible = state.mode !== key;
    let x = 0, y = 0, rPx = 0;
    if (visible) {
      tmpVec4.copy(rt.worldPos).applyMatrix4(camera.matrixWorldInverse);
      if (tmpVec4.z > -0.08) {
        visible = false;
      } else {
        const dist = Math.sqrt(tmpVec4.x * tmpVec4.x + tmpVec4.y * tmpVec4.y + tmpVec4.z * tmpVec4.z);
        tmpVec3.copy(rt.worldPos).project(camera);
        x = (tmpVec3.x * 0.5 + 0.5) * W;
        y = (-tmpVec3.y * 0.5 + 0.5) * H;
        if (x < -90 || x > W + 90 || y < -70 || y > H + 70) visible = false;
        rPx = (lr.def.radius / (dist * tanHalf)) * (H * 0.5);
      }
    }
    if (visible && key === 'moon' && earthScreen) {
      if (Math.hypot(x - earthScreen.x, y - earthScreen.y) < 34) visible = false;
    }
    if (visible) {
      lr._show = true;
      lr._x = x;
      lr._y = y;
      lr._off = clamp(rPx * 0.82 + 12, 12, 110);
      lr._w = labelChipWidth(lr.def.name);
      lr._pri = key === state.hoverKey ? 0 : (key === 'sun' ? 1 : (key === 'moon' ? 3 : 2));
    }
  }

  // Greedy overlap resolution: hovered body first, then Sun, planets, Moon last.
  const placed = [];
  const order = labelRuntime.slice().sort(function (a, b) {
    return (a._pri === undefined ? 9 : a._pri) - (b._pri === undefined ? 9 : b._pri);
  });
  for (let k = 0; k < order.length; k++) {
    const lr = order[k];
    if (!lr._show) continue;
    const hw = lr._w * 0.5 + 3;
    const l = lr._x - hw;
    const r = lr._x + hw;
    const b = lr._y - lr._off + 2;
    const t = b - LABEL_H;
    let hit = false;
    for (let p = 0; p < placed.length; p++) {
      const q = placed[p];
      if (l < q.r && r > q.l && t < q.b && b > q.t) { hit = true; break; }
    }
    if (hit) { lr._show = false; continue; }
    placed.push({ l: l, r: r, t: t, b: b });
  }

  for (let i = 0; i < labelRuntime.length; i++) {
    const lr = labelRuntime[i];
    if (lr._show) {
      lr.el.style.transform = 'translate3d(' + lr._x.toFixed(1) + 'px,' + lr._y.toFixed(1) + 'px,0)';
      lr.el.style.setProperty('--offset', lr._off.toFixed(1) + 'px');
      lr.el.classList.add('visible');
    } else {
      lr.el.classList.remove('visible');
    }
  }
}

/* -------------------------------------------------------------------------
   Pointer / wheel / touch / keyboard controls
   ------------------------------------------------------------------------- */
function handleCanvasClick(x, y) {
  const hit = pickBodyAt(x, y);
  if (hit) selectBody(hit.def.key);
}

function onPointerDown(e) {
  if (!state.ready) return;
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const now = performance.now();
  view.lastInteract = now;
  if (pointers.size === 1) {
    dragState = {
      id: e.pointerId, startX: e.clientX, startY: e.clientY,
      lastX: e.clientX, lastY: e.clientY, moved: false, downTime: now
    };
    pinchState = null;
    hideHoverState();
  } else if (pointers.size === 2) {
    if (dragState) dragState.moved = true;
    if (!view.flight) {
      const arr = Array.from(pointers.values());
      pinchState = {
        dist: Math.hypot(arr[0].x - arr[1].x, arr[0].y - arr[1].y),
        radius: view.goal.radius
      };
    }
    view.dragging = false;
    canvas.classList.remove('dragging');
  }
}

function onPointerMove(e) {
  if (!state.ready) return;
  const p = pointers.get(e.pointerId);
  if (!p) {
    if (!view.flight && !view.dragging) setHover(pickBodyAt(e.clientX, e.clientY));
    return;
  }
  p.x = e.clientX; p.y = e.clientY;

  if (pointers.size === 1 && dragState && dragState.id === e.pointerId) {
    const dx = e.clientX - dragState.lastX;
    const dy = e.clientY - dragState.lastY;
    dragState.lastX = e.clientX; dragState.lastY = e.clientY;
    const total = Math.hypot(e.clientX - dragState.startX, e.clientY - dragState.startY);
    if (total > 6) dragState.moved = true;
    if (dragState.moved && !view.flight) {
      if (!view.dragging) {
        view.dragging = true;
        canvas.classList.add('dragging');
        canvas.classList.remove('pointing');
      }
      const k = e.pointerType === 'touch' ? 1.12 : 1.0;
      view.goal.theta -= dx * 0.0048 * k;
      const pb = phiBounds();
      view.goal.phi = clamp(view.goal.phi - dy * 0.0042 * k, pb[0], pb[1]);
      view.lastInteract = performance.now();
    }
  } else if (pointers.size === 2 && pinchState && !view.flight) {
    const arr = Array.from(pointers.values());
    const d = Math.hypot(arr[0].x - arr[1].x, arr[0].y - arr[1].y);
    if (d > 1 && pinchState.dist > 1) {
      const rb = radiusBounds();
      view.goal.radius = clamp(pinchState.radius * (pinchState.dist / d), rb[0], rb[1]);
    }
    view.lastInteract = performance.now();
  }
}

function onPointerUp(e) {
  if (!state.ready) return;
  const p = pointers.get(e.pointerId);
  if (!p) return;
  const wasSingle = pointers.size === 1;
  pointers.delete(e.pointerId);
  try { canvas.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  if (pointers.size < 2) pinchState = null;

  if (dragState && dragState.id === e.pointerId) {
    const ds = dragState;
    dragState = null;
    const wasDragging = view.dragging;
    view.dragging = false;
    canvas.classList.remove('dragging');
    if (wasSingle && !ds.moved && performance.now() - ds.downTime < 700) {
      handleCanvasClick(e.clientX, e.clientY);
    }
    if (wasDragging) view.lastInteract = performance.now();
    setHover(pickBodyAt(e.clientX, e.clientY));
  }
  if (pointers.size === 1) {
    const rest = Array.from(pointers.entries())[0];
    dragState = {
      id: rest[0], startX: rest[1].x, startY: rest[1].y,
      lastX: rest[1].x, lastY: rest[1].y, moved: true, downTime: performance.now()
    };
    view.dragging = false;
    canvas.classList.remove('dragging');
  }
}

function onPointerCancel(e) {
  pointers.delete(e.pointerId);
  pinchState = null;
  if (dragState && dragState.id === e.pointerId) {
    dragState = null;
    view.dragging = false;
    canvas.classList.remove('dragging');
  }
}

function onWheel(e) {
  if (!state.ready) return;
  e.preventDefault();
  if (view.flight) return;
  let dy = e.deltaY;
  if (e.deltaMode === 1) dy *= 16;
  else if (e.deltaMode === 2) dy *= 400;
  dy = clamp(dy, -240, 240);
  const factor = Math.exp(dy * 0.00115);
  const rb = radiusBounds();
  view.goal.radius = clamp(view.goal.radius * factor, rb[0], rb[1]);
  view.lastInteract = performance.now();
}

function onResize() {
  if (!renderer || !camera) return;
  const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
  const oldBase = state.overviewBase || computeOverviewRadius();
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(w, h, false);
  if (starMaterial) starMaterial.uniforms.uPixelRatio.value = renderer.getPixelRatio();
  const newBase = computeOverviewRadius();
  state.overviewBase = newBase;
  if (state.mode === 'overview') {
    if (view.flight) {
      if (view.flight.key === 'overview') {
        view.flight.endRadius = newBase;
        view.goal.radius = newBase;
      }
    } else {
      const ratio = newBase / oldBase;
      view.goal.radius = clamp(view.goal.radius * ratio, newBase * 0.32, newBase * 1.65);
      if (Math.abs(view.goal.phi - OVERVIEW_PHI) < 0.6) view.goal.phi = overviewPhi();
    }
  }
}

function onKeyDown(e) {
  const t = e.target;
  const tag = t && t.tagName ? t.tagName.toLowerCase() : '';
  const interactive = (tag === 'input' || tag === 'button' || tag === 'textarea' || tag === 'select');
  if (e.key === 'Escape') {
    if (state.mode !== 'overview') goOverview();
  } else if (e.code === 'Space' && !interactive) {
    e.preventDefault();
    togglePause();
  }
}

function attachEvents() {
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerCancel);
  canvas.addEventListener('pointerleave', function () { if (pointers.size === 0) hideHoverState(); });
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', function () { setTimeout(onResize, 120); });
  window.addEventListener('keydown', onKeyDown);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) lastFrame = performance.now(); });

  playBtn.addEventListener('click', togglePause);
  speedSlider.addEventListener('input', function () {
    setSpeedIndex(parseInt(speedSlider.value, 10));
  });
  const tickEls = ticksEl.querySelectorAll('.tick');
  for (let i = 0; i < tickEls.length; i++) {
    tickEls[i].addEventListener('click', function () {
      setSpeedIndex(parseInt(this.getAttribute('data-step'), 10));
      this.blur();
    });
  }
  overviewBtn.addEventListener('click', goOverview);
}

/* -------------------------------------------------------------------------
   Frame loop + boot
   ------------------------------------------------------------------------- */
function frame(now) {
  requestAnimationFrame(frame);
  if (!state.ready) return;
  const dt = clamp((now - lastFrame) / 1000, 0, 0.05);
  lastFrame = now;
  updateSimulation(dt);
  updateWorldPositions();
  updateView(dt, now);
  updateLabels();
  renderer.render(scene, camera);
}

function initViewState() {
  const base = computeOverviewRadius();
  state.overviewBase = base;
  view.focus = new THREE.Vector3(0, 0, 0);
  view.radius = base;
  view.theta = INITIAL_THETA;
  view.phi = overviewPhi();
  view.goal.radius = base;
  view.goal.theta = INITIAL_THETA;
  view.goal.phi = overviewPhi();
  view.flight = null;
  view.shift = 0;
  view.shiftGoal = 0;
  view.dragging = false;
  view.lastInteract = performance.now();
  state.reducedMotion = false;
  try {
    state.reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (err) { state.reducedMotion = false; }
  updateWorldPositions();
}

function exposeAPI() {
  window.SOLARIS = {
    select: function (key) { selectBody(key); },
    overview: function () { goOverview(); },
    setSpeedIndex: function (i) { setSpeedIndex(i); },
    togglePause: function () { togglePause(); },
    getDebug: function () { return { scene: scene, camera: camera, renderer: renderer, skySphere: skySphere, sunCorona: sunCorona, runtime: runtime }; },
    getState: function () {
      const rt = state.mode !== 'overview' ? runtime[state.mode] : null;
      const rtb = runtime.earth;
      return {
        ready: state.ready,
        mode: state.mode,
        speedIndex: state.speedIndex,
        speed: SPEED_STEPS_UI[state.speedIndex],
        flight: view.flight ? { elapsed: view.flight.elapsed, duration: view.flight.duration, key: view.flight.key } : null,
        view: {
          radius: view.radius,
          theta: view.theta,
          phi: view.phi,
          shift: view.shift,
          focus: [view.focus.x, view.focus.y, view.focus.z]
        },
        camera: [camera.position.x, camera.position.y, camera.position.z],
        targetWorld: rt ? [rt.worldPos.x, rt.worldPos.y, rt.worldPos.z] : [0, 0, 0],
        earthWorld: rtb ? [rtb.worldPos.x, rtb.worldPos.y, rtb.worldPos.z] : null,
        cardVisible: cardEl ? cardEl.classList.contains('show') : false,
        activeNav: Array.from(navEl.querySelectorAll('.nav-btn.active')).map(function (b) { return b.getAttribute('data-key'); }),
        timings: state.timings
      };
    }
  };
}

function showFatal(err) {
  const msgEl = document.getElementById('fatal-msg');
  const fatal = document.getElementById('fatal');
  const loader = document.getElementById('loader');
  let message = err && err.message ? err.message : String(err || '未知错误');
  if (/webgl|context/i.test(message)) {
    message = '当前浏览器或设备未能创建 WebGL 上下文。请开启硬件加速，或换用最新版 Chrome / Edge / Safari / Firefox 后重试。';
  }
  if (loader) loader.classList.add('hidden');
  if (fatal && msgEl) {
    msgEl.textContent = message;
    fatal.classList.add('show');
  }
  console.error('[SOLARIS] 初始化失败：', err);
}

async function boot() {
  const t0 = performance.now();
  const timings = {};
  let tMark = t0;
  function mark(name) { const now = performance.now(); timings[name] = Math.round(now - tMark); tMark = now; }
  try {
    setLoaderText('正在接入 3D 引擎…');
    await nextPaint();
    mark('firstPaint');
    const lib = await loadThree();
    THREE = lib;
    mark('threeImport');
    initDomRefs();
    initUI();
    mark('ui');
    initThreeBase();
    attachEvents();
    mark('renderer');
    setLoaderText('正在编织银河、点亮太阳…');
    await nextPaint();
    mark('paintSky');
    buildSky();
    mark('sky');
    buildSun();
    mark('sun');
    await nextPaint();
    mark('paintPlanets');
    setLoaderText('正在雕刻行星表面纹理…');
    await nextPaint();
    mark('paintPlanets2');
    buildPlanets();
    mark('planets');
    await nextPaint();
    mark('paintBelt');
    setLoaderText('正在播撒小行星带…');
    await nextPaint();
    mark('paintBelt2');
    buildAsteroidBelt();
    mark('belt');
    initViewState();
    exposeAPI();
    mark('init');
    timings.total = Math.round(performance.now() - t0);
    state.timings = timings;
    state.ready = true;
    lastFrame = performance.now();
    requestAnimationFrame(frame);
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        const loader = document.getElementById('loader');
        if (loader) {
          loader.classList.add('hidden');
          setTimeout(function () { if (loader && loader.parentNode) loader.parentNode.removeChild(loader); }, 1000);
        }
      });
    });
  } catch (err) {
    showFatal(err);
  }
}

boot();
