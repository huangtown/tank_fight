import { TAU, paint, polygon, bevel, circle, ring, rgba, drawCornerMarks, bloom } from './paint.mjs';

// Decks are lit once per map. Keep navigation surfaces quieter than weapons and targets.
const DECKS = {
  small:  { plates: ['#201b24', '#231e26', '#241e28'], edge: '#53404a', bus: '#ff6729', lamp: '#ffae36', wash: '#c51c47', id: '01' },
  medium: { plates: ['#10182b', '#111c30', '#151e35'], edge: '#2a3d55', bus: '#00deff', lamp: '#88f6ff', wash: '#772bfe', id: '02' },
  large:  { plates: ['#0d2028', '#10242c', '#10212e'], edge: '#24404e', bus: '#00f6c1', lamp: '#89ffdf', wash: '#116afd', id: '03' },
};
const DARK = '#040910';

function line(ctx, color, width, ...coords) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(coords[0], coords[1]);
  for (let i = 2; i < coords.length; i += 2) ctx.lineTo(coords[i], coords[i + 1]);
  ctx.stroke();
}

function deck(ctx, w, h, style) {
  paint(ctx, 0, 0, w, h, DARK);
  for (let y = 0; y < h; y += 64) {
    for (let x = 0; x < w; x += 64) {
      const col = x / 64;
      const row = y / 64;
      const variant = (col * 17 + row * 31 + (col ^ row) * 7) % 23;
      ctx.save();
      ctx.translate(x + 32, y + 32);
      bevel(ctx, 0, 0, 31.4, 31.4, 5, style.plates[variant % 3]);
      line(ctx, style.edge, .85, -31, -19, -31, -26, -26, -31, 26, -31, 31, -26);
      line(ctx, '#050914a8', 1, -30, 25, -25, 30, 26, 30, 30, 26);
      for (const dir of [-1, 1]) {
        paint(ctx, dir * 26 - 1, -26, 2, 1.5, DARK);
        paint(ctx, dir * 26 - 1, 25, 2, 1.5, DARK);
      }
      if (variant % 5 === 0) {
        bevel(ctx, 0, 19, 17, 5.5, 3, '#0509119c');
        for (let i = -12; i <= 12; i += 4) line(ctx, style.edge, 1.3, i + 2, 16, i - 1, 22);
        paint(ctx, -13, 24, 21, .5, style.edge);
      } else if (variant === 4 || variant === 11) {
        ctx.fillStyle = '#b4dcff1c';
        ctx.font = '900 24px "Bahnschrift", sans-serif';
        ctx.fillText(style.id, -15, 8);
        paint(ctx, -13, 12, 24, 1.5, '#a8bed528');
        paint(ctx, 14, 12, 3, 1.5, '#a8bed528');
      } else if (variant % 3 === 0) {
        line(ctx, style.edge, .8, -24, 30, -24, 17, -16, 9, -16, -12, -8, -20, 3, -20);
        line(ctx, style.edge, .8, -28, 30, -28, 16, -20, 8, -20, -8);
        paint(ctx, 2, -21, 3, 2, rgba(style.lamp, .32));
        paint(ctx, -21, -11, 2, 3, style.edge);
      } else {
        paint(ctx, -19, -26, 12, 1, style.edge);
        paint(ctx, -19, -23, 7, .7, style.edge);
        paint(ctx, 14, 25, 6, 1, '#00000066');
      }
      ctx.restore();
    }
  }

  // Inlaid power trunks, sector guide marks and an etched turbine at the map axis.
  ctx.save();
  ctx.translate(w / 2, h / 2);
  for (let i = 0; i < 4; i++) {
    const reach = i % 2 ? h / 2 : w / 2;
    const bend = Math.floor(reach / 120) * 34;
    for (const offset of [-4, 1, 4]) {
      const route = [80, offset, bend, offset, bend + 33, offset - 33, reach, offset - 33];
      line(ctx, '#050815a6', 2.5, ...route);
      line(ctx, rgba(style.bus, offset === 1 ? .35 : .14), .85, ...route);
    }
    for (let k = 98; k < reach - 12; k += 18) paint(ctx, k, 19, k % 5 === 0 ? 8 : 3, 1, '#9ccfe548');
    ctx.rotate(TAU / 4);
  }
  ring(ctx, 85, rgba(style.lamp, .13), 1.2);
  ring(ctx, 80, rgba(style.lamp, .16), 6, [1.1, 6]);
  ring(ctx, 73, '#03071299', 3);
  ring(ctx, 70, rgba(style.bus, .16), 1.5, [24, 7]);
  ctx.restore();
  bloom(ctx, w * .6, h, w * .57, style.wash, .24);
  bloom(ctx, w * .16, 0, w * .43, style.bus, .12);
  bloom(ctx, w, h * .38, w * .35, style.bus, .08);
}

