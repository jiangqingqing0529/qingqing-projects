'use strict';

/* =========================================================================
   SOLARIS · 3D Solar System — core data, noise & procedural canvas textures
   ========================================================================= */

const CDN_SOURCES = [
  'https://registry.npmmirror.com/three/0.160.0/files/build/three.module.min.js',
  'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js',
  'https://cdn.staticfile.org/three.js/0.160.0/three.module.min.js',
  'https://unpkg.com/three@0.160.0/build/three.module.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/three.js/0.160.0/three.module.min.js'
];

let THREE = null;

async function loadThree() {
  const errors = [];
  for (const url of CDN_SOURCES) {
    try {
      const mod = await import(url);
      const lib = mod && mod.WebGLRenderer ? mod : (mod && mod.default && mod.default.WebGLRenderer ? mod.default : null);
      if (lib) return lib;
      errors.push(url + ' -> 模块格式异常');
    } catch (err) {
      errors.push(url + ' -> ' + (err && err.message ? err.message : String(err)));
    }
  }
  throw new Error('无法从公共 CDN 加载 Three.js（已尝试 jsDelivr / unpkg / esm.sh）。请检查网络连接后刷新页面。');
}

const TAU = Math.PI * 2;
const ORBIT_COMPRESSION = 0.52;
const EARTH_YEAR_SECONDS = 56;
const SPEED_STEPS = [0, 1, 10, 50];
const SPEED_LABELS = ['暂停', '1×', '10×', '50×'];

/* -------------------------------------------------------------------------
   Celestial body catalogue (visual parameters + encyclopedic facts)
   ------------------------------------------------------------------------- */
