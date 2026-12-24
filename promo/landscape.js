// An original, looping landscape for the sample post. All coordinates are in a 800 x 450 view.
export function landscape(c, t) {
  const tau = Math.PI * 2;
  const phase = t * tau / 14;
  const gradient = (y, h, stops) => {
    const g = c.createLinearGradient(0, y, 0, y + h);
    stops.forEach(([offset, color]) => g.addColorStop(offset, color));
    return g;
  };
  const shape = (points, color) => {
    c.beginPath();
    points.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y));
    c.closePath();
    c.fillStyle = color;
    c.fill();
  };
  const ellipse = (x, y, rx, ry, fill) => {
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, tau);
    c.fillStyle = fill;
    c.fill();
  };
  let seed = 73913;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  c.fillStyle = gradient(0, 310, [[0, '#658aca'], [.33, '#edabb5'], [.66, '#ffbc81'], [.95, '#ffdd9e']]);
  c.fillRect(0, 0, 800, 450);
  const light = c.createRadialGradient(490, 195, 24, 490, 195, 275);
  light.addColorStop(0, '#ffeda7');
  light.addColorStop(1, '#ffae7800');
  c.fillStyle = light;
  c.fillRect(0, 0, 800, 320);
  ellipse(490, 194, 51, 51, '#fff8d5');
  for (let i = 0; i < 18; i++) {
    const x = rnd() * 950 - 120 + Math.sin(phase + i) * 13;
    const y = 18 + rnd() * 160;
    const width = 24 + rnd() * 102;
    ellipse(x, y, width, 1 + rnd() * 2.5, '#ffebc144');
    ellipse(x + 7, y + 4, width * 0.65, 1 + rnd() * 2, '#ffe1c244');
  }
  const ridge = (base, freq, level, color, amp, shift) => {
    const points = [];
    for (let x = -30; x <= 840; x += 4) {
      const h = Math.sin(x / freq + level) * 0.45 + Math.sin(x / (freq * 0.38) + level) * 0.31 +
        Math.sin(x / 13 + level) * .095 + rnd() * .1;
      points.push([x + shift, base - amp * Math.abs(x - 465) / 430 + h * amp * 0.49]);
    }
    shape([...points, [840, 320], [-40, 320]], color);
  };
  ridge(249, 71, 1, '#ea8971', 82, Math.sin(phase) * 3);
  ridge(265, 84, 3, '#c76566', 91, Math.sin(phase) * 5);
  ridge(279, 66, 7, '#864963', 75, Math.sin(phase) * 7);
  ridge(291, 54, 5, '#453b5d', 58, Math.sin(phase) * 9);
  c.fillStyle = gradient(297, 153, [[0, '#fdba85'], [.4, '#da7380'], [1, '#515781']]);
  c.fillRect(0, 297, 800, 153);
  for (let i = 0; i < 170; i++) {
    const h = rnd();
    const x = 490 + (rnd() - .5) * (25 + h * 160) + 5 * Math.cos(i + phase * 4);
    ellipse(x, 297 + h * 152, 4 + 30 * rnd(), .4 + rnd(), '#fff2b878');
  }
  function pine(x, y, h, color) {
    shape([[x, y - h], [x + .14 * h, y], [x - .14 * h, y]], color);
    for (let i = 1; i < 6; i++) {
      const r = h * (.04 + .02 * i);
      const k = y - h + i * .16 * h;
      shape([[x, k - h * .15], [x - r, k + h * .12], [x + r, k + h * .12]], color);
    }
  }
  function shore(x, direction, top, size, color) {
    const y = top + 38;
    shape([[x, top], [x + size * direction, y], [x, y - 1]], color);
    for (let i = 0; i < 92; i++) {
      const a = rnd();
      const height = (1 - a) * (20 + 45 * rnd()) + 4;
      pine(x + direction * size * a, top + 38 * a + rnd() * 4, height, color);
    }
  }
  shore(-5, 1, 282, 359, '#302d4d');
  shore(807, -1, 304, 227, '#322946');
  shore(-7, 1, 333, 266, '#191f37');
  shore(806, -1, 372, 189, '#161c30');
  for (let i = 0; i < 55; i++) {
    const x = rnd() * 900 - 40;
    pine(x + Math.sin(phase) * 16, 478, 34 + Math.pow(Math.abs(x - 422) / 430, 4) * (60 + rnd() * 132), '#141828');
  }
  function balloon(x, y, scale, red, pale) {
    c.save();
    c.translate(x, y);
    c.scale(scale, scale);
    c.rotate(Math.sin(phase * 2 + scale) * .025);
    c.strokeStyle = '#562f30';
    c.lineWidth = 1.7;
    for (const i of [-1, 1]) {
      c.beginPath();
      c.moveTo(19 * i, 68);
      c.lineTo(8 * i, 103);
      c.stroke();
    }
    shape([[-11, 99], [11, 99], [9, 113], [-9, 113]], '#503338');
    const envelope = () => {
      c.beginPath();
      c.moveTo(0, -86);
      c.bezierCurveTo(-97, -86, -107, 4, -58, 45);
      c.quadraticCurveTo(-29, 69, -20, 84);
      c.lineTo(20, 84);
      c.quadraticCurveTo(29, 69, 58, 45);
      c.bezierCurveTo(107, 4, 97, -86, 0, -86);
      c.closePath();
    };
    envelope();
    c.fillStyle = red;
    c.fill();
    c.clip();
    for (const k of [-.79, -.21, .39]) {
      c.fillStyle = pale;
      c.beginPath();
      c.moveTo(k * 17, -86);
      c.bezierCurveTo(k * 130, -68, k * 85, 8, k * 19, 85);
      c.lineTo((k + .27) * 19, 85);
      c.bezierCurveTo((k + .27) * 85, 8, (k + .27) * 130, -68, (k + .27) * 17, -86);
      c.fill();
    }
    const shade = c.createRadialGradient(56, -32, 0, 56, -32, 146);
    shade.addColorStop(0, '#ffed9955');
    shade.addColorStop(.46, '#ff5e1200');
    shade.addColorStop(1, '#300d39b8');
    c.fillStyle = shade;
    c.fillRect(-100, -90, 200, 180);
    c.fillStyle = '#3a2434';
    c.fillRect(-28, 76, 56, 10);
    c.restore();
  }
  balloon(625 + 14 * Math.sin(phase + 1), 113 + 10 * Math.cos(phase), .29, '#963447', '#f4b367');
  balloon(395 + 12 * Math.sin(phase + 2), 174 + 9 * Math.cos(phase + 1), .18, '#78384c', '#f6c76c');
  balloon(214 + 40 * Math.sin(phase - 1), 140 - 30 * Math.sin(phase + .1), 1.04, '#f64615', '#ffe4a5');
}
