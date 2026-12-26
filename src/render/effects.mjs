import { TAU, paint, polygon, bevel, circle, ring, rgba, bloom, drawCornerMarks } from './paint.mjs';

export const EFFECT_COLORS = {
  repair: '#16ff93', volley: '#ffb800', reflect: '#00eeff', frost: '#20cfff', dash: '#00ffd5',
  muzzle: '#ffbd49', shield: '#198cff', rewind: '#a66aff', mirror: '#d6ffff', shockwave: '#167dff',
  railshot: '#00f0ff', overdrive: '#ff6712', quickload: '#b3ff00', phase: '#32bcff', emp: '#9325ff',
  impact: '#ff9123', explosion: '#ff3816', blast: '#ffbd00', fireHit: '#ff5b16', acidHit: '#baff00', ricochet: '#ffe600',
};
const WHITE = '#faffff';

// These paths use world units. The same simulation instant always produces the same arcs.
function stroke(ctx, color, width) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function star(ctx, x, y, w, h, color) {
  polygon(ctx, [[x-w, y], [x-2, y-2], [x, y-h], [x+2, y-2], [x+w, y], [x+2, y+2], [x, y+h], [x-2, y+2]], color);
}

function discharge(ctx, length, jitter, phase, tint) {
  if (length < 2) return;
  const steps = Math.max(4, Math.min(42, Math.ceil(length / 11)));
  ctx.beginPath();
  ctx.moveTo(0, 0);
  for (let i = 1; i < steps; i++) {
    const x = length * i / steps;
    const y = jitter * (Math.sin(i * 5.57 + phase) * .6 + Math.sin(i * 27.1 - phase) * .59);
    ctx.lineTo(x, y);
    if (i % 7 === 4) {
      ctx.lineTo(x + 11, y * 1.6);
      ctx.lineTo(x + 10, y * 1.6 + 4);
      ctx.lineTo(x + 22, y * 2.4 + 8);
      ctx.moveTo(x, y);
    }
  }
  ctx.lineTo(length, 0);
  stroke(ctx, rgba(tint, .2), 8);
  stroke(ctx, tint, 3.2);
  stroke(ctx, WHITE, 1.15);
}

// Bright tips separate fast radial sparks from the slower fragments of armor.
function spray(ctx, count, reach, life, tint, rotation) {
  ctx.save();
  ctx.rotate(rotation);
  for (let i = 0; i < count; i++) {
    ctx.rotate(2.399963);
    const outer = reach * (.51 + (i * .23) % .55);
    const span = outer * (.2 + .6 * (1 - life));
    const thickness = i % 4 === 1 ? 2.6 : 1.35;
    polygon(ctx, [[outer - span, 0], [outer - 3, -thickness], [outer + 4, 0], [outer - 3, thickness]],
      i % 3 === 0 ? WHITE : tint);
    if (i % 4 === 1) paint(ctx, outer + 6, 0, 2.8, 1.6, '#fff5cb');
  }
  ctx.restore();
}