const BODY_DEFS = [
  {
    key: 'sun', name: '太阳', en: 'SOL', kind: 'star', nav: true, interactive: true,
    type: 'G2V 主序星', place: '太阳系中心',
    accent: '#ffb347', accent2: '#ff7a1f',
    orb: 'radial-gradient(circle at 34% 30%, #fff8dc 0%, #ffd66b 26%, #ff9d2e 58%, #e64a00 100%)',
    radius: 7.0, pickRadius: 7.15, viewFrac: 0.34, viewPhi: 0.98, viewAzimuth: 0.45, minFactor: 2.5,
    stats: [
      { label: '半径', value: '696,340', unit: 'km' },
      { label: '表面温度', value: '约 5,500', unit: '°C', highlight: true },
      { label: '自转周期', value: '25.4', unit: '地球日' },
      { label: '质量占比', value: '99.86', unit: '% 太阳系' },
      { label: '核心温度', value: '1,500 万', unit: '°C' },
      { label: '年龄', value: '约 46 亿', unit: '年' }
    ],
    desc: '太阳是太阳系的引力中心，占整个系统总质量的 99.86%。核心每秒把约 6 亿吨氢聚变成氦，产生的光需要约 8 分 20 秒才能抵达地球。',
    fact: '太阳没有固体表面。我们看到的“表面”是翻滚的等离子体光球层，温度约 5,500°C，而外围日冕反而超过 100 万°C。',
    followText: '镜头已锁定 · 太阳'
  },
  {
    key: 'mercury', name: '水星', en: 'MERCURY', kind: 'planet', nav: true, interactive: true,
    type: '类地行星', place: '距日第 1 颗',
    accent: '#cfc1ae', accent2: '#8d8172',
    orb: 'radial-gradient(circle at 32% 28%, #e6dfd4 0%, #a99d8f 46%, #5d554e 100%)',
    radius: 1.05, pickRadius: 1.2, viewFrac: 0.27, viewPhi: 1.1, viewAzimuth: 1.2, minFactor: 2.4,
    orbitA: 20, ecc: 0.205, incl: 0.122, node: 0.35, phase0: 0.25, periodYears: 0.2408,
    tilt: 0.03, spinSpeed: 0.055, initialSpin: 0.4,
    stats: [
      { label: '半径', value: '2,439.7', unit: 'km' },
      { label: '公转周期', value: '87.97', unit: '地球日' },
      { label: '表面温度', value: '-173 ~ 427', unit: '°C', highlight: true },
      { label: '与太阳距离', value: '5,791 万', unit: 'km' },
      { label: '自转周期', value: '58.65', unit: '地球日' },
      { label: '卫星数量', value: '0', unit: '颗' }
    ],
    desc: '离太阳最近、也是八大行星中最小的一颗。几乎没有大气保温，昼夜温差超过 600°C，表面布满与月球相似的撞击坑。',
    fact: '水星上的“一天”比“一年”还长：自转一周约 58.65 个地球日，而绕太阳一圈只需 87.97 天。',
    followText: '正在跟随 · 水星公转'
  },
  {
    key: 'venus', name: '金星', en: 'VENUS', kind: 'planet', nav: true, interactive: true,
    type: '类地行星', place: '距日第 2 颗',
    accent: '#f3c77e', accent2: '#b57b3d',
    orb: 'radial-gradient(circle at 32% 28%, #fff4cc 0%, #e9bb72 44%, #a56a2d 100%)',
    radius: 1.5, pickRadius: 1.65, viewFrac: 0.28, viewPhi: 1.12, viewAzimuth: 0.5, minFactor: 2.4,
    orbitA: 27.2, ecc: 0.0068, incl: 0.059, node: 1.1, phase0: 2.1, periodYears: 0.6152,
    tilt: 2.64, spinSpeed: -0.028, initialSpin: 1.1,
    stats: [
      { label: '半径', value: '6,051.8', unit: 'km' },
      { label: '公转周期', value: '224.70', unit: '地球日' },
      { label: '表面温度', value: '约 464', unit: '°C', highlight: true },
      { label: '与太阳距离', value: '1.082 亿', unit: 'km' },
      { label: '自转周期', value: '243', unit: '地球日 · 逆向' },
      { label: '卫星数量', value: '0', unit: '颗' }
    ],
    desc: '被浓密的二氧化碳大气和硫酸云层包裹，强烈的温室效应让它成为太阳系最热的行星，表面温度足以熔化铅。',
    fact: '金星自转方向与大多数行星相反，而且转得极慢——金星上的一天约等于 243 个地球日。',
    followText: '正在跟随 · 金星公转'
  },
  {
    key: 'earth', name: '地球', en: 'EARTH', kind: 'planet', nav: true, interactive: true,
    type: '类地行星', place: '距日第 3 颗 · 宜居带',
    accent: '#63b3ff', accent2: '#2f7fe0',
    orb: 'radial-gradient(circle at 64% 64%, #7ac36f 0 16%, transparent 17%), radial-gradient(circle at 35% 36%, #8fd47c 0 7%, transparent 8%), radial-gradient(circle at 28% 30%, #c6efff 0%, #4a9ef2 34%, #1552b8 68%, #0a2a6e 100%)',
    radius: 1.65, pickRadius: 1.78, viewFrac: 0.27, viewPhi: 1.14, viewAzimuth: 0.55, minFactor: 2.35,
    orbitA: 35.5, ecc: 0.0167, incl: 0.004, node: 0, phase0: 3.7, periodYears: 1,
    tilt: 0.409, spinSpeed: 0.15, initialSpin: 0.8,
    stats: [
      { label: '半径', value: '6,371', unit: 'km' },
      { label: '公转周期', value: '365.26', unit: '地球日' },
      { label: '表面温度', value: '平均 15', unit: '°C', highlight: true },
      { label: '与太阳距离', value: '1.496 亿', unit: 'km' },
      { label: '自转周期', value: '23 时 56 分', unit: '' },
      { label: '卫星数量', value: '1', unit: '颗 · 月球' }
    ],
    desc: '目前已知唯一孕育生命的星球。约 71% 的表面被液态海洋覆盖，富氧大气、磁场与恰到好处的日照共同守护着生物圈。',
    fact: '地球并不是一个完美的球体：受自转影响，赤道半径比极半径大约 21 km。',
    followText: '正在跟随 · 地球公转'
  },
  {
    key: 'mars', name: '火星', en: 'MARS', kind: 'planet', nav: true, interactive: true,
    type: '类地行星', place: '距日第 4 颗',
    accent: '#eb7f52', accent2: '#9e4227',
    orb: 'radial-gradient(circle at 32% 28%, #ffb684 0%, #ca5e35 46%, #6e2e1c 100%)',
    radius: 1.15, pickRadius: 1.3, viewFrac: 0.275, viewPhi: 1.12, viewAzimuth: 0.5, minFactor: 2.4,
    orbitA: 46, ecc: 0.0934, incl: 0.032, node: 0.85, phase0: 5.25, periodYears: 1.8808,
    tilt: 0.44, spinSpeed: 0.145, initialSpin: 2.0,
    stats: [
      { label: '半径', value: '3,389.5', unit: 'km' },
      { label: '公转周期', value: '686.98', unit: '地球日' },
      { label: '表面温度', value: '平均 -63', unit: '°C', highlight: true },
      { label: '与太阳距离', value: '2.279 亿', unit: 'km' },
      { label: '自转周期', value: '24 时 37 分', unit: '' },
      { label: '卫星数量', value: '2', unit: '颗' }
    ],
    desc: '一颗干燥寒冷的红色沙漠世界。表面富含氧化铁，拥有太阳系最高的火山奥林帕斯山与最长的峡谷水手号峡谷。',
    fact: '火星的奥林帕斯山高约 22 km，差不多是珠穆朗玛峰的 2.5 倍，是太阳系已知最高的火山。',
    followText: '正在跟随 · 火星公转'
  },
  {
    key: 'jupiter', name: '木星', en: 'JUPITER', kind: 'planet', nav: true, interactive: true,
    type: '气态巨行星', place: '距日第 5 颗',
    accent: '#e7b47d', accent2: '#9c6744',
    orb: 'radial-gradient(circle at 30% 26%, rgba(255,255,255,.5), transparent 45%), linear-gradient(180deg, #a89884 0 10%, #d9c5a6 12% 24%, #a87958 26% 34%, #eedcbd 37% 50%, #b27b55 53% 63%, #f0e2c8 66% 78%, #b17b5b 81% 89%, #978573 92% 100%)',
    radius: 3.6, pickRadius: 3.8, viewFrac: 0.255, viewPhi: 1.12, viewAzimuth: 0.5, minFactor: 2.3,
    orbitA: 74, ecc: 0.0489, incl: 0.023, node: 0.45, phase0: 1.35, periodYears: 11.862,
    tilt: 0.055, spinSpeed: 0.22, initialSpin: 0.3,
    stats: [
      { label: '半径', value: '69,911', unit: 'km' },
      { label: '公转周期', value: '11.86', unit: '地球年' },
      { label: '表面温度', value: '云顶 -108', unit: '°C', highlight: true },
      { label: '与太阳距离', value: '7.785 亿', unit: 'km' },
      { label: '自转周期', value: '9 时 56 分', unit: '' },
      { label: '卫星数量', value: '95', unit: '颗' }
    ],
    desc: '太阳系中最大的行星，质量是其余七颗行星总和的 2.5 倍。厚密的氢氦大气被高速自转拉成一条条明暗相间的云带。',
    fact: '大红斑是一场持续了至少数百年的巨型反气旋风暴，直径足以塞下整个地球。',
    followText: '正在跟随 · 木星公转'
  },
  {
    key: 'saturn', name: '土星', en: 'SATURN', kind: 'planet', nav: true, interactive: true,
    type: '气态巨行星', place: '距日第 6 颗',
    accent: '#f0d28c', accent2: '#a47f44',
    orb: 'radial-gradient(circle at 32% 28%, #fff3c9 0%, #e2c07a 48%, #9e7b45 100%)',
    radius: 3.05, pickRadius: 6.6, viewFrac: 0.165, viewPhi: 0.98, viewAzimuth: 0.5, minFactor: 3.25,
    orbitA: 96, ecc: 0.0565, incl: 0.043, node: 1.3, phase0: 4.25, periodYears: 29.457,
    tilt: 0.466, spinSpeed: 0.2, initialSpin: 1.7,
    stats: [
      { label: '半径', value: '58,232', unit: 'km' },
      { label: '公转周期', value: '29.46', unit: '地球年' },
      { label: '表面温度', value: '云顶 -138', unit: '°C', highlight: true },
      { label: '与太阳距离', value: '14.34 亿', unit: 'km' },
      { label: '自转周期', value: '10 时 33 分', unit: '' },
      { label: '卫星数量', value: '274', unit: '颗' }
    ],
    desc: '以壮丽的光环闻名，光环主要由水冰颗粒与岩石碎块组成。它的平均密度比水还低，是太阳系中最“轻盈”的行星。',
    fact: '土星环横跨约 28 万公里，却薄得惊人——主要环带的厚度大多只有约 10 米到数百米。',
    followText: '正在跟随 · 土星公转'
  },
  {
    key: 'uranus', name: '天王星', en: 'URANUS', kind: 'planet', nav: true, interactive: true,
    type: '冰巨星', place: '距日第 7 颗',
    accent: '#8fe6ea', accent2: '#3f9aa8',
    orb: 'radial-gradient(circle at 32% 28%, #d9ffff 0%, #87dbe2 45%, #3d8f9e 100%)',
    radius: 2.2, pickRadius: 2.38, viewFrac: 0.255, viewPhi: 1.1, viewAzimuth: 0.52, minFactor: 2.4,
    orbitA: 116, ecc: 0.0457, incl: 0.013, node: 2.15, phase0: 0.3, periodYears: 84.011,
    tilt: 1.706, spinSpeed: -0.105, initialSpin: 0.5,
    stats: [
      { label: '半径', value: '25,362', unit: 'km' },
      { label: '公转周期', value: '84.01', unit: '地球年' },
      { label: '表面温度', value: '平均 -195', unit: '°C', highlight: true },
      { label: '与太阳距离', value: '28.71 亿', unit: 'km' },
      { label: '自转周期', value: '17 时 14 分', unit: '逆向' },
      { label: '卫星数量', value: '28', unit: '颗' }
    ],
    desc: '一颗冰巨星，大气中的甲烷吸收红光，让它呈现出宁静的青蓝色。它几乎“躺着”绕太阳公转，自转轴倾角高达 97.8°。',
    fact: '天王星是唯一一颗自转轴几乎躺倒在轨道面上的行星，两极会各自迎来长达 42 年的极昼与极夜。',
    followText: '正在跟随 · 天王星公转'
  },
  {
    key: 'neptune', name: '海王星', en: 'NEPTUNE', kind: 'planet', nav: true, interactive: true,
    type: '冰巨星', place: '距日第 8 颗',
    accent: '#6a92ff', accent2: '#2948b5',
    orb: 'radial-gradient(circle at 32% 28%, #a9c8ff 0%, #3f6be0 45%, #132a85 100%)',
    radius: 2.15, pickRadius: 2.33, viewFrac: 0.255, viewPhi: 1.1, viewAzimuth: 0.5, minFactor: 2.4,
    orbitA: 134, ecc: 0.0095, incl: 0.031, node: 0.6, phase0: 0.55, periodYears: 164.79,
    tilt: 0.494, spinSpeed: 0.12, initialSpin: 2.2,
    stats: [
      { label: '半径', value: '24,622', unit: 'km' },
      { label: '公转周期', value: '164.8', unit: '地球年' },
      { label: '表面温度', value: '平均 -201', unit: '°C', highlight: true },
      { label: '与太阳距离', value: '44.95 亿', unit: 'km' },
      { label: '自转周期', value: '16 时 6 分', unit: '' },
      { label: '卫星数量', value: '16', unit: '颗' }
    ],
    desc: '距太阳最远的行星，也是一颗寒冷的深蓝色冰巨星。这里刮着太阳系最猛烈的风，风速可超过 2,000 km/h。',
    fact: '海王星是首颗依靠数学计算预测位置后被观测到的行星，1846 年发现时它距离预测位置不到 1°。',
    followText: '正在跟随 · 海王星公转'
  },
  {
    key: 'moon', name: '月球', en: 'LUNA', kind: 'moon', nav: false, interactive: true,
    type: '地球的天然卫星', place: '地月系统 · 平均距离 38.44 万 km',
    accent: '#dddcd4', accent2: '#8b8d8a',
    orb: 'radial-gradient(circle at 32% 28%, #f4f3ef 0%, #aaa9a3 50%, #64635e 100%)',
    radius: 0.45, pickRadius: 0.58, viewFrac: 0.25, viewPhi: 1.18, viewAzimuth: 0.58, minFactor: 2.7,
    orbitRadius: 3.72, orbitalSpeed: 0.42, tilt: 0.09, spinSpeed: 0.0,
    stats: [
      { label: '半径', value: '1,737.4', unit: 'km' },
      { label: '公转周期', value: '27.32', unit: '地球日' },
      { label: '表面温度', value: '-173 ~ 127', unit: '°C', highlight: true },
      { label: '与地球距离', value: '384,400', unit: 'km' },
      { label: '自转周期', value: '27.32', unit: '地球日 · 潮汐锁定' },
      { label: '表面重力', value: '1.62', unit: 'm/s²' }
    ],
    desc: '地球唯一的天然卫星，也是太阳系中第五大卫星。它稳定了地球的自转轴，让我们的四季与潮汐保持规律。',
    fact: '月球始终以同一面朝向地球——它的自转周期与公转周期完全相同，这种现象被称为潮汐锁定。',
    followText: '正在跟随 · 月球绕地公转'
  }
];

const BODY_MAP = {};
BODY_DEFS.forEach(function (d) { BODY_MAP[d.key] = d; });

/* -------------------------------------------------------------------------
   Small math / random helpers
   ------------------------------------------------------------------------- */
