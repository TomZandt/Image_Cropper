async (page) => {
  await page.setContent('<body style="margin:0"><canvas id=c style="display:block"></canvas></body>');
  const specs = [
    ['sunrise-over-the-bay', 1600, 1067, ['#1b2a49', '#e8805a', '#f6c177'], 0.62, 3],
    ['quiet-forest-path', 1067, 1600, ['#0f2a22', '#3d7a5c', '#bfe3c0'], 0.7, 4],
    ['harbour-evening', 1600, 1067, ['#2b1e4a', '#c0507a', '#ffb88a'], 0.58, 3],
    ['mountain-lake', 1600, 1067, ['#16324f', '#5b8db8', '#e6f1f7'], 0.55, 5],
    ['desert-road', 1600, 1067, ['#4a2a1a', '#d9884a', '#fbe3b0'], 0.66, 3],
    ['city-skyline', 1600, 900, ['#0c1226', '#34406e', '#9aa7d9'], 0.72, 6],
    ['wildflower-field', 1400, 1400, ['#2a4d3a', '#9cc36b', '#f4f0b8'], 0.6, 4],
  ];
  const out = [];
  for (const [name, w, h, pal, horizon, layers] of specs) {
    await page.setViewportSize({ width: w, height: h });
    await page.evaluate(({ w, h, pal, horizon, layers, seed }) => {
      const c = document.getElementById('c'); c.width = w; c.height = h; const g = c.getContext('2d');
      let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
      const sky = g.createLinearGradient(0, 0, 0, h * horizon);
      sky.addColorStop(0, pal[0]); sky.addColorStop(0.6, pal[1]); sky.addColorStop(1, pal[2]);
      g.fillStyle = sky; g.fillRect(0, 0, w, h);
      const sx = w * (0.25 + rnd() * 0.5), sy = h * horizon * 0.72;
      const sun = g.createRadialGradient(sx, sy, 0, sx, sy, h * 0.22);
      sun.addColorStop(0, 'rgba(255,248,225,1)'); sun.addColorStop(0.25, 'rgba(255,230,180,0.9)'); sun.addColorStop(1, 'rgba(255,230,180,0)');
      g.fillStyle = sun; g.fillRect(0, 0, w, h);
      for (let l = 0; l < layers; l++) {
        const t = l / (layers - 1 || 1);
        const base = h * (horizon + 0.02 + t * (1 - horizon) * 0.7);
        const amp = h * (0.07 - t * 0.04), f1 = 2 + rnd() * 3, f2 = 5 + rnd() * 6, p1 = rnd() * 6, p2 = rnd() * 6;
        g.beginPath(); g.moveTo(0, h);
        for (let x = 0; x <= w; x += 8) {
          const u = x / w;
          g.lineTo(x, base - amp * (0.7 * Math.sin(u * f1 * 3 + p1) + 0.3 * Math.sin(u * f2 * 3 + p2)));
        }
        g.lineTo(w, h); g.closePath();
        const k = 0.25 + t * 0.7;
        const mix = (a, b, m) => Math.round(a + (b - a) * m);
        const hex = (x) => [parseInt(x.slice(1, 3), 16), parseInt(x.slice(3, 5), 16), parseInt(x.slice(5, 7), 16)];
        const A = hex(pal[1]), B = hex(pal[0]);
        g.fillStyle = `rgb(${mix(A[0], B[0], k) * (1 - t * 0.5) | 0},${mix(A[1], B[1], k) * (1 - t * 0.5) | 0},${mix(A[2], B[2], k) * (1 - t * 0.5) | 0})`;
        g.fill();
      }
      for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(255,255,255,${rnd() * 0.05})`; g.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 30, 1); }
    }, { w, h, pal, horizon, layers, seed: 12345 + out.length * 977 });
    await page.locator('#c').screenshot({ path: '.scratch/placeholder/' + name + '.jpg', type: 'jpeg', quality: 90 });
    out.push(name + ' ' + w + 'x' + h);
  }
  return out;
}
