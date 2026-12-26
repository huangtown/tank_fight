export const TAU = Math.PI * 2;

export function rgba(color, alpha) {
  const hex = /^#([0-9a-f]{6})$/i.exec(color || '');
  if (!hex) return `rgba(226,238,255,${alpha})`;
  const value = Number.parseInt(hex[1], 16);
  return `rgba(${value >> 16},${(value >> 8) & 255},${value & 255},${alpha})`;
}

export function drawCornerMarks(ctx, x, y, width, height, size, color, lineWidth) {
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  for (const horizontal of [-1, 1]) {
    for (const vertical of [-1, 1]) {
      const cornerX = x + width * horizontal;
      const cornerY = y + height * vertical;
      ctx.moveTo(cornerX - size * horizontal, cornerY);
      ctx.lineTo(cornerX, cornerY);
      ctx.lineTo(cornerX, cornerY - size * vertical);
    }
  }
  ctx.stroke();
}

export function polygon(ctx, points, fill) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

export function bevel(ctx, x, y, width, height, cut, color) {
  const corner = Math.min(width, height, cut);
  polygon(ctx, [
    [x - width + corner, y - height], [x + width - corner, y - height],
    [x + width, y - height + corner], [x + width, y + height - corner],
    [x + width - corner, y + height], [x - width + corner, y + height],
    [x - width, y + height - corner], [x - width, y - height + corner],
  ], color);
}

export function paint(ctx, x, y, width, height, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, width, height);
}

export function circle(ctx, x, y, radius, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.fill();
}

export function bloom(ctx, x, y, radius, color, opacity) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, rgba(color, opacity));
  gradient.addColorStop(.45, rgba(color, opacity * .38));
  gradient.addColorStop(1, rgba(color, 0));
  paint(ctx, x - radius, y - radius, radius * 2, radius * 2, gradient);
}

export function ring(ctx, radius, color, lineWidth, dash = []) {
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.setLineDash(dash);
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, TAU);
  ctx.stroke();
  ctx.setLineDash([]);
}