function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function lerp(a, b, t) { return a + (b - a) * t; }
function smoothstep(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}
function mixRGB(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
function createRNG(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function gaussian(rng) {
  let u = 0, v = 0;
  while (u === 0) u = rng();
  while (v === 0) v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * v);
}
function wrapUnitDelta(d) {
  return ((d + 0.5) % 1 + 1) % 1 - 0.5;
}

/* -------------------------------------------------------------------------
   3D value noise + fbm (seamless on a sphere because we sample in 3D)
   ------------------------------------------------------------------------- */
function hash3i(ix, iy, iz, seed) {
  let h = Math.imul(ix | 0, 374761393) ^ Math.imul(iy | 0, 668265263) ^ Math.imul(iz | 0, 1274126177) ^ (seed | 0);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}
function fadeCurve(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
function noise3(x, y, z, seed) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const u = fadeCurve(fx), v = fadeCurve(fy), w = fadeCurve(fz);
  const n000 = hash3i(ix, iy, iz, seed);
  const n100 = hash3i(ix + 1, iy, iz, seed);
  const n010 = hash3i(ix, iy + 1, iz, seed);
  const n110 = hash3i(ix + 1, iy + 1, iz, seed);
  const n001 = hash3i(ix, iy, iz + 1, seed);
  const n101 = hash3i(ix + 1, iy, iz + 1, seed);
  const n011 = hash3i(ix, iy + 1, iz + 1, seed);
  const n111 = hash3i(ix + 1, iy + 1, iz + 1, seed);
  const x00 = n000 + (n100 - n000) * u;
  const x10 = n010 + (n110 - n010) * u;
  const x01 = n001 + (n101 - n001) * u;
  const x11 = n011 + (n111 - n011) * u;
  const y0 = x00 + (x10 - x00) * v;
  const y1 = x01 + (x11 - x01) * v;
  return y0 + (y1 - y0) * w;
}
function fbm3(x, y, z, seed, octaves) {
  let amp = 0.5, freq = 1.0, sum = 0, norm = 0;
  const oct = octaves || 4;
  for (let i = 0; i < oct; i++) {
    sum += amp * noise3(x * freq + i * 17.17, y * freq + i * 9.13, z * freq + i * 11.71, seed + i * 101);
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return sum / norm;
}
function fbm1(x, seed, octaves) {
  let amp = 0.5, freq = 1.0, sum = 0, norm = 0;
  const oct = octaves || 3;
  for (let i = 0; i < oct; i++) {
    sum += amp * noise3(x * freq + i * 13.1, 0.37 + i * 3.31, 0.71 + seed * 0.013, seed + i * 31);
    norm += amp;
    amp *= 0.5;
    freq *= 2.07;
  }
  return sum / norm;
}

/* -------------------------------------------------------------------------
   Texture helpers
   ------------------------------------------------------------------------- */
let MAX_ANISO = 8;

function makeTexture(canvas, opts) {
  opts = opts || {};
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = opts.wrapS !== undefined ? opts.wrapS : THREE.RepeatWrapping;
  tex.wrapT = opts.wrapT !== undefined ? opts.wrapT : THREE.ClampToEdgeWrapping;
  tex.anisotropy = opts.aniso !== undefined ? opts.aniso : MAX_ANISO;
  if (opts.noMipmaps) {
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
  }
  tex.needsUpdate = true;
  return tex;
}

function rasterizeSphere(w, h, pixelFn) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(w, h);
  const data = img.data;
  const out = [0, 0, 0, 255];
  for (let py = 0; py < h; py++) {
    const v = (py + 0.5) / h;
    const lat = (0.5 - v) * Math.PI;
    const cl = Math.cos(lat), sl = Math.sin(lat);
    for (let px = 0; px < w; px++) {
      const u = (px + 0.5) / w;
      const lon = u * TAU;
      const x = Math.cos(lon) * cl;
      const z = Math.sin(lon) * cl;
      out[0] = 0; out[1] = 0; out[2] = 0; out[3] = 255;
      pixelFn(out, x, sl, z, lat, lon, u, v);
      const i = (py * w + px) * 4;
      data[i] = out[0]; data[i + 1] = out[1]; data[i + 2] = out[2]; data[i + 3] = out[3];
    }
  }
  ctx.putImageData(img, 0, 0);
  return { canvas: canvas, ctx: ctx, img: img, data: data };
}

function sampleStopsInto(stops, t, out) {
  if (t <= stops[0][0]) {
    const c = stops[0][1]; out[0] = c[0]; out[1] = c[1]; out[2] = c[2]; return;
  }
  for (let i = 1; i < stops.length; i++) {
    if (t <= stops[i][0]) {
      const a = stops[i - 1], b = stops[i];
      const k = (t - a[0]) / ((b[0] - a[0]) || 1);
      out[0] = a[1][0] + (b[1][0] - a[1][0]) * k;
      out[1] = a[1][1] + (b[1][1] - a[1][1]) * k;
      out[2] = a[1][2] + (b[1][2] - a[1][2]) * k;
      return;
    }
  }
  const c = stops[stops.length - 1][1]; out[0] = c[0]; out[1] = c[1]; out[2] = c[2];
}

function addCraters(ctx, W, H, opts) {
  const rng = createRNG(opts.seed);
  for (let i = 0; i < opts.count; i++) {
    const u = rng();
    const v = 0.045 + rng() * 0.91;
    const cosLat = Math.max(0.3, Math.cos((0.5 - v) * Math.PI));
    const rr = opts.minR + Math.pow(rng(), opts.pow || 2.2) * (opts.maxR - opts.minR);
    const rx = Math.max(1.1, rr * cosLat * (0.84 + rng() * 0.24));
    const ry = Math.max(1.1, rr * (0.84 + rng() * 0.24));
    const rot = (rng() - 0.5) * 0.7;
    const aDark = opts.darkAlpha[0] + rng() * (opts.darkAlpha[1] - opts.darkAlpha[0]);
    const aLight = opts.lightAlpha[0] + rng() * (opts.lightAlpha[1] - opts.lightAlpha[0]);
    const hasPeak = rr > (opts.peakMin || 9) && rng() > 0.35;
    const x = u * W, y = v * H;
    for (let k = 0; k < 3; k++) {
      const cx = x + (k === 0 ? -W : (k === 1 ? 0 : W));
      if (cx + rx * 1.4 < 0 || cx - rx * 1.4 > W) continue;
      ctx.save();
      ctx.translate(cx, y);
      ctx.rotate(rot);
      const rim = ctx.createRadialGradient(0, 0, Math.max(0.5, rx * 0.56), 0, 0, Math.max(rx, ry) * 1.06);
      rim.addColorStop(0, opts.light + '0)');
      rim.addColorStop(0.70, opts.light + (aLight * 0.5).toFixed(3) + ')');
      rim.addColorStop(0.9, opts.light + aLight.toFixed(3) + ')');
      rim.addColorStop(1, opts.light + '0)');
      ctx.save();
      ctx.scale(1, ry / rx);
      ctx.fillStyle = rim;
      ctx.beginPath(); ctx.arc(0, 0, rx * 1.06, 0, TAU); ctx.fill();
      ctx.restore();
      const floor = ctx.createRadialGradient(-rx * 0.26, -ry * 0.26, Math.max(0.5, rx * 0.06), 0, 0, Math.max(rx, ry) * 0.92);
      floor.addColorStop(0, opts.dark + aDark.toFixed(3) + ')');
      floor.addColorStop(0.58, opts.dark + (aDark * 0.52).toFixed(3) + ')');
      floor.addColorStop(1, opts.dark + '0)');
      ctx.fillStyle = floor;
      ctx.beginPath(); ctx.ellipse(0, 0, rx * 0.92, ry * 0.92, 0, 0, TAU); ctx.fill();
      if (hasPeak) {
        ctx.fillStyle = opts.light + (aLight * 0.55).toFixed(3) + ')';
        ctx.beginPath(); ctx.ellipse(-rx * 0.02, -ry * 0.02, rx * 0.13, ry * 0.13, 0, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }
  }
}

/* -------------------------------------------------------------------------
   Sun
   ------------------------------------------------------------------------- */
function createSunTexture() {
  const W = 512, H = 256;
  const wrap = rasterizeSphere(W, H, function (out, x, y, z) {
    const n1 = fbm3(x * 2.6 + 11.3, y * 2.6 + 4.1, z * 2.6 + 7.7, 101, 3);
    const n2 = fbm3(x * 7.5 + 2.2, y * 7.5 + 9.0, z * 7.5 + 3.4, 202, 2);
    const n3 = noise3(x * 22.0 + 1.0, y * 22.0, z * 22.0, 303);
    let t = clamp((n1 - 0.34) * 1.9, 0, 1) * 0.72 + n2 * 0.33 + n3 * 0.08;
    t = clamp(t, 0, 1);
    const ts = smoothstep(0.05, 0.88, t);
    let g = 76 + 168 * ts;
    let b = 8 + 190 * smoothstep(0.28, 0.98, t);
    const hot = smoothstep(0.78, 0.97, t);
    g = g + (255 - g) * hot * 0.75;
    b = b + (238 - b) * hot * 0.62;
    const fleck = smoothstep(0.73, 0.86, n3) * 34;
    out[0] = 255;
    out[1] = clamp(g + fleck, 0, 255);
    out[2] = clamp(b + fleck * 0.7, 0, 255);
    out[3] = 255;
  });
  const ctx = wrap.ctx;
  const spots = [[0.305, 0.43, 11, 7], [0.335, 0.475, 5, 3], [0.675, 0.57, 9, 5], [0.705, 0.54, 4, 2], [0.12, 0.63, 5, 3]];
  for (const s of spots) {
    ctx.save();
    ctx.translate(s[0] * W, s[1] * H);
    ctx.rotate(-0.12);
    const r = s[2];
    const gr = ctx.createRadialGradient(0, 0, 1, 0, 0, r);
    gr.addColorStop(0, 'rgba(84,24,4,0.78)');
    gr.addColorStop(0.45, 'rgba(126,40,8,0.55)');
    gr.addColorStop(0.78, 'rgba(188,78,14,0.22)');
    gr.addColorStop(1, 'rgba(255,140,30,0)');
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.62, 0, 0, TAU); ctx.fill();
    ctx.restore();
  }
  return makeTexture(wrap.canvas);
}

/* -------------------------------------------------------------------------
   Rocky planets
   ------------------------------------------------------------------------- */
function createMercuryTexture() {
  const wrap = rasterizeSphere(512, 256, function (out, x, y, z) {
    const base = fbm3(x * 1.9 + 2.1, y * 1.9 + 7.3, z * 1.9 + 4.4, 311, 3);
    const detail = fbm3(x * 5.4 + 8.0, y * 5.4 + 1.2, z * 5.4 + 3.3, 312, 2);
    const fine = noise3(x * 24.0 + 5.0, y * 24.0 + 1.0, z * 24.0 + 2.0, 313);
    const v = clamp(0.46 + (base - 0.5) * 0.86 + (detail - 0.5) * 0.5 + (fine - 0.5) * 0.16, 0, 1);
    let c;
    if (v < 0.5) c = mixRGB([82, 77, 71], [150, 141, 130], v * 2);
    else c = mixRGB([150, 141, 130], [204, 197, 185], (v - 0.5) * 2);
    const tint = (base - 0.5) * 16;
    out[0] = clamp(c[0] + tint, 0, 255);
    out[1] = clamp(c[1] + tint * 0.7, 0, 255);
    out[2] = clamp(c[2] - tint * 0.3, 0, 255);
    out[3] = 255;
  });
  addCraters(wrap.ctx, 512, 256, {
    count: 185, seed: 501, minR: 1.8, maxR: 15, pow: 2.3,
    dark: 'rgba(38,34,30,', light: 'rgba(232,226,214,',
    darkAlpha: [0.10, 0.24], lightAlpha: [0.10, 0.26], peakMin: 9
  });
  return makeTexture(wrap.canvas);
}

function createMarsTexture() {
  const W = 512, H = 256;
  const STOPS = [[0, [84, 48, 36]], [0.22, [128, 66, 42]], [0.42, [172, 84, 48]], [0.6, [198, 108, 62]], [0.78, [216, 134, 82]], [0.9, [228, 160, 108]], [1, [238, 190, 144]]];
  const col = [0, 0, 0];
  const wrap = rasterizeSphere(W, H, function (out, x, y, z) {
    const n1 = fbm3(x * 1.8 + 3.0, y * 1.8 + 6.0, z * 1.8 + 1.0, 901, 3);
    const n2 = fbm3(x * 4.6 + 7.0, y * 4.6 + 2.0, z * 4.6 + 5.0, 902, 2);
    const n3 = fbm3(x * 11.0 + 1.0, y * 11.0 + 8.0, z * 11.0 + 3.0, 903, 1);
    const fine = (noise3(x * 26.0, y * 26.0, z * 26.0, 904) - 0.5) * 20;
    const t = clamp(0.5 + (n1 - 0.5) * 1.3 + (n2 - 0.5) * 0.42, 0, 1);
    sampleStopsInto(STOPS, t, col);
    let r = col[0], g = col[1], b = col[2];
    const dark = smoothstep(0.54, 0.67, n1 * 0.55 + n2 * 0.45 + (n3 - 0.5) * 0.15);
    r = r + (94 - r) * dark * 0.55;
    g = g + (58 - g) * dark * 0.55;
    b = b + (46 - b) * dark * 0.55;
    const dust = 1 + (n3 - 0.5) * 0.22;
    r = r * dust + fine;
    g = g * dust + fine * 0.8;
    b = b * dust + fine * 0.55;
    const ay = Math.abs(y);
    const capEdge = (y > 0 ? 0.922 : 0.892) + (fbm3(x * 5.0 + 2.0, y * 5.0 + 4.0, z * 5.0 + 8.0, 905, 1) - 0.5) * 0.055;
    const ct = smoothstep(capEdge - 0.006, capEdge + 0.03, ay);
    if (ct > 0) {
      const cc = mixRGB([218, 200, 184], [248, 244, 238], smoothstep(capEdge, capEdge + 0.05, ay));
      r = r + (cc[0] - r) * ct;
      g = g + (cc[1] - g) * ct;
      b = b + (cc[2] - b) * ct;
    }
    out[0] = clamp(r, 0, 255);
    out[1] = clamp(g, 0, 255);
    out[2] = clamp(b, 0, 255);
    out[3] = 255;
  });
  const ctx = wrap.ctx;
  ctx.save();
  ctx.globalAlpha = 0.36;
  ctx.strokeStyle = 'rgba(62,32,24,0.9)';
  ctx.lineCap = 'round';
  ctx.lineWidth = 5;
  if ('filter' in ctx) ctx.filter = 'blur(2px)';
  ctx.beginPath();
  ctx.moveTo(0.27 * W, 0.56 * H);
  ctx.bezierCurveTo(0.32 * W, 0.575 * H, 0.38 * W, 0.565 * H, 0.45 * W, 0.59 * H);
  ctx.stroke();
  ctx.restore();
  return makeTexture(wrap.canvas);
}

function createMoonTexture() {
  const wrap = rasterizeSphere(512, 256, function (out, x, y, z) {
    const base = fbm3(x * 2.1 + 3.3, y * 2.1 + 9.9, z * 2.1 + 1.2, 1201, 3);
    const detail = fbm3(x * 6.0 + 2.0, y * 6.0 + 5.0, z * 6.0 + 8.0, 1202, 2);
    const mareN = fbm3(x * 1.45 + 30.0, y * 1.45 + 12.0, z * 1.45 + 4.0, 1203, 2);
    const mare = smoothstep(0.515, 0.61, mareN);
    const v = clamp(0.5 + (base - 0.5) * 0.72 + (detail - 0.5) * 0.36, 0, 1);
    let c;
    if (v < 0.5) c = mixRGB([62, 62, 66], [125, 125, 124], v * 2);
    else c = mixRGB([125, 125, 124], [188, 188, 184], (v - 0.5) * 2);
    c = mixRGB(c, [66, 68, 76], mare * 0.6);
    out[0] = c[0]; out[1] = c[1]; out[2] = c[2]; out[3] = 255;
  });
  addCraters(wrap.ctx, 512, 256, {
    count: 150, seed: 1211, minR: 1.6, maxR: 13, pow: 2.2,
    dark: 'rgba(28,28,32,', light: 'rgba(232,232,228,',
    darkAlpha: [0.10, 0.24], lightAlpha: [0.10, 0.25], peakMin: 8
  });
  return makeTexture(wrap.canvas);
}

/* -------------------------------------------------------------------------
   Earth (surface + separate procedural cloud layer)
   ------------------------------------------------------------------------- */
function createEarthTexture() {
  const W = 512, H = 256, SEA = 0.532;
  const iceLight = [198, 220, 236];
  const iceBright = [248, 252, 255];
  const wrap = rasterizeSphere(W, H, function (out, x, y, z, lat) {
    const w1 = noise3(x * 4.2 + 4.1, y * 4.2 + 8.3, z * 4.2 + 1.7, 701) - 0.5;
    const w2 = noise3(x * 4.2 + 9.4, y * 4.2 + 2.2, z * 4.2 + 6.6, 702) - 0.5;
    const w3 = noise3(x * 4.2 + 3.3, y * 4.2 + 5.9, z * 4.2 + 4.8, 703) - 0.5;
    const s = 1.58;
    let n = fbm3(x * s + w1 * 0.95 + 1.3, y * s + w2 * 0.95 + 8.2, z * s + w3 * 0.95 + 2.9, 710, 4);
    const detail = fbm3(x * 5.2 + 2.0, y * 5.2 + 7.0, z * 5.2 + 1.0, 711, 2);
    n = clamp((n - 0.5) * 1.82 + 0.5 + (detail - 0.5) * 0.26, 0, 1);
    let r, g, b;
    if (n < SEA) {
      const depth = clamp((SEA - n) / 0.16, 0, 1);
      const k = smoothstep(0.0, 0.55, depth);
      if (k < 0.55) {
        const kk = k / 0.55;
        r = 30 + (13 - 30) * kk; g = 128 + (78 - 128) * kk; b = 172 + (142 - 172) * kk;
      } else {
        const kk = (k - 0.55) / 0.45;
        r = 13 + (8 - 13) * kk; g = 78 + (38 - 78) * kk; b = 142 + (96 - 142) * kk;
      }
      const cur = (noise3(x * 5.0 + 5.0, y * 5.0 + 2.0, z * 5.0 + 8.0, 714) - 0.5) * 0.16;
      r *= 1 + cur; g *= 1 + cur; b *= 1 + cur;
    } else {
      const elev = clamp((n - SEA) / 0.22, 0, 1);
      const moist = fbm3(x * 2.8 + 6.0, y * 2.8 + 1.0, z * 2.8 + 9.2, 720, 3);
      const dryBand = Math.exp(-Math.pow((Math.abs(lat) - 0.48) / 0.22, 2));
      const dryness = clamp((0.5 - moist) * 1.7 + dryBand * 0.55, 0, 1);
      const veg = clamp(moist * 1.35 + 0.08, 0, 1);
      const green = mixRGB([40, 104, 52], [98, 146, 68], veg);
      const dry = mixRGB([176, 144, 90], [212, 182, 122], veg);
      let c = mixRGB(green, dry, dryness);
      const rockT = smoothstep(0.45, 0.95, elev) * 0.65;
      c = mixRGB(c, [124, 114, 100], rockT);
      if (elev > 0.9) c = mixRGB(c, [228, 234, 238], smoothstep(0.9, 1.0, elev) * 0.6);
      const fleck = (detail - 0.5) * 36 + (noise3(x * 11.0 + 1.0, y * 11.0 + 3.0, z * 11.0 + 5.0, 721) - 0.5) * 18;
      r = c[0] + fleck; g = c[1] + fleck * 0.8; b = c[2] + fleck * 0.6;
    }
    const ay = Math.abs(y);
    if (ay > 0.78) {
      const iceNoise = fbm3(x * 5.0 + 3.1, y * 5.0 + 1.2, z * 5.0 + 8.3, 713, 2) - 0.5;
      const iceThreshold = (y < 0 ? 0.862 : 0.918) + iceNoise * 0.085;
      const iceT = smoothstep(iceThreshold - 0.06, iceThreshold + 0.01, ay);
      if (iceT > 0) {
        const ic = mixRGB(iceLight, iceBright, clamp((ay - (iceThreshold - 0.06)) / 0.08, 0, 1));
        r = r + (ic[0] - r) * iceT; g = g + (ic[1] - g) * iceT; b = b + (ic[2] - b) * iceT;
      }
    }
    out[0] = clamp(r, 0, 255);
    out[1] = clamp(g, 0, 255);
    out[2] = clamp(b, 0, 255);
    out[3] = 255;
  });
  return makeTexture(wrap.canvas);
}

function createEarthCloudsTexture() {
  const wrap = rasterizeSphere(512, 256, function (out, x, y, z, lat) {
    const w1 = noise3(x * 4.0 + 3.0, y * 4.0 + 7.0, z * 4.0 + 2.0, 801) - 0.5;
    const w2 = noise3(x * 4.0 + 1.0, y * 4.0 + 4.0, z * 4.0 + 9.0, 802) - 0.5;
    const w3 = noise3(x * 4.0 + 6.0, y * 4.0 + 2.0, z * 4.0 + 5.0, 803) - 0.5;
    const n = fbm3(x * 2.3 + w1 * 1.5 + 2.0, y * 2.5 + w2 * 0.9 + 5.0, z * 2.3 + w3 * 1.5 + 1.0, 810, 4);
    const fine = fbm3(x * 8.0 + 1.0, y * 8.0 + 6.0, z * 8.0 + 3.0, 811, 2);
    const band = 0.055 * Math.sin(lat * 6.5 + 0.6) + 0.035 * Math.sin(lat * 14.0 - 1.1 + w1 * 4.0);
    const v = n + (fine - 0.5) * 0.24 + band;
    let a = smoothstep(0.556, 0.678, v);
    a = Math.pow(a, 0.85) * 255 * 0.92;
    out[0] = 246; out[1] = 250; out[2] = 255; out[3] = clamp(a, 0, 238);
  });
  return makeTexture(wrap.canvas);
}

/* -------------------------------------------------------------------------
   Gas / ice giants
   ------------------------------------------------------------------------- */
function createVenusTexture() {
  const STOPS = [
    [0.0, [206, 158, 82]], [0.12, [242, 214, 150]], [0.24, [203, 150, 78]], [0.36, [246, 222, 164]],
    [0.48, [218, 172, 102]], [0.58, [246, 220, 160]], [0.70, [204, 150, 80]], [0.82, [238, 206, 140]],
    [0.92, [214, 166, 94]], [1.0, [196, 146, 78]]
  ];
  const col = [0, 0, 0];
  const wrap = rasterizeSphere(512, 256, function (out, x, y, z, lat, lon) {
    const warp = fbm3(x * 1.7 + 3.2, y * 2.4 + 8.1, z * 1.7 + 5.6, 401, 2) - 0.5;
    const swirl = fbm3(x * 3.1 + warp * 1.4, y * 6.2 + 1.7, z * 3.1 - warp * 1.4, 402, 2) - 0.5;
    const latWave = Math.sin(y * 8.5 + warp * 9.0 + Math.sin(lon * 2.0 + y * 4.0) * 1.2) * 0.045;
    const q = clamp(0.5 - y * 0.46 + warp * 0.24 + swirl * 0.2 + latWave, 0, 0.9999);
    sampleStopsInto(STOPS, q, col);
    const mott = 1 + (fbm3(x * 5.0 + 4.0, y * 11.0 + 2.0, z * 5.0 + 2.0, 404, 1) - 0.5) * 0.14;
    const fine = (noise3(x * 16.0 + warp * 5.0, y * 12.0, z * 16.0, 403) - 0.5) * 22;
    out[0] = clamp(col[0] * mott + fine, 0, 255);
    out[1] = clamp(col[1] * mott + fine * 0.9, 0, 255);
    out[2] = clamp(col[2] * mott + fine * 0.75, 0, 255);
    out[3] = 255;
  });
  return makeTexture(wrap.canvas);
}

const JUPITER_STOPS = [
  [0.00, [124, 110, 96]], [0.07, [160, 142, 120]], [0.13, [214, 194, 162]],
  [0.19, [164, 118, 84]], [0.26, [233, 216, 184]], [0.32, [186, 130, 88]],
  [0.38, [242, 229, 202]], [0.43, [214, 175, 130]], [0.47, [174, 110, 74]],
  [0.51, [243, 229, 200]], [0.55, [212, 168, 122]], [0.60, [166, 106, 72]],
  [0.66, [235, 216, 182]], [0.72, [184, 134, 92]], [0.78, [222, 202, 166]],
  [0.84, [176, 122, 88]], [0.91, [164, 144, 120]], [1.00, [120, 106, 94]]
];

function createJupiterTexture() {
  const W = 512, H = 256;
  const col = [0, 0, 0];
  const wrap = rasterizeSphere(W, H, function (out, x, y, z, lat, lon) {
    const warp = fbm3(x * 1.25 + 3.1, y * 4.2 + 7.3, z * 1.25 + 5.4, 1001, 2) - 0.5;
    const flow = fbm3(x * 2.6 + 1.7, y * 9.0 + 2.2, z * 2.6 + 8.8, 1002, 2) - 0.5;
    const eddy = Math.sin(lon * 2.0 + y * 5.0 + warp * 4.0) * 0.018;
    const q = clamp(0.5 - y * 0.5 + warp * 0.085 + flow * 0.035 + eddy, 0, 0.9999);
    sampleStopsInto(JUPITER_STOPS, q, col);
    const streak = noise3(x * 3.5 + warp * 2.0, y * 28.0 + flow * 2.0, z * 3.5 + 1.7, 1003) - 0.5;
    const bright = 1 + streak * 0.13 + flow * 0.07;
    const fleck = (noise3(x * 9.0 + 4.0, y * 9.0 + 1.0, z * 9.0 + 6.0, 1004) - 0.5) * 14;
    out[0] = clamp(col[0] * bright + fleck, 0, 255);
    out[1] = clamp(col[1] * bright + fleck * 0.9, 0, 255);
    out[2] = clamp(col[2] * bright + fleck * 0.7, 0, 255);
    out[3] = 255;
  });
  const ctx = wrap.ctx;
  const cx = 0.625 * W, cy = 0.66 * H, rx = 0.041 * W, ry = 0.074 * H;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.07);
  let g = ctx.createRadialGradient(0, 0, rx * 0.2, 0, 0, rx * 1.75);
  g.addColorStop(0, 'rgba(240,218,184,0)');
  g.addColorStop(0.58, 'rgba(240,218,184,0.5)');
  g.addColorStop(1, 'rgba(240,218,184,0)');
  ctx.save();
  ctx.scale(1, (ry / rx) * 1.55);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, rx * 1.75, 0, TAU); ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.scale(1, ry / rx);
  g = ctx.createRadialGradient(-rx * 0.25, -rx * 0.22, rx * 0.04, 0, 0, rx);
  g.addColorStop(0, 'rgba(214,112,64,0.95)');
  g.addColorStop(0.35, 'rgba(180,78,48,0.96)');
  g.addColorStop(0.72, 'rgba(136,60,42,0.9)');
  g.addColorStop(1, 'rgba(160,96,66,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, rx, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(248,206,156,0.42)';
  ctx.lineWidth = rx * 0.055;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(0, 0, rx * 0.66, 0.35, 2.5); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,230,190,0.3)';
  ctx.lineWidth = rx * 0.04;
  ctx.beginPath(); ctx.arc(0, 0, rx * 0.4, -0.5, 1.7); ctx.stroke();
  ctx.restore();
  ctx.restore();
  return makeTexture(wrap.canvas);
}

