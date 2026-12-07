export const stages = [
  {
    name: '松林晨雾', english: 'PINE RIDGE', surface: '林间碎石', condition: '干燥', locale: '北境林道',
    length: 1320, half: 4.7, grip: 1, drag: 0.89, seed: 17,
    sky: '#5486ad', fog: '#bdcbd0', light: '#fff0cb', sun: [-0.50, 0.48, 0.62],
    dirt: '#8d765b', ground: '#414b32', second: '#71705a', rock: '#71746b', foliage: '#485c38', dust: '#bd9e73',
    bends: [0, -8, -40, -32, 12, 56, 44, 4, -50, -56, -15, 35, 60, 18, -20, 3],
    rise: 0.013, hill: 5.9, trees: 1, roughness: 1
  },
  {
    name: '赤岩峡谷', english: 'RED MESA', surface: '松散砂土', condition: '扬尘', locale: '赤色荒原',
    length: 1510, half: 5.0, grip: 0.80, drag: 0.82, seed: 47,
    sky: '#6f95bb', fog: '#d9b59a', light: '#ffc790', sun: [-0.79, 0.36, 0.27],
    dirt: '#ad7750', ground: '#8c583c', second: '#aa7352', rock: '#a4684a', foliage: '#8c8058', dust: '#dba46d',
    bends: [0, 2, 40, 68, 20, -19, -38, -14, 35, 70, 44, 12, -55, -68, -30, 12, 32],
    rise: -0.006, hill: 7.8, trees: 0, roughness: 1.24
  },
  {
    name: '高山雪线', english: 'ALPINE LINE', surface: '压实积雪', condition: '低附着', locale: '高山垭口',
    length: 1150, half: 4.25, grip: 0.57, drag: 0.76, seed: 89,
    sky: '#6886ad', fog: '#c1ccde', light: '#e2eeff', sun: [0.58, 0.49, 0.48],
    dirt: '#b4bdc3', ground: '#cbd5da', second: '#7f8990', rock: '#6c747c', foliage: '#435450', dust: '#eef5ff',
    bends: [0, 9, 50, 30, -29, -55, -30, 24, 55, 55, -8, -40, -18, 14, 4],
    rise: 0.039, hill: 6.1, trees: 0.46, roughness: 1.12
  }
];

export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export const mix = (a, b, fraction) => a + (b - a) * fraction;
export const ease = (start, end, value) => {
  const t = clamp((value - start) / (end - start), 0, 1);
  return t * t * (3 - 2 * t);
};

export function randomGenerator(seed) {
  return () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function makeStage(index) {
  const stage = stages[index];
  const { bends, length, seed, half } = stage;
  function center(z) {
    const step = clamp(z / length, 0, 1) * (bends.length - 1);
    const i = Math.min(bends.length - 2, Math.floor(step));
    const t = step - i;
    const p0 = bends[Math.max(0, i - 1)];
    const p1 = bends[i];
    const p2 = bends[i + 1];
    const p3 = bends[Math.min(i + 2, bends.length - 1)];
    return p1 + 0.5 * t * ((p2 - p0) + t * (2*p0 - 5*p1 + 4*p2 - p3 + t * (3*p1 - p0 - 3*p2 + p3)));
  }
  function slope(z) { return (center(z + 0.5) - center(z - 0.5)); }
  function width(z) { return half * Math.hypot(1, slope(z)); }
  function altitude(z) {
    return stage.rise * z + Math.sin(z * 0.013) * stage.hill + 1.8 * Math.sin(z * 0.037 + 0.6) + 0.46 * Math.sin(z * 0.084);
  }
  function height(x, z) {
    const lateral = x - center(z);
    const away = Math.abs(lateral);
    const road = width(z);
    const bed = altitude(z) - 0.09 * Math.min(3, (lateral / road) ** 2) + 0.04 * Math.sin(z * 1.4 + lateral * 2);
    const base = 2.4 * Math.sin(x * 0.058 + z * 0.031) * Math.cos(z * 0.015 - x * 0.035) + 1.1 * Math.cos(x * 0.19 - z * 0.16);
    const ridges = Math.max(0, Math.sin(x * 0.012 + z * 0.018 + seed)) ** 1.5;
    const macro = Math.sin(x * 0.014 - z * 0.009) * 0.5 + Math.cos(z * 0.016 + x * 0.024) * 0.5;
    const relief = index === 1
      ? 31 * ease(0.35, 0.68, ridges) + 9 * macro
      : (index === 2 ? 57 : 27) * ridges + (index === 2 ? 20 : 9) * macro;
    return bed + ease(road * 0.93, 19, away) * base + ease(13, 170, away) * relief + ease(road, road + 4, away) * -0.22;
  }
  const gates = Array.from({length: 6}, (_, i) => length * (i + 1) / 6);
  const distanceAt = [0];
  for (let z = 1; z <= length; z++) {
    distanceAt.push(distanceAt[z - 1] + Math.hypot(1, center(z) - center(z - 1), altitude(z) - altitude(z - 1)));
  }
  const distance = distanceAt[length];
  function pace(z) {
    let best = 0;
    let at = z + 28;
    for (let ahead = 16; ahead < 95; ahead += 5) {
      const s = z + ahead;
      const curve = (Math.atan(slope(s + 12)) - Math.atan(slope(s - 12)));
      if (Math.abs(curve) > Math.abs(best)) { best = curve; at = s; }
    }
    if (length - z < 105) return { icon: '⚑', label: '终点', meters: Math.round((length-z) / 10) * 10 };
    if (Math.abs(best) < 0.10) return { icon: '↑', label: '直行', meters: 0 };
    const left = best > 0;
    const grade = Math.abs(best) > 0.41 ? 2 : Math.abs(best) > 0.26 ? 3 : Math.abs(best) > 0.17 ? 4 : 5;
    return { icon: left ? '↰' : '↱', label: `${left ? '左' : '右'} ${grade}`, meters: Math.round((at-z) / 10) * 10 };
  }
  return { ...stage, index, center, slope, width, altitude, height, gates, distance, distanceAt, pace };
}