function pulse(ctx, r, life, emp, reduced) {
  const tint = emp ? '#af32ff' : '#009dff';
  const rim = emp ? '#ff80ff' : '#61fbff';
  const reach = r * (.13 + .87 * (1 - (1 - life) ** 2));
  const opacity = Math.min(1, (1 - life) * 2);
  ctx.globalAlpha = opacity;
  const wave = ctx.createRadialGradient(0, 0, reach * .55, 0, 0, reach);
  wave.addColorStop(0, rgba(tint, 0));
  wave.addColorStop(.64, rgba(tint, .1));
  wave.addColorStop(.94, rgba(tint, reduced ? .19 : .46));
  wave.addColorStop(1, rgba(rim, .08));
  circle(ctx, 0, 0, reach, wave);
  ring(ctx, reach, rgba(tint, .29), 17);
  ring(ctx, reach - 1, rim, 3.6);
  ring(ctx, reach + 1, WHITE, 1.35);
  ctx.rotate(reduced ? 0 : life * .32);
  ring(ctx, reach + 7, rim, 1.4, [27, 8, 2, 8]);
  if (reduced) return;
  if (emp) {
    // A second, slower corona keeps the origin visible after the first front crosses the map.
    const corona = 54 + 172 * life;
    bloom(ctx, 0, 0, corona * 1.34, '#8126ff', .62);
    ring(ctx, corona, '#bf55ff', 5.5, [50, 5, 9, 3]);
    ring(ctx, corona - 5, '#fff2ff', 1.8);
    ring(ctx, corona + 8, '#d3a1ff', 5, [1.5, 6]);
    ctx.lineJoin = 'bevel';
    for (let k = 0; k < 10; k++) {
      ctx.save();
      ctx.rotate(k * TAU / 10 + Math.sin(k * 13.9) * .22);
      ctx.translate(27, 0);
      const length = Math.max(5, Math.min(reach, 470) * (.51 + (k * .23) % .5) - 27);
      discharge(ctx, length, 18, k * 1.8 + life * 21, k % 3 ? '#c352ff' : '#686aff');
      star(ctx, length, 0, 10, 7, '#ffd4ff');
      ctx.restore();
    }
  } else {
    ring(ctx, reach * .76, '#79eaff', 1.4, [13, 11]);
    ring(ctx, reach * .82, '#459eff', 6, [1, 7]);
    for (let k = 0; k < 24; k++) {
      ctx.rotate(TAU / 24);
      const d = reach * (.84 - (k * .21) % .44);
      const outer = reach + 5 + (k * 17) % 29;
      polygon(ctx, [[d, 0], [reach - 6, -6], [outer, 0], [reach - 11, 6]], '#2eb7ff99');
      polygon(ctx, [[d + 4, 0], [reach - 3, -1.6], [outer, 0], [reach - 2, 1.6]], WHITE);
      paint(ctx, outer + 3, 0, 5, 1.5, '#5efaff');
    }
  }
}

function frost(ctx, r, life, reduced) {
  ctx.globalAlpha = Math.min(1, (1 - life) * 8);
  const frost = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
  frost.addColorStop(0, '#aaffff0f');
  frost.addColorStop(.67, '#1083e84a');
  frost.addColorStop(1, '#3edfff9c');
  circle(ctx, 0, 0, r, frost);
  ring(ctx, r, '#9dffff', 2);
  ring(ctx, r - 4, '#14a9ff', 2.5, [17, 3]);
  const grow = reduced ? 1 : Math.min(1, life * 15) * (.96 + .04 * Math.sin(life * 46));
  for (let arm = 0; arm < 6; arm++) {
    ctx.rotate(TAU / 6);
    ctx.beginPath();
    ctx.moveTo(4, 0);
    ctx.lineTo(r - 8, 0);
    for (const dir of [-1, 1]) {
      for (const start of [.26, .53]) {
        ctx.moveTo(r * start, 0);
        ctx.lineTo(r * (start + .16), dir * r * .19);
      }
    }
    stroke(ctx, '#6ddcff80', 5);
    stroke(ctx, '#bcffffbc', 1.3);
    const half = r * .09;
    const base = r - 3;
    const peak = base - r * .38 * grow;
    polygon(ctx, [[base, -half], [peak, 0], [base, half], [r + 6, 0]], '#1589ff');
    polygon(ctx, [[base, -half], [peak, 0], [r + 6, 0]], '#ddffff');
    polygon(ctx, [[base, -half], [r + 6, 0], [base, half]], '#73dcff');
    if (!reduced) {
      const px = r * (.32 + .35 * Math.cos(arm + life * 4));
      star(ctx, px, 28, 4 + Math.sin(life * 31 + arm) * 2, 7, WHITE);
    }
  }
}

function rail(ctx, effect, life, reduced) {
  ctx.globalAlpha = (1 - life) ** .65;
  for (const { from, to } of effect.segments || []) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const length = Math.hypot(dx, dy);
    ctx.save();
    ctx.translate(from.x - effect.x, from.y - effect.y);
    ctx.rotate(Math.atan2(dy, dx));
    const hot = 1 - life;
    const width = 4 + hot * 8;
    paint(ctx, 0, -width * 1.5, length, width * 3, '#008cff45');
    paint(ctx, 0, -width * .5, length, width, '#00e9ff');
    paint(ctx, 0, -width * .19, length, width * .38, WHITE);
    if (!reduced) {
      for (const d of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        for (let x = 4; x < length; x += 4) {
          ctx.lineTo(x, d * Math.sin(x * .093 - life * 9) * 11);
        }
        ctx.lineTo(length, 0);
        stroke(ctx, d < 0 ? '#bcffff' : '#27a3ff', 1.6);
      }
      for (let x = 22 + (life * 75) % 42; x < length; x += 42) {
        ctx.beginPath();
        ctx.ellipse(x, 0, 5, 15, -.22, 0, TAU);
        stroke(ctx, '#a4ffff', 1.5);
      }
      discharge(ctx, length, 9, life * 19, '#59ffff');
      bloom(ctx, length, 0, 32, '#0cfaff', .85);
      star(ctx, length, 0, 17, 27, WHITE);
    }
    ctx.restore();
  }
}