function createSaturnTexture() {
  const STOPS = [
    [0.00, [164, 145, 110]], [0.09, [198, 174, 130]], [0.18, [222, 199, 153]], [0.28, [236, 216, 174]],
    [0.36, [215, 187, 137]], [0.44, [242, 226, 186]], [0.50, [232, 210, 164]], [0.58, [210, 180, 130]],
    [0.66, [238, 220, 178]], [0.75, [218, 192, 146]], [0.84, [194, 166, 122]], [0.93, [176, 152, 116]], [1.0, [150, 132, 102]]
  ];
  const col = [0, 0, 0];
  const wrap = rasterizeSphere(512, 256, function (out, x, y, z, lat, lon) {
    const warp = fbm3(x * 1.3 + 5.1, y * 4.8 + 2.3, z * 1.3 + 7.4, 1101, 2) - 0.5;
    const flow = fbm3(x * 2.8 + 1.2, y * 10.0 + 6.2, z * 2.8 + 2.8, 1102, 1) - 0.5;
    const q = clamp(0.5 - y * 0.5 + warp * 0.045 + flow * 0.022 + Math.sin(lon * 2.0 + y * 4.0 + warp * 3.0) * 0.008, 0, 0.9999);
    sampleStopsInto(STOPS, q, col);
    const streak = noise3(x * 3.2 + warp * 2.0, y * 30.0 + flow * 2.0, z * 3.2 + 1.7, 1103) - 0.5;
    const bright = 1 + streak * 0.07 + flow * 0.045;
    const fleck = (fbm3(x * 8.0 + 3.0, y * 8.0 + 5.0, z * 8.0 + 1.0, 1104, 1) - 0.5) * 10;
    out[0] = clamp(col[0] * bright + fleck, 0, 255);
    out[1] = clamp(col[1] * bright + fleck * 0.9, 0, 255);
    out[2] = clamp(col[2] * bright + fleck * 0.7, 0, 255);
    out[3] = 255;
  });
  return makeTexture(wrap.canvas);
}

