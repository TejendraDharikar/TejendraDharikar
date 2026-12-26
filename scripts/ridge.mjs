// Draws the last year of GitHub contributions as a Himalayan ridge.
// Each week is a mountain, and each week with contributions is a light on the slope.
//
//   node scripts/ridge.mjs    writes assets/ridge-night.svg and assets/ridge-dawn.svg
//
// No dependencies and no token: it reads the public contribution calendar.

import { mkdir, writeFile } from "node:fs/promises";

const USER = process.env.GITHUB_USER ?? "TejendraDharikar";
const OUT = new URL("../assets/", import.meta.url);

const W = 1200;
const H = 460;
const BASE = 400; // y of zero contributions
const PEAK = 270; // height in px of the busiest week
const SLOPE = 1.9; // steepness of each mountain
const LEFT = 225; // the chautari sits left of this, clear of the data
const RIGHT = 1060;

const THEMES = {
  night: {
    sky: ["#070b1a", "#14214a", "#3b3f7a"],
    orb: "#f4f1de", orbGlow: "#c7d2fe", orbY: 92,
    far: "#2a3266", mid: "#1f2751", rock: ["#6878bd", "#2c376e"], shade: "#0a0e22",
    snow: "#e8eefc", ground: "#060916", groundText: "#8b97c2",
    text: "#eef2ff", light: "#ffc857", rope: "#aab4d8", stars: true,
  },
  dawn: {
    sky: ["#8ec5e8", "#fbd9b5", "#fff1dc"],
    orb: "#fff6d6", orbGlow: "#ffd27a", orbY: 170,
    far: "#c3b9d3", mid: "#9a95ba", rock: ["#6f739f", "#454b78"], shade: "#3a3f69",
    snow: "#ffffff", ground: "#28304f", groundText: "#c5cbe6",
    text: "#28304f", light: "#ffd166", rope: "#5b5f80", stars: false,
  },
};

// Order used on real prayer flags: sky, air, fire, water, earth.
const FLAGS = ["#2f6fdb", "#f5f5f0", "#d8343f", "#2f9e5b", "#f2c230"];

const n = (x) => Number(x.toFixed(1));
const path = (pts) => pts.map(([x, y], i) => `${i ? "L" : "M"}${n(x)} ${n(y)}`).join("");

