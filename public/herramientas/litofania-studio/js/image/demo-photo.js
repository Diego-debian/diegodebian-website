// Fotografía de demostración dibujada por código.
export function initDemoPhoto(engine) {
  const c = engine.rawCanvas;
  c.width = 512;
  c.height = 420;
  const ctx = c.getContext('2d');

  // Rich scenic moonlit mountain & pine portrait with strong tonal range for lithophane demo
  const sky = ctx.createLinearGradient(0, 0, 0, c.height);
  sky.addColorStop(0, '#101824');
  sky.addColorStop(0.55, '#3a506b');
  sky.addColorStop(1, '#c8d5e3');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, c.width, c.height);

  // Glowing full moon (very thin = bright in lithophane!)
  const moonGrad = ctx.createRadialGradient(345, 115, 12, 345, 115, 115);
  moonGrad.addColorStop(0, '#ffffff');
  moonGrad.addColorStop(0.42, '#f8fafc');
  moonGrad.addColorStop(0.52, 'rgba(241,245,249,0.45)');
  moonGrad.addColorStop(1, 'rgba(241,245,249,0)');
  ctx.fillStyle = moonGrad;
  ctx.beginPath();
  ctx.arc(345, 115, 115, 0, Math.PI * 2);
  ctx.fill();

  // Distant mountain range
  ctx.fillStyle = '#5c738c';
  ctx.beginPath();
  ctx.moveTo(0, 310);
  ctx.lineTo(90, 200);
  ctx.lineTo(185, 255);
  ctx.lineTo(295, 165);
  ctx.lineTo(410, 240);
  ctx.lineTo(512, 190);
  ctx.lineTo(512, 420);
  ctx.lineTo(0, 420);
  ctx.closePath();
  ctx.fill();

  // Snow highlights on peaks
  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.moveTo(295, 165);
  ctx.lineTo(265, 205);
  ctx.lineTo(292, 198);
  ctx.lineTo(318, 212);
  ctx.closePath();
  ctx.fill();

  // Midground ridge
  ctx.fillStyle = '#253545';
  ctx.beginPath();
  ctx.moveTo(0, 335);
  ctx.lineTo(130, 245);
  ctx.lineTo(245, 305);
  ctx.lineTo(390, 260);
  ctx.lineTo(512, 315);
  ctx.lineTo(512, 420);
  ctx.lineTo(0, 420);
  ctx.closePath();
  ctx.fill();

  // Reflective lake
  const lake = ctx.createLinearGradient(0, 320, 0, 420);
  lake.addColorStop(0, '#cbd5e1');
  lake.addColorStop(0.5, '#64748b');
  lake.addColorStop(1, '#1e293b');
  ctx.fillStyle = lake;
  ctx.fillRect(0, 325, 512, 95);

  // Moon reflection ripples on water
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (let i = 0; i < 8; i++) {
    const w = 78 - i * 7;
    ctx.fillRect(345 - w / 2, 332 + i * 10, w, 4);
  }

  // Foreground silhouette pines (thick = dark crisp contrast)
  ctx.fillStyle = '#0b1016';
  const drawPine = (x, baseY, h, w) => {
    for (let k = 0; k < 4; k++) {
      const y0 = baseY - h + k * (h * 0.22);
      const y1 = y0 + h * 0.36;
      const halfW = w * (0.28 + k * 0.22);
      ctx.beginPath();
      ctx.moveTo(x, y0);
      ctx.lineTo(x - halfW, y1);
      ctx.lineTo(x + halfW, y1);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillRect(x - 4, baseY - 12, 8, 22);
  };
  drawPine(55, 420, 175, 44);
  drawPine(108, 420, 130, 34);
  drawPine(152, 420, 95, 26);
  drawPine(465, 420, 160, 42);
  drawPine(420, 420, 110, 30);

  engine.process();
}