function createUranusTexture() {
  const STOPS = [
    [0.0, [148, 212, 218]], [0.16, [172, 232, 232]], [0.32, [144, 216, 224]], [0.5, [184, 240, 239]],
    [0.68, [147, 215, 224]], [0.84, [170, 231, 233]], [1.0, [136, 204, 212]]
  ];
  const col = [0, 0, 0];
  const wrap = rasterizeSphere(512, 256, function (out, x, y, z) {
    const warp = fbm3(x * 1.4 + 2.1, y * 4.0 + 6.2, z * 1.4 + 1.7, 1401, 1) - 0.5;
    const flow = fbm3(x * 2.6 + 8.1, y * 8.5 + 2.4, z * 2.6 + 5.2, 1402, 1) - 0.5;
    const q = clamp(0.5 - y * 0.5 + warp * 0.035 + flow * 0.025, 0, 0.9999);
    sampleStopsInto(STOPS, q, col);
    const streak = noise3(x * 3.0 + warp * 1.5, y * 24.0 + flow * 2.0, z * 3.0, 1403) - 0.5;
    const bright = 1 + streak * 0.055 + flow * 0.04;
    out[0] = clamp(col[0] * bright, 0, 255);
    out[1] = clamp(col[1] * bright, 0, 255);
    out[2] = clamp(col[2] * bright, 0, 255);
    out[3] = 255;
  });
  return makeTexture(wrap.canvas);
}