function wall(ctx, { x, y, w, h }, style, index) {
  const vertical = h > w;
  const length = Math.max(w, h);
  const lamp = index % 4 === 1 ? '#ff5037' : style.bus;
  ctx.save();
  ctx.translate(vertical ? x + w : x, y);
  if (vertical) ctx.rotate(Math.PI / 2);
  const shadow = ctx.createLinearGradient(0, 3, 0, 13);
  shadow.addColorStop(0, '#02030bd9');
  shadow.addColorStop(1, '#00000000');
  paint(ctx, 0, 3, length, 10, shadow);
  paint(ctx, 0, -.5, length, 6.5, DARK);
  const blocks = Math.round(length / 32);
  const size = length / blocks;
  for (let i = 0; i < blocks; i++) {
    const px = i * size;
    const end = px + size;
    const left = px + 2;
    paint(ctx, px + .6, .2, size - 1, 4.7, '#456079');
    paint(ctx, px + .6, .2, size - 1, .9, '#bcd0df');
    paint(ctx, px + 1, 3.2, size - 2, 1.9, '#1b293e');
    polygon(ctx, [[left, 1], [end - 3, 1], [end - 6, 3.3], [left + 1, 3.3]], '#788b9f');
    paint(ctx, end - 4, .4, 2.4, 4.1, '#122035');
    paint(ctx, end - 3.7, .7, 1, 1, '#e1efff');
    if ((index + i) % 3 === 0) {
      for (let k = 0; k < 3; k++) line(ctx, DARK, 2, left + k * 5 + 2, 4, left + k * 5 + 5, 1);
      paint(ctx, end - 10, 2, 4, 1, '#ffc364');
    } else {
      paint(ctx, left, 1, size - 9, 2.5, DARK);
      paint(ctx, left + .5, 1.5, size - 10, 1.4, lamp);
      paint(ctx, left + 1, 1.5, size * .29, .6, '#efffff');
      bloom(ctx, px + size * .44, 2, 15, lamp, .26);
    }
  }
  ctx.restore();
}