// Seeded, so the picture only changes when the data does.
function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function fetchWeeks() {
  const res = await fetch(`https://github.com/users/${USER}/contributions`, {
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
  const html = await res.text();

  const dates = new Map();
  for (const [, date, id] of html.matchAll(/data-date="([\d-]+)" id="([^"]+)"/g)) dates.set(id, date);

  const weeks = new Map();
  let days = 0;
  for (const [, id, label] of html.matchAll(/<tool-tip[^>]*? for="([^"]+)"[^>]*>([^<]*)</g)) {
    if (!dates.has(id)) continue;
    const day = new Date(`${dates.get(id)}T00:00:00Z`);
    day.setUTCDate(day.getUTCDate() - day.getUTCDay());
    const start = day.toISOString().slice(0, 10);
    const count = Number(label.match(/^[\d,]+/)?.[0].replaceAll(",", "") ?? 0);
    weeks.set(start, (weeks.get(start) ?? 0) + count);
    days++;
  }
  // Fail rather than publish a flat ridge if GitHub changes its markup.
  if (days < 350) throw new Error(`Expected a year of days, parsed ${days}`);
  return [...weeks].sort(([a], [b]) => a.localeCompare(b)).map(([start, count]) => ({ start, count }));
}

function layout(weeks) {
  const max = Math.max(...weeks.map((w) => w.count), 1);
  const rand = random(7);
  const points = weeks.map((w, i) => ({
    ...w,
    x: LEFT + (i * (RIGHT - LEFT)) / (weeks.length - 1),
    // Square root keeps small weeks visible next to big ones.
    h: Math.sqrt(w.count / max) * PEAK,
  }));
  const tents = [
    ...points.map((p) => ({ x: p.x, h: p.h, slope: SLOPE })),
    // Low hills so quiet stretches still look like land.
    ...Array.from({ length: 26 }, (_, i) => ({ x: i * 50 + rand() * 30 - 20, h: 26 + rand() * 24, slope: 0.7 })),
  ];
  const height = (x) => Math.max(0, ...tents.map((t) => t.h - Math.abs(x - t.x) * t.slope));

  // Sample evenly, plus the exact position of every week so summits stay sharp.
  const xs = [...new Set([...Array.from({ length: W / 6 + 1 }, (_, i) => i * 6), ...points.map((p) => p.x)])].sort((a, b) => a - b);
  const exact = new Set(points.map((p) => p.x));
  const ridge = xs.map((x) => [x, BASE - height(x) + (exact.has(x) ? 0 : rand() * 5)]);
  const summit = points.reduce((a, b) => (b.count > a.count ? b : a));
  return { points, ridge, summit, height };
}

function backRange(seed, base, amp, step) {
  const rand = random(seed);
  const pts = [[0, base]];
  for (let x = 0, up = true; x <= W + step; x += step * (0.5 + rand() * 0.7), up = !up) {
    pts.push([x, base - (up ? amp * (0.55 + rand() * 0.45) : amp * rand() * 0.4)]);
  }
  return `${path(pts)}L${W + step} ${H}L0 ${H}Z`;
}

// Snow: the part of the ridge above the snow line, with a ragged lower edge.
function snow({ ridge }, line) {
  const rand = random(21);
  const caps = [];
  let run = [];
  for (const p of [...ridge, [W, H]]) {
    if (p[1] < line) run.push(p);
    else if (run.length) {
      if (run.length > 2) {
        const hem = run.slice(1, -1).reverse().map(([x, y], i) => {
          const depth = (line - y) * (i % 2 ? 0.42 : 0.8) + rand() * 6;
          return [x, Math.min(y + depth, line + 6)];
        });
        caps.push(`${path([...run, ...hem])}Z`);
      }
      run = [];
    }
  }
  return caps;
}

// The lee side of every clear summit, which is what makes the ridge read as rock.
function shadows({ points, height }) {
  const rand = random(33);
  return points
    .filter((p) => p.h > 60 && [-14, 0, 14].every((dx) => height(p.x + dx) <= p.h + 0.01))
    .map((p) => {
      const y = BASE - p.h;
      const right = [];
      for (let x = p.x; x < W && height(x) > 24 && x < p.x + p.h / SLOPE; x += 6) right.push([x, BASE - height(x) + 3]);
      const spine = [];
      for (let k = 1; k <= 7; k++) spine.push([p.x + (k % 2 ? 9 : -5) * (0.5 + rand()) + k * 1.5, y + (p.h * k) / 7]);
      return `${path([[p.x, y], ...right, [p.x + p.h / SLOPE, BASE], ...spine.reverse()])}Z`;
    });
}

function prayerFlags(from, to, sag, count) {
  const at = (t) => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t + sag * 4 * t * (1 - t)];
  const rope = path(Array.from({ length: 41 }, (_, i) => at(i / 40)));
  const flags = Array.from({ length: count }, (_, i) => {
    const [x, y] = at((i + 0.7) / (count + 0.4));
    const [x2, y2] = at((i + 0.8) / (count + 0.4));
    const tilt = (Math.atan2(y2 - y, x2 - x) * 180) / Math.PI;
    return `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(tilt * 0.45)})"><path class="flag" style="animation-delay:-${n((i * 0.23) % 3)}s" d="M-7 0H7V17L3.500 15.500L0 17.500L-3.500 15.500L-7 17Z" fill="${FLAGS[i % 5]}"/></g>`;
  }).join("");
  return { rope, flags };
}