function createNeptuneTexture() {
  const STOPS = [
    [0.0, [18, 42, 118]], [0.14, [34, 68, 170]], [0.28, [26, 54, 146]], [0.40, [48, 92, 208]],
    [0.50, [27, 60, 160]], [0.62, [52, 102, 224]], [0.75, [23, 50, 140]], [0.88, [38, 78, 188]], [1.0, [16, 38, 112]]
  ];
  const col = [0, 0, 0];
  const wrap = rasterizeSphere(512, 256, function (out, x, y, z, lat, lon) {
    const warp = fbm3(x * 1.3 + 5.6, y * 4.6 + 2.1, z * 1.3 + 8.4, 1301, 2) - 0.5;
    const flow = fbm3(x * 2.8 + 2.2, y * 9.5 + 4.4, z * 2.8 + 1.1, 1302, 2) - 0.5;
    const q = clamp(0.5 - y * 0.5 + warp * 0.10 + flow * 0.05 + Math.sin(lon * 2.0 + y * 4.0 + warp * 3.0) * 0.012, 0, 0.9999);
    sampleStopsInto(STOPS, q, col);
    const streak = noise3(x * 3.4 + warp * 1.8, y * 26.0 + flow * 2.0, z * 3.4 + 1.0, 1303) - 0.5;
    const bright = 1 + streak * 0.1 + flow * 0.08;
    const fleck = (fbm3(x * 8.0 + 2.0, y * 8.0 + 7.0, z * 8.0 + 3.0, 1304, 1) - 0.5) * 12;
    out[0] = clamp(col[0] * bright + fleck * 0.6, 0, 255);
    out[1] = clamp(col[1] * bright + fleck * 0.8, 0, 255);
    out[2] = clamp(col[2] * bright + fleck, 0, 255);
    out[3] = 255;
  });
  const ctx = wrap.ctx;
  const W = 512, H = 256;
  // Great Dark Spot
  ctx.save();
  ctx.translate(0.655 * W, 0.635 * H);
  ctx.rotate(-0.08);
  let g = ctx.createRadialGradient(-5, -3, 2, 0, 0, 28);
  g.addColorStop(0, 'rgba(8,24,88,0.85)');
  g.addColorStop(0.55, 'rgba(12,32,108,0.62)');
  g.addColorStop(1, 'rgba(18,44,130,0)');
  ctx.save();
  ctx.scale(1, 0.66);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, 28, 0, TAU); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(170,205,255,0.28)';
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.ellipse(0, 0, 29, 19, 0, 0.2, 2.6); ctx.stroke();
  ctx.restore();
  // high cirrus streaks
  const rng = createRNG(1310);
  ctx.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const x0 = (0.12 + rng() * 0.66) * W;
    const y0 = (0.52 + rng() * 0.24) * H;
    const len = (0.04 + rng() * 0.075) * W;
    ctx.strokeStyle = 'rgba(205,228,255,' + (0.15 + rng() * 0.25).toFixed(3) + ')';
    ctx.lineWidth = 1 + rng() * 2.2;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.bezierCurveTo(x0 + len * 0.3, y0 - 4 - rng() * 5, x0 + len * 0.7, y0 + 3 + rng() * 4, x0 + len, y0 - rng() * 5);
    ctx.stroke();
  }
  return makeTexture(wrap.canvas);
}

function createPlanetTexture(key) {
  switch (key) {
    case 'mercury': return createMercuryTexture();
    case 'venus': return createVenusTexture();
    case 'earth': return createEarthTexture();
    case 'mars': return createMarsTexture();
    case 'jupiter': return createJupiterTexture();
    case 'saturn': return createSaturnTexture();
    case 'uranus': return createUranusTexture();
    case 'neptune': return createNeptuneTexture();
    case 'moon': return createMoonTexture();
    default: return null;
  }
}