function channel(ctx, rect, type) {
  const { x, y, w, h } = rect;
  const ice = type === 'ice';
  const mud = type === 'mud';
  const color = ice ? '#a6eeff' : mud ? '#ee8042' : '#1adcff';
  ctx.save();
  ctx.translate(x, y);
  const fill = ctx.createLinearGradient(0, 0, 0, h);
  fill.addColorStop(0, mud ? '#442424' : ice ? '#39628d' : '#083054');
  fill.addColorStop(.5, mud ? '#713a26' : ice ? '#3d92bf' : '#005478');
  fill.addColorStop(1, mud ? '#351b20' : ice ? '#235785' : '#032d4d');
  paint(ctx, 0, 0, w, h, fill);
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();
  if (ice) {
    for (let t = -h; t < w; t += 28) {
      polygon(ctx, [[t, h], [t + h, 0], [t + h + 18, 0]], '#c7ffff40');
      line(ctx, '#b9fdff99', 1, t + 6, h, t + h + 6, 0);
    }
    line(ctx, '#e7ffff', 1.3, 0, h * .72, w * .24, h * .34, w * .54, h * .68, w * .68, h * .48, w, h * .6);
    line(ctx, '#d7ffffbb', .8, w * .54, h * .68, w * .57, h * .34, w * .75, 0);
  } else if (mud) {
    for (let i = 0; i < 26; i++) {
      const tx = (i * 43.1) % w;
      const ty = (i * 11.6) % h;
      bevel(ctx, tx, ty, 3 + i % 7, 2.4, 2, i % 2 ? '#351921aa' : '#a3592f88');
      paint(ctx, tx - 3, ty - 2, 5, .7, '#ef9d4b8c');
    }
    for (let i = 2; i < w + h; i += 6) {
      for (const d of [0, 12]) line(ctx, '#100f1c99', 3, i - h, d + h - i * .36, i - h + 3, d + h - i * .36 + 5);
    }
  } else {
    for (let t = 4; t < h; t += 5) {
      line(ctx, '#42d8fa39', .8, 0, t, w, t);
      for (let i = (t * 13) % 37; i < w; i += 42) paint(ctx, i, t, 14, 1, '#7cefff61');
    }
  }
  paint(ctx, 0, 0, w, 1.5, color);
  paint(ctx, 0, h - 2, w, 1, rgba(color, .55));
  drawCornerMarks(ctx, w / 2, h / 2, w / 2 - 1.5, h / 2 - 1.5, 8, color, 2);
  ctx.restore();
}

function hazard(ctx, rect, hot) {
  const { x, y, w, h } = rect;
  const r = Math.min(w, h) * .4;
  const lamp = hot ? '#ff4513' : '#9dff00';
  const core = hot ? '#ffe54e' : '#efffa7';
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  bloom(ctx, 0, 0, w, lamp, .36);
  paint(ctx, -w / 2, -h / 2, w, h, hot ? '#651723' : '#335411');
  bevel(ctx, 0, 0, w / 2 - 1, h / 2 - 1, 7, DARK);
  drawCornerMarks(ctx, 0, 0, w / 2 - .8, h / 2 - .8, 8, lamp, 1.6);
  for (const sign of [-1, 1]) {
    const side = sign * (w / 2 - 6);
    for (let pos = -12; pos < 15; pos += 6) line(ctx, lamp, 2.2, side - 2, pos + 2, side + 2, pos - 2);
  }
  ring(ctx, r, '#374050', 5);
  ring(ctx, r + 1, lamp, 2, [6, 2]);
  circle(ctx, 0, 0, r - 2, hot ? '#a51e0b' : '#548309');
  bloom(ctx, 0, 0, r + 6, lamp, 1);
  if (hot) {
    for (let i = -2; i <= 2; i++) {
      const half = Math.sqrt((r - 3) ** 2 - (i * 5) ** 2);
      paint(ctx, i * 5 - 1, -half, 2.5, half * 2, '#4e1411');
      paint(ctx, i * 5, -half, 1, half * 2, '#ff982b');
    }
  } else {
    for (let i = 0; i < 3; i++) {
      ctx.rotate(TAU / 3);
      circle(ctx, 0, -r * .48, r * .38, '#1f3907');
      circle(ctx, 0, -r * .58, r * .26, lamp);
    }
    circle(ctx, 0, 0, 3, core);
  }
  ctx.restore();
}