function transfer(ctx, effect, life, tint, reduced) {
  const rewind = effect.type === 'rewind';
  const dx = effect.fromX - effect.x;
  const dy = effect.fromY - effect.y;
  const length = Math.hypot(dx, dy);
  if (!reduced && length > 4) {
    ctx.save();
    ctx.rotate(Math.atan2(dy, dx));
    const light = ctx.createLinearGradient(0, 0, length, 0);
    light.addColorStop(0, rgba(tint, .69));
    light.addColorStop(.8, rgba(tint, .15));
    light.addColorStop(1, rgba(tint, .5));
    paint(ctx, 0, -13, length, 26, light);
    for (let i = -4; i <= 4; i++) {
      const start = length * ((life + Math.abs(i * .331)) % .23);
      paint(ctx, start, i * 4, (length - start) * (.58 + (i * i * .12) % .4), 1.6, i % 2 ? tint : '#b6faff');
    }
    for (let x = length - (life * 95) % 35; x > 12; x -= 35) {
      polygon(ctx, [[x + 8, -9], [x + 4, -9], [x - 3, 0], [x + 4, 9], [x + 8, 9], [x + 1, 0]], WHITE);
    }
    ctx.translate(length, 0);
    ring(ctx, 21, '#ddeeff', 1.6, [9, 6]);
    ctx.restore();
  }
  if (rewind) {
    const r = effect.radius * (1.2 - .45 * life);
    ring(ctx, r, '#c290ff', 3.2, [38, 6]);
    ring(ctx, r - 5, '#fff5ff', 4, [1.5, TAU * (r - 5) / 24 - 1.5]);
    ctx.rotate(reduced ? 0 : -life * TAU);
    for (let i = 0; i < 3; i++) {
      ctx.rotate(TAU / 3);
      polygon(ctx, [[r - 6, 4], [r + 6, 4], [r, -9]], WHITE);
    }
  } else {
    for (const d of [-1, 1]) {
      const r = effect.radius * (.85 + .48 * life);
      polygon(ctx, [[d * r, -r], [d * (r - 6), 0], [d * r, r], [d * (r + 6), 0]], tint);
      star(ctx, d * r, 0, 13, r * 1.35, WHITE);
      if (!reduced) {
        for (let i = 0; i < 7; i++) {
          const y = (i - 3) * 8;
          paint(ctx, d * (r + i % 3 * 5), y, d * (8 + (i * 13) % 17), 2, i % 2 ? '#40e6ff' : '#937dff');
        }
      }
    }
  }
}

function barrier(ctx, radius, life, mirror, reduced) {
  const r = radius * (.86 + life * .69);
  const sides = mirror ? 8 : 6;
  ctx.rotate(reduced ? 0 : life * (mirror ? -1 : .6));
  for (let i = 0; i < sides; i++) {
    ctx.rotate(TAU / sides);
    const half = r * (mirror ? .34 : .47);
    const fill = mirror ? (i % 2 ? '#55faff' : '#cab0ff') : '#207bff';
    polygon(ctx, [[r - 6, -half], [r + 1, -half], [r + 5, 0], [r + 1, half], [r - 6, half], [r - 2, 0]], fill);
    polygon(ctx, [[r + 1, -half], [r + 5, 0], [r + 1, half], [r + 2, 0]], WHITE);
    if (mirror) {
      polygon(ctx, [[r + 6, -3], [r + 19, 0], [r + 6, 3]], '#e6feff');
    } else {
      paint(ctx, r - 3, -2, 5, 4, '#7bffff');
    }
  }
}