/* -------------------------------------------------------------------------
   Saturn ring layers (radial 1D procedural textures)
   ------------------------------------------------------------------------- */
function createRingLayerTexture(opts) {
  const W = 512, H = 8;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(W, H);
  const data = img.data;
  const color = opts.color;
  for (let px = 0; px < W; px++) {
    const u = (px + 0.5) / W;
    const n1 = fbm1(u * opts.freq + 3.7, opts.seed, 3);
    const n2 = noise3(u * 95.0 + 1.3, 4.7, opts.seed * 0.37 + 0.5, opts.seed + 5);
    let dens = clamp(opts.alphaBase + (n1 - 0.5) * opts.alphaVar * 2 + (n2 - 0.5) * opts.alphaVar * 0.55, 0, 1);
    const edge = opts.edge || 0.05;
    dens *= smoothstep(0, edge, u) * (1 - smoothstep(1 - edge, 1, u));
    const gaps = opts.gaps || [];
    for (let i = 0; i < gaps.length; i++) {
      const g = gaps[i];
      const dist = Math.abs(u - g.pos);
      dens *= 1 - g.strength * (1 - smoothstep(g.width * 0.32, g.width, dist));
    }
    const shade = 1 + (n1 - 0.5) * 0.28 + Math.sin(u * TAU * 17 + opts.seed) * 0.05;
    const r = clamp(color[0] * shade, 0, 255);
    const gr = clamp(color[1] * shade, 0, 255);
    const b = clamp(color[2] * shade, 0, 255);
    const a = clamp(dens, 0, 1) * 255;
    for (let y = 0; y < H; y++) {
      const i = (y * W + px) * 4;
      data[i] = r; data[i + 1] = gr; data[i + 2] = b; data[i + 3] = a;
    }
  }
  ctx.putImageData(img, 0, 0);
  return makeTexture(canvas, { aniso: MAX_ANISO });
}

function createSaturnRings() {
  const layers = [
    { key: 'C', inner: 1.27, outer: 1.53, opacity: 0.85, color: [168, 152, 128], alphaBase: 0.26, alphaVar: 0.10, freq: 22, edge: 0.08, seed: 21 },
    { key: 'B', inner: 1.54, outer: 1.96, opacity: 1.0, color: [232, 206, 160], alphaBase: 0.88, alphaVar: 0.14, freq: 28, edge: 0.035, seed: 22, gaps: [{ pos: 0.46, width: 0.028, strength: 0.2 }, { pos: 0.74, width: 0.018, strength: 0.14 }] },
    { key: 'A', inner: 2.03, outer: 2.28, opacity: 0.95, color: [218, 192, 148], alphaBase: 0.72, alphaVar: 0.12, freq: 36, edge: 0.04, seed: 23, gaps: [{ pos: 0.68, width: 0.018, strength: 0.86 }] },
    { key: 'F', inner: 2.36, outer: 2.41, opacity: 0.82, color: [242, 226, 194], alphaBase: 0.46, alphaVar: 0.18, freq: 48, edge: 0.12, seed: 24 }
  ];
  return layers.map(function (layer) {
    return {
      geometry: makeRingLayerGeometry(layer.inner, layer.outer, 192),
      material: new THREE.MeshBasicMaterial({
        map: createRingLayerTexture(layer),
        transparent: true, opacity: layer.opacity, side: THREE.DoubleSide,
        depthWrite: false, toneMapped: false
      }),
      key: layer.key
    };
  });
}

function makeRingLayerGeometry(inner, outer, segments) {
  const positions = new Float32Array(segments * 2 * 3);
  const normals = new Float32Array(segments * 2 * 3);
  const uvs = new Float32Array(segments * 2 * 2);
  const indices = [];
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * TAU;
    const ca = Math.cos(a), sa = Math.sin(a);
    for (let j = 0; j < 2; j++) {
      const r = j === 0 ? inner : outer;
      const vi = i * 2 + j;
      positions[vi * 3] = ca * r; positions[vi * 3 + 1] = 0; positions[vi * 3 + 2] = sa * r;
      normals[vi * 3] = 0; normals[vi * 3 + 1] = 1; normals[vi * 3 + 2] = 0;
      uvs[vi * 2] = j; uvs[vi * 2 + 1] = 0.5;
    }
  }
  for (let i = 0; i < segments; i++) {
    const a0 = i * 2, a1 = a0 + 1;
    const b0 = ((i + 1) % segments) * 2, b1 = b0 + 1;
    indices.push(a0, b0, a1, a1, b0, b1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  return geo;
}

/* -------------------------------------------------------------------------
   Galaxy background & sun glow textures
   ------------------------------------------------------------------------- */
function drawBlob(ctx, cx, cy, rx, ry, color, alpha) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, 'rgba(' + color[0] + ',' + color[1] + ',' + color[2] + ',' + alpha.toFixed(3) + ')');
  g.addColorStop(0.5, 'rgba(' + color[0] + ',' + color[1] + ',' + color[2] + ',' + (alpha * 0.42).toFixed(3) + ')');
  g.addColorStop(1, 'rgba(' + color[0] + ',' + color[1] + ',' + color[2] + ',0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawStarDot(ctx, cx, cy, r, color, alpha) {
  ctx.fillStyle = 'rgba(' + color[0] + ',' + color[1] + ',' + color[2] + ',' + clamp(alpha, 0, 1).toFixed(3) + ')';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  ctx.fill();
}

function drawSparkle(ctx, cx, cy, size, color, alpha) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createLinearGradient(cx - size, cy, cx + size, cy);
  g.addColorStop(0, 'rgba(' + color[0] + ',' + color[1] + ',' + color[2] + ',0)');
  g.addColorStop(0.5, 'rgba(' + color[0] + ',' + color[1] + ',' + color[2] + ',' + clamp(alpha, 0, 1).toFixed(3) + ')');
  g.addColorStop(1, 'rgba(' + color[0] + ',' + color[1] + ',' + color[2] + ',0)');
  ctx.fillStyle = g;
  ctx.fillRect(cx - size, cy - 0.55, size * 2, 1.1);
  ctx.fillRect(cx - 0.55, cy - size * 0.72, 1.1, size * 1.44);
  ctx.restore();
}

const GALAXY_CORE_U = 0.72;
function galaxyBandCenter(u) {
  return 0.5 + 0.085 * Math.sin(u * TAU + 0.6) + 0.028 * Math.sin(u * TAU * 2 + 1.8) + 0.012 * Math.sin(u * TAU * 3 + 0.4);
}
function galaxyCoreBoost(u) {
  const d = wrapUnitDelta(u - GALAXY_CORE_U);
  return Math.exp(-(d * d) / (0.22 * 0.22));
}
function galaxyBandWidth(u) {
  return 0.050 + 0.072 * galaxyCoreBoost(u);
}