function conveyor(ctx, zone, wind) {
  const { x, y, w, h } = zone;
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  paint(ctx, -w / 2, -h / 2, w, h, wind ? '#06467775' : DARK);
  ctx.beginPath();
  ctx.rect(-w / 2, -h / 2, w, h);
  ctx.clip();
  if (wind) {
    drawCornerMarks(ctx, 0, 0, w / 2 - 1, h / 2 - 1, 10, '#4abffe', 2);
    ctx.rotate(Math.atan2(zone.vy, zone.vx));
    for (let i = -1; i < 2; i++) {
      const t = i * 16;
      polygon(ctx, [[t - 9, -12], [t, -12], [t + 10, 0], [t, 12], [t - 9, 12], [t + 1, 0]], '#309bffbb');
      line(ctx, '#c1f3ff', 1.3, t, -12, t + 10, 0, t, 12);
    }
  } else {
    if (w < h) ctx.rotate(TAU / 4);
    const length = Math.max(w, h);
    const depth = Math.min(w, h);
    for (let t = -length / 2 - depth; t < length / 2; t += 12) {
      line(ctx, '#f5ae23', 5.5, t, depth / 2, t + depth * .64, -depth / 2);
    }
    for (const side of [-1, 1]) paint(ctx, -length / 2, side * (depth / 2 - 2), length, 1, '#fff3bbbc');
    paint(ctx, -length / 2, 2, length, 4, '#37180da8');
  }
  ctx.restore();
}

// Cache just the occluding foliage patches, not a second map-sized transparent surface.
function canopy(document, { x, y, w, h }, scale) {
  const tile = document.createElement('canvas');
  tile.width = Math.ceil(w * scale);
  tile.height = Math.ceil(h * scale);
  const ctx = tile.getContext('2d');
  ctx.scale(scale, scale);
  paint(ctx, 0, 0, w, h, '#062625');
  for (let row = 2; row < h + 4; row += 7) {
    for (let col = row % 2 ? 0 : 5; col < w + 5; col += 10) {
      const i = (col * 31 + row * 17) % 11;
      polygon(ctx, [[col - 5, row], [col, row - 4], [col + 5, row - 1], [col + 1, row + 4]],
        i < 4 ? '#0d5943' : i < 8 ? '#103c38' : '#167955');
      polygon(ctx, [[col - 5, row], [col, row - 4], [col + 1, row + 4]], i < 5 ? '#1d8360' : '#195845');
      if (i === 6) line(ctx, '#69fe9c', 1, col - 3, row, col, row - 3, col + 2, row - 2);
    }
  }
  drawCornerMarks(ctx, w / 2, h / 2, w / 2 - 1, h / 2 - 1, 8, '#5eeca3', 1.5);
  return { tile, x, y, w, h };
}

const GATES = ['#00edff', '#ff35c1'];
export function drawArena(ctx, game, scale) {
  const { width, height, obstacles, terrain, mapId } = game;
  const style = DECKS[mapId] ?? DECKS.medium;
  deck(ctx, width, height, style);
  for (const type of ['water', 'mud', 'ice']) for (const rect of terrain[type]) channel(ctx, rect, type);
  for (const rect of terrain.wind) conveyor(ctx, rect, true);
  for (const rect of terrain.speedBumps) conveyor(ctx, rect, false);
  for (const pit of terrain.firePits) hazard(ctx, pit, true);
  for (const pool of terrain.acidPools) hazard(ctx, pool, false);
  const walls = [...obstacles,
    { x: 0, y: 0, w: width, h: 5 }, { x: 0, y: height - 5, w: width, h: 5 },
    { x: 0, y: 0, w: 5, h: height }, { x: width - 5, y: 0, w: 5, h: height },
  ];
  walls.forEach((rect, i) => wall(ctx, rect, style, i));
  for (const { a, b } of game.portals) {
    [a, b].forEach(({ x, y, radius: r }, i) => {
      ctx.save();
      ctx.translate(x, y);
      const color = GATES[i];
      bloom(ctx, 0, 0, r * 2.5, color, .64);
      circle(ctx, 0, 0, r + 5, DARK);
      ring(ctx, r + 3, '#6d839e', 3, [8, 5]);
      ring(ctx, r, color, 2.4);
      ring(ctx, r - 3, rgba(color, .34), 4);
      ctx.restore();
    });
  }
  return terrain.bushes.map(rect => canopy(ctx.canvas.ownerDocument, rect, scale));
}

