// Prueba las reglas contando jugadas (perft) contra los números conocidos, y mide al rival.
const R = require('../reglas.js');
function perft(e, n) { if (!n) return 1; let s = 0; for (const m of R.legales(e)) s += perft(R.hacer(e, m), n - 1); return s; }
// La promoción solo corona dama, así que se compara contra posiciones sin coronaciones a esa profundidad.
const casos = [
  ['inicio', R.INICIO, [20, 400, 8902, 197281]],
  ['kiwipete', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039, 97862]],
  ['posicion 3', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812, 43238]],
];
let mal = 0;
for (const [nombre, fen, esperado] of casos) {
  const e = R.leerFEN(fen);
  esperado.forEach((v, k) => { const n = perft(e, k + 1); if (n !== v) mal++; console.log(nombre, 'prof', k + 1, n, n === v ? 'ok' : 'MAL, esperaba ' + v); });
}
const t0 = Date.now(); const m = R.elegir(R.leerFEN('r1bq1rk1/ppp2ppp/2n2n2/2bpp1B1/2B1P3/2NP1N2/PPP2PPP/R2Q1RK1 b - - 0 7'), 3);
console.log('rival prof 3:', JSON.stringify(m), Date.now() - t0, 'ms');
const t1 = Date.now(); let cuenta = [0, 0, 0, 0, 0];
for (let k = 0; k < 20; k++) cuenta[R.colgadas(R.posicionDePractica().t).length]++;
console.log('20 posiciones de práctica:', Date.now() - t1, 'ms; por cantidad de colgadas 0..4:', cuenta.join(' '));
process.exit(mal ? 1 : 0);