// A chautari: the stone rest platform under a pipal tree on Nepali trails.
function chautari(t, x, y) {
  const leaves = [[-44, -96, 32], [-14, -120, 38], [24, -112, 36], [50, -88, 28], [4, -88, 40], [-62, -76, 20]];
  return `<g transform="translate(${x} ${y})" fill="${t.ground}">
    <path d="M-7 0C-4 -30 -10 -48 -22 -72L-14 -76C-6 -62 -2 -54 0 -46C4 -58 12 -68 24 -80L31 -75C16 -56 8 -36 10 0Z"/>
    ${leaves.map(([cx, cy, r]) => `<circle cx="${cx}" cy="${cy}" r="${r}"/>`).join("")}
    <path d="M-66 0H84V9H92V30H-74V9H-66Z"/>
    <g transform="translate(48 0) scale(1.35)">
      <circle class="glow" cx="15" cy="-14" r="19" fill="${t.light}" opacity=".3"/>
      <circle cx="0" cy="-30" r="6.500"/>
      <path d="M-7 0C-8 -12 -7 -23 0 -23C6 -23 7 -16 7 -11L16 -9V-5L4 -6L5 -4H20V0Z"/>
      <path class="glow" d="M17 -5L23 -17L25 -16L20 -4Z" fill="${t.light}"/>
    </g>
  </g>`;
}