export function drawTerrainMotion(ctx, game, reducedMotion) {
  const time = reducedMotion ? 0 : game.time;
  for (const { a, b } of game.portals) {
    [a, b].forEach(({ x, y, radius: r }, i) => {
      ctx.save();
      ctx.translate(x, y);
      const color = GATES[i];
      const spin = time * (i ? -1.6 : 1.6);
      ctx.rotate(spin);
      for (let arm = 0; arm < 3; arm++) {
        ctx.rotate(TAU / 3);
        ctx.beginPath();
        ctx.moveTo(1, -2);
        ctx.quadraticCurveTo(r, -r * .7, r * .55, r * .7);
        ctx.quadraticCurveTo(r * .7, -r * .3, 1, -2);
        ctx.fillStyle = color;
        ctx.fill();
        line(ctx, '#e3ffff', 1.7, r - 4, -4, r + 1, 0, r - 4, 4);
      }
      circle(ctx, 0, 0, 3, '#eaffff');
      ctx.restore();
    });
  }
  for (const rect of game.terrain.water) {
    const { x, y, w, h } = rect;
    for (let i = 0; i < 8; i++) {
      const u = x + 5 + (time * (22 + i * 3) + i * 37) % (w - 23);
      const v = y + 7 + (i * 23) % (h - 14);
      line(ctx, '#82fbffac', 1, u, v, u + 5, v - 2, u + 12, v, u + 16, v);
    }
  }
  for (const { x, y, w, h } of game.terrain.ice) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    const u = x - h + (time * 47 + x) % (w + h + 30);
    polygon(ctx, [[u, y + h], [u + h, y], [u + h + 16, y], [u + 16, y + h]], '#edffff32');
    line(ctx, '#ffffffaa', 1, u - 5, y + h, u + h - 5, y);
    ctx.restore();
  }
  for (const { x, y, w, h } of game.terrain.firePits) {
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    bloom(ctx, 0, -3, 31, '#ff5616', .78 + Math.sin(time * 8 + x) * .15);
    for (let i = 0; i < 7; i++) {
      const u = i * 4.5 - 14;
      const base = 5 + (i * 13) % 7;
      const flame = 10 + Math.sin(time * 11 + i * 2.4) * 5 + (3 - Math.abs(i - 3)) * 6;
      const tip = u + Math.sin(time * 7 + i) * 4;
      polygon(ctx, [[u - 5, base], [tip, base - flame], [u + 5, base - 4], [u, base + 3]], '#ff6b0b');
      polygon(ctx, [[u - 3, base], [tip, base - flame * .74], [u + 3, base]], i % 2 ? '#fff98c' : '#ffcc13');
      const age = (time * 1.4 + i * .348) % 1;
      paint(ctx, u, -12 - age * 20, 1.4, 3 - age * 2, '#ffe384');
    }
    ctx.restore();
  }
  for (const { x, y, w, h } of game.terrain.acidPools) {
    for (let i = 0; i < 5; i++) {
      const t = (time * .65 + i * .27) % 1;
      const px = x + w / 2 + Math.sin(i * 3.8) * 13;
      const py = y + h / 2 + Math.cos(i * 4) * 12 - t * 9;
      const size = 1 + Math.sin(t * Math.PI) * 2.2;
      circle(ctx, px, py, size, '#c0ff00');
      circle(ctx, px - .6, py - .6, size * .48, '#fbffe0');
    }
  }
  for (const { x, y, w, h, vx, vy } of game.terrain.wind) {
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    ctx.rotate(Math.atan2(vy, vx));
    const u = (time * 48) % 36 - 21;
    line(ctx, '#c5ffff', 1.7, u, -10, u + 9, 0, u, 10);
    ctx.restore();
  }
}