function createGalaxyTexture() {
  const W = 2048, H = 1024;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#01020a');
  bg.addColorStop(0.25, '#02050f');
  bg.addColorStop(0.5, '#061124');
  bg.addColorStop(0.75, '#02050f');
  bg.addColorStop(1, '#01020a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const rng = createRNG(202412);
  const coreU = GALAXY_CORE_U;

  // 1) Ambient off-band nebula haze
  ctx.globalCompositeOperation = 'lighter';
  const hazeCols = [[34, 50, 138], [72, 40, 136], [22, 76, 112], [104, 52, 132], [26, 58, 165], [48, 84, 170]];
  for (let i = 0; i < 64; i++) {
    const u = rng();
    const cx = u * W, cy = rng() * H;
    const rx = (0.06 + rng() * 0.17) * W, ry = rx * (0.35 + rng() * 0.5);
    const col = hazeCols[(rng() * hazeCols.length) | 0];
    const a = 0.026 + rng() * 0.05;
    drawBlob(ctx, cx, cy, rx, ry, col, a);
    if (cx < rx * 2) drawBlob(ctx, cx + W, cy, rx, ry, col, a);
    if (cx > W - rx * 2) drawBlob(ctx, cx - W, cy, rx, ry, col, a);
  }

  // 2) Main galactic band — layered soft glow clouds
  for (let i = 0; i < 640; i++) {
    const u = rng();
    const boost = galaxyCoreBoost(u);
    const width = galaxyBandWidth(u);
    const spread = rng() < 0.2 ? 0.92 : 0.42;
    const g1 = gaussian(rng) * spread;
    const cx = u * W, cy = (galaxyBandCenter(u) + g1 * width) * H;
    const rad = (0.024 + Math.pow(rng(), 1.35) * 0.08) * H * (0.72 + boost * 0.55);
    const off = Math.abs(g1);
    let col, alpha;
    if (off < 0.26 && boost > 0.22) {
      col = [255, 196 + Math.floor(rng() * 30), 146 + Math.floor(rng() * 42)];
      alpha = (0.032 + rng() * 0.04) * (0.4 + boost * 0.8);
    } else if (off < 0.5) {
      const pick = rng();
      if (pick < 0.42) col = [84, 132, 255];
      else if (pick < 0.7) col = [142, 106, 240];
      else if (pick < 0.88) col = [58, 184, 220];
      else col = [255, 170, 150];
      alpha = 0.027 + rng() * 0.034;
    } else {
      col = rng() < 0.5 ? [62, 94, 200] : [104, 80, 190];
      alpha = 0.016 + rng() * 0.022;
    }
    const rx = rad * 1.7, ry = rad * 0.8;
    drawBlob(ctx, cx, cy, rx, ry, col, alpha);
    if (cx < rx * 1.4) drawBlob(ctx, cx + W, cy, rx, ry, col, alpha);
    if (cx > W - rx * 1.4) drawBlob(ctx, cx - W, cy, rx, ry, col, alpha);
  }

  // 3) Dark dust lanes
  ctx.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 170; i++) {
    const u = rng();
    const boost = galaxyCoreBoost(u);
    const width = galaxyBandWidth(u);
    const yy = galaxyBandCenter(u) + (gaussian(rng) * 0.15 + 0.11 * Math.sin(u * TAU * 3 + 1.3)) * width;
    const cx = u * W, cy = yy * H;
    const rad = (0.022 + Math.pow(rng(), 1.5) * 0.06) * H * (0.78 + 0.4 * boost);
    const alpha = 0.08 + rng() * 0.15;
    const rx = rad * 2.2, ry = rad * 0.55;
    drawBlob(ctx, cx, cy, rx, ry, [3, 5, 14], alpha);
    if (cx < rx * 1.4) drawBlob(ctx, cx + W, cy, rx, ry, [3, 5, 14], alpha);
    if (cx > W - rx * 1.4) drawBlob(ctx, cx - W, cy, rx, ry, [3, 5, 14], alpha);
  }

  // 4) Bright galactic core clumps
  ctx.globalCompositeOperation = 'lighter';
  const coreCols = [[255, 224, 176], [255, 188, 132], [255, 242, 218], [164, 194, 255], [255, 166, 196], [255, 208, 150]];
  for (let i = 0; i < 300; i++) {
    const uu = coreU + gaussian(rng) * 0.115;
    const u = ((uu % 1) + 1) % 1;
    const width = galaxyBandWidth(u) * 0.62;
    const yy = galaxyBandCenter(u) + gaussian(rng) * 0.32 * width;
    const cx = u * W, cy = yy * H;
    const rad = (0.008 + Math.pow(rng(), 2.0) * 0.036) * H;
    const col = coreCols[(rng() * coreCols.length) | 0];
    const a = 0.032 + rng() * 0.042;
    const rx = rad * 1.7, ry = rad * 0.85;
    drawBlob(ctx, cx, cy, rx, ry, col, a);
    if (cx < rx * 1.5) drawBlob(ctx, cx + W, cy, rx, ry, col, a);
    if (cx > W - rx * 1.5) drawBlob(ctx, cx - W, cy, rx, ry, col, a);
  }

  // 5) Soft unresolved star-dust mottling (crisp stars are rendered by the 3D shader layer)
  const dustCols = [[255, 250, 240], [190, 216, 255], [255, 228, 184], [170, 200, 255], [255, 208, 160]];
  for (let i = 0; i < 2300; i++) {
    const u = rng();
    const width = galaxyBandWidth(u);
    const yy = galaxyBandCenter(u) + gaussian(rng) * width * 0.5;
    if (yy < 0.01 || yy > 0.99) continue;
    const cx = u * W, cy = yy * H;
    const r = 0.35 + Math.pow(rng(), 1.6) * 0.75;
    const col = dustCols[(rng() * dustCols.length) | 0];
    const a = 0.14 + rng() * 0.32;
    drawStarDot(ctx, cx, cy, r, col, a);
    if (cx < 3) drawStarDot(ctx, cx + W, cy, r, col, a);
    else if (cx > W - 3) drawStarDot(ctx, cx - W, cy, r, col, a);
  }
  for (let i = 0; i < 1400; i++) {
    const cx = rng() * W, cy = rng() * H;
    const r = 0.3 + rng() * 0.55;
    const col = dustCols[(rng() * dustCols.length) | 0];
    drawStarDot(ctx, cx, cy, r, col, 0.10 + rng() * 0.28);
  }

  // 6) Smooth away canvas gradient dithering before upload so the nebula stays silky at full-screen scale
  const temp = document.createElement('canvas');
  temp.width = W; temp.height = H;
  temp.getContext('2d').drawImage(c, 0, 0);
  const blurred = document.createElement('canvas');
  blurred.width = W; blurred.height = H;
  const bctx = blurred.getContext('2d');
  if ('filter' in bctx) {
    bctx.filter = 'blur(3px)';
    bctx.drawImage(temp, 0, 0);
    bctx.filter = 'none';
  } else {
    bctx.drawImage(temp, 0, 0);
  }
  const small = document.createElement('canvas');
  small.width = 512; small.height = 256;
  const sctx = small.getContext('2d');
  sctx.imageSmoothingEnabled = true;
  sctx.imageSmoothingQuality = 'high';
  sctx.drawImage(blurred, 0, 0, 512, 256);
  const out = document.createElement('canvas');
  out.width = W; out.height = H;
  const octx = out.getContext('2d');
  octx.imageSmoothingEnabled = true;
  octx.imageSmoothingQuality = 'high';
  octx.drawImage(small, 0, 0, W, H);
  return makeTexture(out, { wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, aniso: 1, noMipmaps: true });
}

function createHaloTexture() {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(255,246,222,0.95)');
  g.addColorStop(0.12, 'rgba(255,218,140,0.62)');
  g.addColorStop(0.28, 'rgba(255,164,72,0.30)');
  g.addColorStop(0.50, 'rgba(255,112,36,0.11)');
  g.addColorStop(0.76, 'rgba(255,80,24,0.03)');
  g.addColorStop(1, 'rgba(255,70,20,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  return makeTexture(c, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, aniso: 2 });
}

function createCoronaTexture() {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const ctx = c.getContext('2d');
  const cx = S / 2, cy = S / 2;
  ctx.globalCompositeOperation = 'lighter';

  let g = ctx.createRadialGradient(cx, cy, 0, cx, cy, cx);
  g.addColorStop(0, 'rgba(255,244,214,0.95)');
  g.addColorStop(0.12, 'rgba(255,214,130,0.72)');
  g.addColorStop(0.26, 'rgba(255,156,66,0.34)');
  g.addColorStop(0.5, 'rgba(255,110,36,0.10)');
  g.addColorStop(1, 'rgba(255,80,20,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);

  const rng = createRNG(411);
  const rays = 88;
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * TAU + (rng() - 0.5) * 0.085;
    const inner = S * 0.105;
    const len = S * (0.16 + Math.pow(rng(), 1.55) * 0.34);
    const halfW = S * (0.007 + rng() * 0.022);
    const sx = cx + Math.cos(a) * inner, sy = cy + Math.sin(a) * inner;
    const ex = sx + Math.cos(a) * len, ey = sy + Math.sin(a) * len;
    const grad = ctx.createLinearGradient(sx, sy, ex, ey);
    const alpha = 0.09 + rng() * 0.18;
    grad.addColorStop(0, 'rgba(255,228,162,' + alpha.toFixed(3) + ')');
    grad.addColorStop(0.45, 'rgba(255,160,74,' + (alpha * 0.45).toFixed(3) + ')');
    grad.addColorStop(1, 'rgba(255,110,30,0)');
    ctx.fillStyle = grad;
    const nx = -Math.sin(a), ny = Math.cos(a);
    ctx.beginPath();
    ctx.moveTo(sx + nx * halfW, sy + ny * halfW);
    ctx.lineTo(ex, ey);
    ctx.lineTo(sx - nx * halfW, sy - ny * halfW);
    ctx.closePath();
    ctx.fill();
  }
  for (let i = 0; i < 10; i++) {
    const a = rng() * TAU;
    const inner = S * 0.11;
    const len = S * (0.32 + rng() * 0.12);
    const halfW = S * 0.006;
    const sx = cx + Math.cos(a) * inner, sy = cy + Math.sin(a) * inner;
    const ex = sx + Math.cos(a) * len, ey = sy + Math.sin(a) * len;
    const grad = ctx.createLinearGradient(sx, sy, ex, ey);
    grad.addColorStop(0, 'rgba(255,232,176,0.16)');
    grad.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = grad;
    const nx = -Math.sin(a), ny = Math.cos(a);
    ctx.beginPath();
    ctx.moveTo(sx + nx * halfW, sy + ny * halfW);
    ctx.lineTo(ex, ey);
    ctx.lineTo(sx - nx * halfW, sy - ny * halfW);
    ctx.closePath();
    ctx.fill();
  }
  return makeTexture(c, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, aniso: 2 });
}