function render(name, weeks) {
  const t = THEMES[name];
  const land = layout(weeks);
  const { points, ridge, summit } = land;
  const total = weeks.reduce((sum, w) => sum + w.count, 0);
  const ground = `${path(ridge)}L${W} ${H}L0 ${H}Z`;
  const top = [summit.x, BASE - summit.h];
  const pole = [top[0], top[1] - 34];
  const rand = random(99);
  const month = (iso, opts) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", ...opts });
  const plural = (c) => `${c.toLocaleString("en-US")} contribution${c === 1 ? "" : "s"}`;

  const stars = t.stars
    ? Array.from({ length: 110 }, () => {
        const y = rand() ** 1.4 * 270;
        return `<circle class="star" style="animation-delay:-${n(rand() * 6)}s" cx="${n(rand() * W)}" cy="${n(y)}" r="${n(0.6 + rand() * 1.1)}"/>`;
      }).join("")
    : "";

  const lights = points
    .filter((p) => p.count > 0)
    .map((p, i) => `<circle class="light" style="animation-delay:${n(0.4 + i * 0.09)}s" cx="${n(p.x)}" cy="${n(BASE - p.h + 9)}" r="${n(2.2 + (p.h / PEAK) * 2)}"/>`)
    .join("");

  // Label a month at its first week, skipping any that would collide.
  let lastX = -99;
  const months = points
    .filter((p, i) => i === 0 || month(p.start, { month: "short" }) !== month(points[i - 1].start, { month: "short" }))
    .filter((p) => p.x - lastX > 48 && (lastX = p.x))
    .map((p) => `<text x="${n(p.x)}" y="447" text-anchor="middle">${month(p.start, { month: "short" })}</text>`)
    .join("");

  // Hang the long string toward whichever side has more sky.
  const leftward = summit.x > W / 2;
  const long = prayerFlags(leftward ? [-10, 150] : [W + 10, 150], pole, 62, Math.round(Math.abs(pole[0] - (leftward ? 0 : W)) / 24));
  const short = prayerFlags(pole, leftward ? [W + 10, 250] : [-10, 250], 16, Math.max(3, Math.round((leftward ? W - pole[0] : pole[0]) / 24)));
  const textX = leftward ? 48 : W - 48;
  const anchor = leftward ? "start" : "end";
  const orbX = leftward ? 700 : 500;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="t d">
<title id="t">A year of contributions by ${USER}, drawn as a Himalayan ridge</title>
<desc id="d">${plural(total)} in the past year. The highest summit is the week of ${month(summit.start, { month: "long", day: "numeric" })}, with ${summit.count}.</desc>
<defs>
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">${t.sky.map((c, i) => `<stop offset="${[0, 0.55, 0.9][i]}" stop-color="${c}"/>`).join("")}</linearGradient>
<linearGradient id="rock" x1="0" y1="${n(top[1])}" x2="0" y2="${BASE}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${t.rock[0]}"/><stop offset="1" stop-color="${t.rock[1]}"/></linearGradient>
<radialGradient id="halo"><stop offset="0" stop-color="${t.orbGlow}" stop-opacity=".55"/><stop offset="1" stop-color="${t.orbGlow}" stop-opacity="0"/></radialGradient>
<linearGradient id="lee" x1="0" y1="${n(top[1])}" x2="0" y2="${BASE - 15}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${t.shade}" stop-opacity=".6"/><stop offset="1" stop-color="${t.shade}" stop-opacity="0"/></linearGradient>
<clipPath id="land"><path d="${ground}"/></clipPath>
<clipPath id="frame"><rect width="${W}" height="${H}" rx="14"/></clipPath>
</defs>
<style>
text{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,"Liberation Mono",monospace}
.star{fill:#fff;opacity:.75;animation:twinkle 5s ease-in-out infinite}
.light{fill:${t.light};animation:flicker 4s ease-in-out infinite}
.glow{animation:breathe 4s ease-in-out infinite}
.flag{animation:sway 3s ease-in-out infinite}
@keyframes twinkle{50%{opacity:.2}}
@keyframes flicker{50%{opacity:.45}}
@keyframes breathe{50%{opacity:.65}}
@keyframes sway{0%,100%{transform:skewX(-9deg)}50%{transform:skewX(11deg) scaleY(.93)}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}
</style>
<g clip-path="url(#frame)">
<rect width="${W}" height="${H}" fill="url(#sky)"/>
${stars}
<circle cx="${orbX}" cy="${t.orbY}" r="130" fill="url(#halo)"/><circle cx="${orbX}" cy="${t.orbY}" r="25" fill="${t.orb}"/>
<path d="${backRange(5, 345, 150, 88)}" fill="${t.far}" opacity=".55"/>
<path d="${backRange(12, 375, 105, 62)}" fill="${t.mid}" opacity=".75"/>
<path d="${ground}" fill="url(#rock)"/>
${snow(land, BASE - PEAK * 0.5).map((d) => `<path d="${d}" fill="${t.snow}"/>`).join("")}
<g clip-path="url(#land)" fill="url(#lee)">${shadows(land).map((d) => `<path d="${d}"/>`).join("")}</g>
<g>${lights}</g>
<path d="M${n(top[0])} ${n(top[1])}V${n(pole[1])}" stroke="${t.rope}" stroke-width="2.500"/>
<g fill="none" stroke="${t.rope}" stroke-width="1.200"><path d="${long.rope}"/><path d="${short.rope}"/></g>
${long.flags}${short.flags}
<path d="M0 408C140 384 260 398 420 412S760 398 900 410S1110 402 1200 396V${H}H0Z" fill="${t.ground}"/>
${chautari(t, 104, 384)}
<g font-size="15" fill="${t.groundText}">${months}</g>
<g text-anchor="${anchor}" fill="${t.text}"><text x="${textX}" y="56" font-size="25" font-weight="700">${plural(total)} this past year</text><text x="${textX}" y="86" font-size="18" opacity=".85">Summit: ${summit.count} in the week of ${month(summit.start, { month: "short", day: "numeric" })}</text></g>
</g>
</svg>
`;
}

const weeks = await fetchWeeks();
await mkdir(OUT, { recursive: true });
for (const name of Object.keys(THEMES)) await writeFile(new URL(`ridge-${name}.svg`, OUT), render(name, weeks));
console.log(`Drew ${weeks.length} weeks, ${weeks.reduce((s, w) => s + w.count, 0)} contributions`);