function ignition(ctx, effect, life, tint, reduced) {
  const frag = effect.kind === 'frag';
  const arcane = effect.type === 'blast';
  const r = effect.radius;
  const reach = r * (.3 + .7 * Math.sqrt(life));
  const heat = Math.max(0, 1 - life * 1.43);
  const flame = arcane ? '#ffa200' : frag ? '#ad31ff' : '#ff4210';
  if (!reduced) {
    spray(ctx, arcane ? 24 : 17, reach * 1.36, life, frag ? '#fd91ff' : '#ffdd6b', effect.x);
    if (!frag && !arcane) {
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4 + effect.x;
        const d = reach * (.36 + (i % 3) * .17);
        const x = Math.cos(a) * d;
        const y = Math.sin(a) * d - life * 7;
        const s = r * (.1 + .03 * (i % 4));
        bevel(ctx, x, y, s, s, s * .55, '#451934');
        bevel(ctx, x, y - 2, s * .9, s * .9, s * .6, '#ff4111');
        bevel(ctx, x, y - 3, s * .68, s * .68, s * .48, '#ffba17');
      }
    }
  }
  ring(ctx, reach, rgba(flame, .5), 7);
  ring(ctx, reach, frag ? '#fdb2ff' : '#ffdf74', 2.4, frag ? [9, 4] : []);
  if (arcane || frag) {
    ctx.rotate(reduced ? 0 : life * .74);
    for (let i = 0; i < 8; i++) {
      ctx.rotate(TAU / 8);
      polygon(ctx, [[reach * .37, 0], [reach * .8, -7], [reach * 1.14, 0], [reach * .8, 7]], tint);
      polygon(ctx, [[reach * .4, 0], [reach * .8, -4], [reach * 1.14, 0]], WHITE);
    }
  }
  if (heat <= 0) return;
  const size = r * (.35 + .5 * heat);
  const core = ctx.createRadialGradient(0, 0, 0, 0, 0, size);
  core.addColorStop(0, WHITE);
  core.addColorStop(.22, frag ? '#ffb9ff' : '#fff887');
  core.addColorStop(.56, flame);
  core.addColorStop(1, rgba(flame, 0));
  ctx.globalAlpha = Math.min(1, heat * 1.8) * (reduced ? .55 : 1);
  circle(ctx, 0, 0, size, core);
  if (!reduced) star(ctx, 0, 0, size * 1.3, size * .72, WHITE);
}

function service(ctx, effect, life, reduced) {
  const r = effect.radius;
  const color = EFFECT_COLORS[effect.type];
  if (effect.type === 'repair') {
    for (let i = 0; i < 5; i++) {
      const a = i * TAU / 5 + .4;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r - (reduced ? 0 : life * 19);
      const w = i % 2 ? 3 : 5;
      paint(ctx, x - w, y - 1.5, w * 2, 3, WHITE);
      paint(ctx, x - 1.5, y - w, 3, w * 2, WHITE);
    }
    drawCornerMarks(ctx, 0, 0, r - 3, r - 3, 10, color, 3);
    ctx.font = '900 15px system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#031214';
    ctx.fillStyle = '#a4ffdc';
    const y = -r * .62 - (reduced ? 0 : life * 23);
    const value = '+' + Math.round(effect.value);
    ctx.strokeText(value, r + 4, y);
    ctx.fillText(value, r + 4, y);
  } else {
    const boost = effect.type === 'overdrive';
    const count = boost ? 9 : 12;
    const span = r * (boost ? .9 + life * .3 : 1.3 - life * .65);
    ctx.rotate(reduced ? 0 : life * (boost ? 1.8 : -1.5));
    for (let i = 0; i < count; i++) {
      ctx.rotate(TAU / count);
      if (boost) {
        polygon(ctx, [[span - 6, -3], [span, -9], [span + 14, -14], [span + 6, 3], [span - 3, 8]], color);
        polygon(ctx, [[span - 5, -2], [span + 12, -12], [span + 1, 1]], '#ffef87');
      } else {
        bevel(ctx, span, 0, 7, 3, 1.4, color);
        paint(ctx, span + 3, -3, 2, 6, '#455328');
        polygon(ctx, [[span - 9, 0], [span - 5, -3], [span - 5, 3]], WHITE);
      }
    }
  }
}

