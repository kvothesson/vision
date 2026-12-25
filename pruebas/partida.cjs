// Juega partidas enteras (blancas al azar contra el rival) para ver que nada se rompe y cuánto tarda el rival.
const R = require('../reglas.js');
let peor = 0, total = 0, n = 0; const fines = {};
for (let p = 0; p < 5; p++) {
  let e = R.leerFEN(R.INICIO), f = null, k = 0;
  while (!(f = R.final(e)) && k < 160) {
    let m;
    if (e.turno) { const ms = R.legales(e); m = ms[Math.floor(Math.random() * ms.length)]; }
    else { const t0 = Date.now(); m = R.elegir(e, 3); const d = Date.now() - t0; peor = Math.max(peor, d); total += d; n++; }
    e = R.hacer(e, m); k++;
  }
  const quien = !f ? 'sin terminar' : f === 'ahogado' ? 'ahogado' : e.turno ? 'gana el rival' : 'ganan blancas';
  fines[quien] = (fines[quien] || 0) + 1;
}
console.log('5 partidas:', JSON.stringify(fines), '| rival: promedio', Math.round(total / n), 'ms, peor', peor, 'ms');
