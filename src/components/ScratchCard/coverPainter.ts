/**
 * Paints a pad's scratch covering: a round gold foil seal with a "?" on it.
 * To use artwork instead, pass an image: it is drawn into the same circle.
 */
export function paintCover(ctx: CanvasRenderingContext2D, size: number, variant: number, image?: HTMLImageElement | null): void {
  const r = size / 2;
  ctx.save();
  ctx.beginPath();
  ctx.arc(r, r, r, 0, Math.PI * 2);
  ctx.clip();

  if (image?.complete && image.naturalWidth > 0) {
    ctx.drawImage(image, 0, 0, size, size);
    ctx.restore();
    return;
  }

  // Foil base.
  const base = ctx.createRadialGradient(r * 0.7, r * 0.6, r * 0.1, r, r, r);
  base.addColorStop(0, '#fff4b8');
  base.addColorStop(0.35, '#f7d35a');
  base.addColorStop(0.75, '#d6a21c');
  base.addColorStop(1, '#8f5d00');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);

  // Diagonal sheen; each pad catches the light at a slightly different angle.
  ctx.save();
  ctx.translate(r, r);
  ctx.rotate(-0.7 + variant * 0.17);
  const sheen = ctx.createLinearGradient(-r, 0, r, 0);
  sheen.addColorStop(0, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.42, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0.55)');
  sheen.addColorStop(0.56, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.7, 'rgba(255,255,255,0.18)');
  sheen.addColorStop(0.74, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(-r, -r, size, size);
  ctx.restore();

  // Foil grain.
  let seed = 17 + variant * 131;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 160; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.35)' : 'rgba(120,70,0,0.25)';
    ctx.beginPath();
    ctx.arc(rand() * size, rand() * size, size * (0.004 + rand() * 0.006), 0, Math.PI * 2);
    ctx.fill();
  }

  // Coin-edge rim.
  ctx.strokeStyle = 'rgba(122, 76, 0, 0.75)';
  ctx.lineWidth = size * 0.03;
  ctx.beginPath();
  ctx.arc(r, r, r * 0.86, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 246, 200, 0.85)';
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(r + Math.cos(a) * r * 0.93, r + Math.sin(a) * r * 0.93, size * 0.012, 0, Math.PI * 2);
    ctx.fill();
  }

  // Emblem: a lily-pad silhouette with a "?" on top.
  ctx.fillStyle = 'rgba(150, 95, 0, 0.35)';
  ctx.beginPath();
  ctx.moveTo(r, r);
  ctx.arc(r, r, r * 0.62, -Math.PI / 2 + 0.35, -Math.PI / 2 - 0.05 + Math.PI * 2);
  ctx.closePath();
  ctx.fill();

  ctx.font = `${Math.round(size * 0.5)}px "Lilita One", "Arial Black", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = size * 0.045;
  ctx.strokeStyle = '#7a4a00';
  ctx.strokeText('?', r, r * 1.06);
  const letter = ctx.createLinearGradient(0, r * 0.6, 0, r * 1.5);
  letter.addColorStop(0, '#ffffff');
  letter.addColorStop(1, '#ffe27a');
  ctx.fillStyle = letter;
  ctx.fillText('?', r, r * 1.06);

  ctx.restore();
}