// Draw EMP and shock fronts below tanks. Damage text is a separate HUD pass.
export function drawEffect(ctx, effect, palette, reduced, itemColor, laser) {
  const { x, y, type, age, duration, angle = 0, radius: r } = effect;
  const life = Math.min(1, Math.max(0, age / duration));
  if (type === 'laser') return laser(ctx, effect.segments, life, reduced, false);
  const color = effect.kind ? itemColor(effect.kind) : EFFECT_COLORS[type] || palette.main;
  const opacity = Math.min(1, (1 - life) * 1.44);
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = opacity;
  if (r <= 120 && type !== 'dash' && type !== 'frost') {
    bloom(ctx, 0, 0, r * 1.55, color, reduced ? .24 : .54);
  }
  switch (type) {
    case 'emp':
    case 'shockwave':
      pulse(ctx, r, life, type === 'emp', reduced);
      break;
    case 'frost':
      frost(ctx, r, life, reduced);
      break;
    case 'railshot':
      rail(ctx, effect, life, reduced);
      break;
    case 'phase':
    case 'rewind':
      transfer(ctx, effect, life, color, reduced);
      break;
    case 'mirror':
    case 'shield':
      barrier(ctx, r, life, type === 'mirror', reduced);
      break;
    case 'explosion':
    case 'detonate':
    case 'blast':
      ignition(ctx, effect, life, color, reduced);
      break;
    case 'overdrive':
    case 'quickload':
    case 'repair':
      service(ctx, effect, life, reduced);
      break;
    case 'dash': {
      ctx.rotate(angle);
      const length = reduced ? r : r * (1.42 + life);
      ctx.globalAlpha = opacity * .42;
      polygon(ctx, [[-length, -16], [15, -12], [26, 0], [15, 12], [-length, 16], [-length * .5, 0]], color);
      ctx.globalAlpha = opacity;
      for (const d of [-1, 1]) {
        polygon(ctx, [[-length, d * 17], [14, d * 12], [24, 0], [10, d * 18]], '#afffff');
        if (!reduced) paint(ctx, -length * 1.14, d * 22, length * .82, 1.2, palette.main);
      }
      break;
    }
    case 'volley':
      ctx.rotate(angle - .42);
      for (let i = 0; i < 5; i++) {
        ctx.rotate(.14);
        const tip = r * (.87 + life * .5) + (i % 2) * 6;
        polygon(ctx, [[17, 0], [tip, -3], [tip + 8, 0], [tip, 3]], color);
        paint(ctx, tip - 14, -.85, 16, 1.7, WHITE);
      }
      break;
    case 'muzzle':
      ctx.rotate(angle);
      polygon(ctx, [[-3, 0], [5, -8], [4, -3], [r * 1.5, 0], [4, 3], [5, 8]], color);
      star(ctx, 3, 0, r * .85, 5, WHITE);
      break;
    case 'impact':
    case 'ricochet':
    case 'reflect': {
      const reach = r * (.54 + life * .76);
      if (!reduced) spray(ctx, type === 'impact' ? 8 : 6, reach * 1.58, life, color, angle);
      ctx.rotate(angle);
      star(ctx, 0, 0, r * (1 - life), r * .52, WHITE);
      if (type === 'reflect') ring(ctx, reach, color, 2.5, [7, 3]);
      break;
    }
    case 'pickup':
      drawCornerMarks(ctx, 0, 0, r * (.6 + life), r * (.6 + life), 9, color, 3);
      if (!reduced) spray(ctx, 9, r * (1 + life), life, color, x);
      break;
    case 'fireHit':
    case 'acidHit':
      for (let i = 0; i < 7; i++) {
        const px = Math.cos(i * 2.4) * r * .8;
        const py = Math.sin(i * 2.4) * r * .8 - (reduced ? 0 : life * 15);
        if (type === 'fireHit') {
          polygon(ctx, [[px - 4, py], [px + 1, py - 15], [px + 5, py + 4]], color);
          polygon(ctx, [[px - 2, py], [px + 1, py - 9], [px + 3, py + 3]], '#ffed7f');
        } else {
          circle(ctx, px, py, 2 + i % 3, color);
          circle(ctx, px - 1, py - 1, 1.2, WHITE);
        }
      }
      break;
  }
  ctx.restore();
}

export function drawDamage(ctx, effect, reduced) {
  const life = Math.max(0, Math.min(1, effect.age / effect.duration));
  const rise = (reduced ? 7 : 27) * life;
  ctx.save();
  ctx.translate(effect.x + effect.offsetX, effect.y + effect.offsetY - rise);
  ctx.globalAlpha = Math.min(1, (1 - life) * 1.6);
  ctx.font = '900 ' + (effect.value >= 25 ? 16 : 13) + 'px "Bahnschrift",system-ui,sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#08091d';
  ctx.strokeText(String(effect.value), 0, 0);
  ctx.fillStyle = effect.team === 'enemy' ? '#ffad87' : '#fff272';
  ctx.fillText(String(effect.value), 0, 0);
  ctx.restore();
}
