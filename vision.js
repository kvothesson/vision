// Visión: ajedrez con capas de ayuda visual que después se apagan.
// Partida contra un rival sencillo con siete capas y freno antes de regalar algo,
// ráfagas de práctica por capa y un registro para medirse.
const { VALOR, INICIO, leerFEN, ataques, quienesAtacan, enJaque, hacer, legalesDe, legales, final, colgadas, saldo, rayosX, peones, elegir, posicionDePractica } = R;

const C = {
  fondo: '#04080d', panel: '#0b1219', linea: '#16303f', lineaF: '#4a7084',
  tinta: '#d8f3ff', apagado: '#7f9fb3', hielo: '#5ce1ff', ambar: '#ffb347',
  ok: '#2fbf71', peligro: '#ff5a6e', clara: '#2b4556', oscura: '#162733',
};
const SANS = '"Segoe UI", system-ui, -apple-system, Roboto, sans-serif';
const MONO = 'Consolas, "Cascadia Mono", "Roboto Mono", monospace';
const CAPAS = ['MOVILIDAD', 'CONTROL', 'COLGADAS', 'JAQUES Y CAPTURAS', 'AMENAZA', 'RAYOS X', 'ESTRUCTURA'];
const PREGUNTA = { 1: '¿A DÓNDE VA?', 2: '¿QUIÉN LA MIRA?', 3: 'TOCÁ LO COLGADO', 4: '¿QUÉ PODÉS COMER?' };
const AYUDA = {
  1: 'Tocá todas las casillas a las que puede ir la pieza marcada en celeste.',
  2: 'Tocá todas las piezas, tuyas y del rival, que atacan o defienden la casilla marcada en celeste.',
  3: 'Tocá cada pieza que el otro bando puede comer ganando material. Valen las tuyas y las del rival.',
  4: 'Tocá las piezas negras que podés comer con tus blancas.',
};
const LEYENDA = {
  1: 'Verde: casillas a las que llega.',
  2: 'Las flechas salen de cada pieza que mira esa casilla: celeste las tuyas, ámbar las del rival.',
  3: 'Rojo: pieza tuya que te pueden comer. Verde: pieza del rival que podés comer. El número es cuánto material se gana.',
  4: 'Cada flecha es una captura que podés hacer.',
};
const POR_RAFAGA = 10, K_REGISTRO = 'vision.registro', K_PARTIDA = 'vision.partida';

const q = new URLSearchParams(location.search);
const demo = q.get('demo');
// Con ?semilla=N las posiciones salen siempre iguales: sirve para probar.
let azar = Math.random;
if (q.get('semilla')) { let s = +q.get('semilla') >>> 0; azar = () => { s = (s + 0x6D2B79F5) >>> 0; let z = Math.imul(s ^ (s >>> 15), 1 | s); z = (z + Math.imul(z ^ (z >>> 7), 61 | z)) ^ z; return ((z ^ (z >>> 14)) >>> 0) / 4294967296; }; }

// ---------- registro ----------
function leerRegistro() {
  let r = {};
  try { r = JSON.parse(localStorage.getItem(K_REGISTRO)) || {}; } catch (e) { /* sin guardado */ }
  r.rafagas = r.rafagas || []; r.partidas = r.partidas || [];
  return r;
}
let registro = leerRegistro();
function guardarRegistro() { if (demo) return; try { localStorage.setItem(K_REGISTRO, JSON.stringify(registro)); } catch (e) { /* sigue igual */ } }
const dia = f => { const d = new Date(f); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
function diasSeguidos() {
  const dias = new Set([...registro.rafagas, ...registro.partidas].map(x => dia(x.fecha)));
  const d = new Date(); let n = 0;
  if (!dias.has(dia(d))) d.setDate(d.getDate() - 1);
  while (dias.has(dia(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
const deTipo = tipo => registro.rafagas.filter(r => r.tipo === tipo);
// Una capa está dominada con tres ráfagas seguidas de 90% o más: ya se puede jugar con ella apagada.
const dominada = tipo => { const u3 = deTipo(tipo).slice(-3); return u3.length === 3 && u3.every(r => r.precision >= 90); };

// ---------- estado ----------
let modo = 'partida';
let est = leerFEN(q.get('fen') || INICIO), historia = [], elegida = -1, ultima = null, previa = null;
let capas = new Set((q.get('capas') || '13').split('').map(Number));
let freno = null, pensando = false, fin = null, frenos = 0, regaladas = 0;
let raf = null, rafFin = null, tipoRafaga = 3;
let zonas = [], aviso = '';

function guardarPartida() {
  if (demo || q.get('fen')) return;
  try { localStorage.setItem(K_PARTIDA, JSON.stringify({ est, historia, ultima, previa, capas: [...capas], frenos, regaladas, fin, tipoRafaga })); } catch (e) { /* sigue igual */ }
}
function cargarPartida() {
  if (demo || q.get('fen')) return;
  try {
    const g = JSON.parse(localStorage.getItem(K_PARTIDA));
    if (!g || !g.est || g.est.t.length !== 64) return;
    ({ est, historia, ultima, previa, frenos, regaladas, fin } = g);
    if (!q.get('capas')) capas = new Set(g.capas);
    tipoRafaga = g.tipoRafaga || 3;
    if (!est.turno && !fin) { est = historia.length ? historia.pop().est : leerFEN(INICIO); } // quedó a mitad de la respuesta del rival
  } catch (e) { /* partida nueva */ }
}
function nuevaPartida() { est = leerFEN(INICIO); historia = []; elegida = -1; ultima = previa = null; freno = null; pensando = false; fin = null; frenos = regaladas = 0; guardarPartida(); dibujar(); }
function revisarFin() {
  const f = final(est);
  fin = !f ? null : f === 'ahogado' ? 'TABLAS' : est.turno ? 'PERDISTE' : 'GANASTE';
  if (fin) { registro.partidas.push({ fecha: new Date().toISOString(), res: fin, jugadas: historia.length, frenos, regaladas }); guardarRegistro(); }
}
function intentar(m) {
  const e2 = hacer(est, m), come = m.alPaso ? 1 : est.t[m.a] ? VALOR[est.t[m.a].tipo] : 0;
  const mias = colgadas(e2.t).filter(c => c.blanca);
  const peor = Math.max(0, ...mias.map(c => c.gana));
  if (peor > come && final(e2) !== 'mate') { frenos++; freno = { m, est: e2, mias, pierde: peor - come }; elegida = -1; return dibujar(); }
  aplicar(m);
}
function aplicar(m) {
  if (freno) regaladas += freno.pierde;
  historia.push({ est, ultima, previa });
  est = hacer(est, m); ultima = m; elegida = -1; freno = null;
  revisarFin();
  if (fin) { guardarPartida(); return dibujar(); }
  pensando = true; dibujar();
  setTimeout(() => {
    const r = elegir(est, 3, azar);
    previa = est; est = hacer(est, r); ultima = r; pensando = false;
    revisarFin(); guardarPartida(); dibujar();
  }, 80);
}
function deshacer() {
  if (pensando || !historia.length) return;
  ({ est, ultima, previa } = historia.pop()); elegida = -1; freno = null; fin = null; guardarPartida(); dibujar();
}

// ---------- ráfagas ----------
// Cada capa tiene su pregunta. Devuelve la posición, las casillas correctas y, si hace falta, el foco.
function preparar(tipo) {
  for (let n = 0; n < 40; n++) {
    let e = posicionDePractica(azar);
    if (tipo === 1) {
      const cand = [];
      for (let i = 0; i < 64; i++) {
        const p = e.t[i];
        if (!p || (p.tipo === 'p' && azar() > 0.15)) continue;
        const ms = legalesDe({ t: e.t, turno: p.blanca, enroque: e.enroque, alPaso: -1 }, i);
        if (ms.length >= 2) cand.push({ i, ms });
      }
      if (!cand.length) continue;
      const c = cand[Math.floor(azar() * cand.length)];
      return { e, sol: new Set(c.ms.map(m => m.a)), foco: c.i };
    }
    if (tipo === 2) {
      const cand = [];
      for (let i = 0; i < 64; i++) {
        const at = [...quienesAtacan(e.t, i, true), ...quienesAtacan(e.t, i, false)];
        if (at.length >= 2) cand.push({ i, at });
      }
      if (!cand.length) continue;
      const c = cand[Math.floor(azar() * cand.length)];
      return { e, sol: new Set(c.at), foco: c.i };
    }
    if (tipo === 4) {
      e = { t: e.t, turno: true, enroque: e.enroque, alPaso: -1 };
      const caps = legales(e).filter(m => e.t[m.a]);
      if (!caps.length && n < 39) continue;
      return { e, sol: new Set(caps.map(m => m.a)), caps, foco: -1 };
    }
    const colg = colgadas(e.t);
    if (!colg.length && n < 39) continue; // siempre hay al menos una para encontrar
    return { e, sol: new Set(colg.map(c => c.i)), colg, foco: -1 };
  }
}
function tocable(i) {
  const p = raf.e.t[i];
  if (raf.tipo === 1) return i !== raf.foco;
  if (raf.tipo === 2) return !!p;
  if (raf.tipo === 4) return !!p && !p.blanca && p.tipo !== 'k';
  return !!p && p.tipo !== 'k';
}
// La primera vez de cada tipo arranca con un ejemplo resuelto; después se puede volver a ver con el botón "?".
function nuevaRafaga() { raf = { tipo: tipoRafaga, k: 0, res: [] }; rafFin = null; if (!deTipo(tipoRafaga).length) verEjemplo(); else siguientePosicion(); }
function verEjemplo() {
  let pr = preparar(raf.tipo);
  for (let n = 0; n < 30 && !pr.sol.size; n++) pr = preparar(raf.tipo);
  if (raf.fase === 'buscar') raf.k--; // la posición que estaba en juego se descarta sin contarla
  Object.assign(raf, pr, { marcadas: new Set(), malas: new Set(), fase: 'ejemplo' });
  dibujar();
}
function siguientePosicion() {
  Object.assign(raf, preparar(raf.tipo), { marcadas: new Set(), malas: new Set(), fase: 'buscar', t0: performance.now(), seg: 0 });
  raf.k++;
  dibujar();
}
function tocarEnRafaga(i) {
  if (raf.fase !== 'buscar' || !tocable(i) || raf.marcadas.has(i) || raf.malas.has(i)) return;
  if (raf.sol.has(i)) raf.marcadas.add(i); else raf.malas.add(i);
  if (raf.marcadas.size === raf.sol.size) return listo(); // las encontró todas: cierra sola
  dibujar();
}
function listo() {
  if (raf.fase === 'ejemplo') return siguientePosicion();
  if (raf.fase === 'ver') return seguir();
  raf.seg = (performance.now() - raf.t0) / 1000;
  let aciertos = raf.marcadas.size;
  if (!raf.sol.size && !raf.malas.size) aciertos = 1; // "no hay nada" también es acertar
  raf.res.push({ aciertos, faltan: raf.sol.size - raf.marcadas.size, malas: raf.malas.size, seg: raf.seg });
  raf.fase = 'ver';
  dibujar();
}
function seguir() {
  if (raf.k < POR_RAFAGA) return siguientePosicion();
  const s = raf.res.reduce((a, r) => ({ ac: a.ac + r.aciertos, to: a.to + r.aciertos + r.faltan + r.malas, seg: a.seg + r.seg }), { ac: 0, to: 0, seg: 0 });
  const antes = deTipo(raf.tipo).slice(-1)[0] || null;
  rafFin = { precision: Math.round(100 * s.ac / (s.to || 1)), seg: +(s.seg / raf.res.length).toFixed(1), antes, n: deTipo(raf.tipo).length + 1 };
  registro.rafagas.push({ fecha: new Date().toISOString(), tipo: raf.tipo, precision: rafFin.precision, seg: rafFin.seg });
  guardarRegistro();
  dibujar();
}

// ---------- lienzo ----------
const cv = document.getElementById('c'), x = cv.getContext('2d');
let W, H, S, bx, by, cel, u, ancho;
function medir() {
  const dpr = window.devicePixelRatio || 1;
  W = innerWidth; H = innerHeight;
  cv.width = W * dpr; cv.height = H * dpr;
  x.setTransform(dpr, 0, 0, dpr, 0, 0);
  dibujar();
}
const centro = i => [bx + ((i & 7) + 0.5) * cel, by + ((i >> 3) + 0.5) * cel];
function texto(s, px, py, tam, color, fuente = SANS, peso = 700, alin = 'left') {
  x.font = `${peso} ${Math.round(Math.max(13, tam))}px ${fuente}`; x.fillStyle = color; x.textAlign = alin; x.textBaseline = 'middle';
  x.fillText(s, px, py);
}
function casilla(i, relleno, borde, grosor = Math.max(3, cel * 0.045)) {
  const [cx, cy] = centro(i);
  if (relleno) { x.fillStyle = relleno; x.fillRect(cx - cel / 2, cy - cel / 2, cel, cel); }
  if (borde) { x.strokeStyle = borde; x.lineWidth = grosor; x.strokeRect(cx - cel / 2 + grosor / 2, cy - cel / 2 + grosor / 2, cel - grosor, cel - grosor); }
}

// Piezas dibujadas por código en una caja de 100, para no depender de la letra de cada aparato.
const circ = (cx, cy, r) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const BASE = 'M26 77H74V88H26Z';
const FORMAS = {
  p: [circ(50, 33, 12), 'M41 44H59L57 50C58 60 63 69 66 77H34C37 69 42 60 43 50Z', 'M29 77H71V88H29Z'],
  r: ['M29 16H39V24H45V16H55V24H61V16H71V39H29Z', 'M34 39H66L68 77H32Z', BASE],
  b: [circ(50, 13, 5), 'M50 17C64 30 63 45 55 53H45C37 45 36 30 50 17Z', 'M44 53H56C57 63 62 71 66 77H34C38 71 43 63 44 53Z', BASE],
  n: ['M32 77C32 61 40 53 46 45L35 51L27 43L40 27L43 14L51 22C67 26 73 47 68 77Z', BASE],
  q: [circ(22, 29, 5), circ(36, 21, 5), circ(50, 17, 5), circ(64, 21, 5), circ(78, 29, 5), 'M31 77L22 33L33 53L36 26L44 53L50 22L56 53L64 26L67 53L78 33L69 77Z', BASE],
  k: ['M46 8H54V15H61V23H54V40H46V23H39V15H46Z', 'M32 77C21 57 30 37 46 41H54C70 37 79 57 68 77Z', BASE],
};
const TRAZOS = {};
for (const k in FORMAS) TRAZOS[k] = FORMAS[k].map(d => new Path2D(d));
function pieza(t, i) {
  const p = t[i], [cx, cy] = centro(i);
  x.save(); x.translate(cx - cel / 2, cy - cel / 2); x.scale(cel / 100, cel / 100);
  x.lineJoin = 'round'; x.lineWidth = p.blanca ? 8 : 9; x.strokeStyle = p.blanca ? '#04080d' : '#cfeaf7';
  for (const tr of TRAZOS[p.tipo]) x.stroke(tr);
  x.fillStyle = p.blanca ? '#f2fbff' : '#0b1016';
  for (const tr of TRAZOS[p.tipo]) x.fill(tr);
  x.restore();
}
function flecha(a, b, color, grosor, guiones) {
  const [ax, ay] = centro(a), [bx2, by2] = centro(b);
  const ang = Math.atan2(by2 - ay, bx2 - ax), corte = cel * 0.36, punta = Math.max(cel * 0.2, grosor * 2.6);
  const ex = bx2 - Math.cos(ang) * corte, ey = by2 - Math.sin(ang) * corte;
  x.strokeStyle = color; x.fillStyle = color; x.lineWidth = grosor; x.lineCap = 'round';
  x.setLineDash(guiones ? [grosor * 2, grosor * 2.2] : []);
  x.beginPath(); x.moveTo(ax + Math.cos(ang) * cel * 0.3, ay + Math.sin(ang) * cel * 0.3);
  x.lineTo(ex - Math.cos(ang) * punta * 0.6, ey - Math.sin(ang) * punta * 0.6); x.stroke();
  x.setLineDash([]);
  x.beginPath(); x.moveTo(ex, ey);
  x.lineTo(ex - Math.cos(ang - 0.45) * punta, ey - Math.sin(ang - 0.45) * punta);
  x.lineTo(ex - Math.cos(ang + 0.45) * punta, ey - Math.sin(ang + 0.45) * punta);
  x.closePath(); x.fill();
  return [ex, ey];
}
function cruz(cx, cy, d, color, grosor) {
  x.strokeStyle = color; x.lineWidth = grosor; x.lineCap = 'round';
  x.beginPath(); x.moveTo(cx - d, cy - d); x.lineTo(cx + d, cy + d); x.moveTo(cx + d, cy - d); x.lineTo(cx - d, cy + d); x.stroke();
}
function tilde(cx, cy, d, color, grosor) {
  x.strokeStyle = color; x.lineWidth = grosor; x.lineCap = 'round'; x.lineJoin = 'round';
  x.beginPath(); x.moveTo(cx - d, cy); x.lineTo(cx - d * 0.25, cy + d * 0.7); x.lineTo(cx + d, cy - d * 0.7); x.stroke();
}
function aro(i, color, radio = 0.43, grosor = cel * 0.06, guiones) {
  const [cx, cy] = centro(i);
  x.strokeStyle = color; x.lineWidth = grosor; x.setLineDash(guiones ? [grosor * 1.6, grosor * 1.6] : []);
  x.beginPath(); x.arc(cx, cy, cel * radio, 0, 7); x.stroke(); x.setLineDash([]);
}
function boton(px, py, w, h, rotulo, primario, fn, apagado) {
  if (primario) { x.fillStyle = C.hielo; x.fillRect(px, py, w, h); }
  else { x.fillStyle = C.panel; x.fillRect(px, py, w, h); x.strokeStyle = apagado ? C.linea : C.lineaF; x.lineWidth = 2; x.strokeRect(px + 1, py + 1, w - 2, h - 2); }
  const base = Math.max(14, u * 0.62);
  x.font = `700 ${Math.round(base)}px ${SANS}`;
  texto(rotulo, px + w / 2, py + h / 2 + 1, base * Math.min(1, (w - 10) / x.measureText(rotulo).width), primario ? C.fondo : apagado ? '#3b5666' : C.tinta, SANS, 700, 'center');
  if (fn && !apagado) zonas.push({ x: px, y: py, w, h, fn });
}
function tablero() {
  for (let i = 0; i < 64; i++) {
    x.fillStyle = ((i >> 3) + (i & 7)) % 2 ? C.oscura : C.clara;
    x.fillRect(bx + (i & 7) * cel, by + (i >> 3) * cel, cel, cel);
  }
  const tam = Math.max(13, cel * 0.15);
  for (let k = 0; k < 8; k++) {
    texto('abcdefgh'[k], bx + (k + 0.5) * cel, by + S + tam * 0.9, tam, C.apagado, MONO, 400, 'center');
    if (ancho) texto(String(8 - k), bx - tam, by + (k + 0.5) * cel, tam, C.apagado, MONO, 400, 'center');
  }
}

// ---------- capas ----------
// Cada capa pinta lo que va debajo de las piezas al crearse y devuelve sus números y lo que va encima.
// 1: a dónde va la pieza elegida y dónde se pierde.
function capaMovilidad(e) {
  const ms = legalesDe(e, elegida).map(m => ({ m, come: !!e.t[m.a] || !!m.alPaso, pierde: saldo(e, m) < 0 }));
  return {
    filas: [[ms.filter(v => !v.pierde).length, 'SEGURAS', C.hielo], [ms.filter(v => v.pierde).length, 'SE PIERDE', C.peligro]],
    encima() {
      for (const { m, come, pierde } of ms) {
        const [cx, cy] = centro(m.a), col = pierde ? C.peligro : C.hielo;
        if (come) aro(m.a, col, 0.43, cel * 0.07);
        else if (!pierde) { x.fillStyle = col; x.beginPath(); x.arc(cx, cy, cel * 0.15, 0, 7); x.fill(); }
        if (pierde && come) {
          x.fillStyle = C.fondo; x.beginPath(); x.arc(cx + cel * 0.33, cy - cel * 0.33, cel * 0.17, 0, 7); x.fill();
          cruz(cx + cel * 0.33, cy - cel * 0.33, cel * 0.1, C.peligro, cel * 0.055);
        } else if (pierde) cruz(cx, cy, cel * 0.13, C.peligro, cel * 0.055);
      }
    },
  };
}
// 2: quién manda en cada casilla.
function capaControl(e) {
  const n = { mias: 0, suyas: 0 }, numeros = [], tam = Math.max(12, cel * 0.17);
  for (let i = 0; i < 64; i++) {
    const b = quienesAtacan(e.t, i, true).length, ng = quienesAtacan(e.t, i, false).length, neto = b - ng;
    const px = bx + (i & 7) * cel, py = by + (i >> 3) * cel;
    if (neto > 0) n.mias++; else if (neto < 0) n.suyas++;
    if (neto) {
      x.fillStyle = neto > 0 ? `rgba(92,225,255,${0.16 + 0.17 * Math.min(3, neto)})` : `rgba(255,179,71,${0.16 + 0.17 * Math.min(3, -neto)})`;
      x.fillRect(px, py, cel, cel);
    } else if (b) {
      x.save(); x.beginPath(); x.rect(px, py, cel, cel); x.clip();
      x.strokeStyle = 'rgba(216,243,255,.28)'; x.lineWidth = 2;
      for (let k = -cel; k < cel; k += cel / 6) { x.beginPath(); x.moveTo(px + k, py + cel); x.lineTo(px + k + cel, py); x.stroke(); }
      x.restore();
    }
    numeros.push({ px, py, b, ng });
  }
  return {
    filas: [[n.mias, 'CASILLAS TUYAS', C.hielo], [n.suyas, 'DEL RIVAL', C.ambar]],
    encima() {
      x.font = `700 ${Math.round(tam)}px ${MONO}`; x.textAlign = 'center'; x.textBaseline = 'middle';
      for (const { px, py, b, ng } of numeros) {
        if (b) { x.fillStyle = C.hielo; x.fillText(String(b), px + tam * 0.55, py + cel - tam * 0.7); }
        if (ng) { x.fillStyle = C.ambar; x.fillText(String(ng), px + cel - tam * 0.55, py + cel - tam * 0.7); }
      }
    },
  };
}
// 3: piezas que se pierden si no se hace nada. El cartel dice cuánto material está en juego.
function capaColgadas(lista) {
  for (const c of lista) casilla(c.i, c.blanca ? 'rgba(255,90,110,.28)' : 'rgba(47,191,113,.26)', c.blanca ? C.peligro : C.ok);
  return {
    filas: [[lista.filter(c => c.blanca).length, 'TUYAS EN RIESGO', C.peligro], [lista.filter(c => !c.blanca).length, 'PARA COMER', C.ok]],
    encima() {
      for (const c of lista) for (const a of c.at) flecha(a, c.i, c.blanca ? C.ambar : C.hielo, Math.max(3, cel * 0.06));
      const tam = Math.max(13, cel * 0.2);
      for (const c of lista) {
        const [cx, cy] = centro(c.i), col = c.blanca ? C.peligro : C.ok, an = tam * 2, al = tam * 1.5;
        // El cartel va en la esquina más lejos de los que atacan, a caballo del borde.
        let mejor = null;
        for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          const ex = cx + sx * cel / 2, ey = cy + sy * cel / 2;
          const d = Math.min(...c.at.map(a => { const [ax, ay] = centro(a); return Math.hypot(ax - ex, ay - ey); }));
          if (!mejor || d > mejor.d) mejor = { d, ex, ey };
        }
        const px = Math.max(bx + 2, Math.min(bx + S - an - 2, mejor.ex - an / 2));
        const py = Math.max(by + 2, Math.min(by + S - al - 2, mejor.ey - al / 2));
        x.fillStyle = C.fondo; x.fillRect(px, py, an, al);
        x.strokeStyle = col; x.lineWidth = 2; x.strokeRect(px, py, an, al);
        texto((c.blanca ? '\u2212' : '+') + c.gana, px + an / 2, py + al / 2 + 1, tam, col, MONO, 700, 'center');
      }
    },
  };
}
// 4: todos los jaques y capturas, tuyos y del rival.
function capaJaques(e) {
  const lista = (ee) => legales(ee).map(m => ({ m, come: !!ee.t[m.a] || !!m.alPaso, jaque: enJaque(hacer(ee, m), !ee.turno), s: saldo(ee, m) })).filter(v => v.come || v.jaque);
  const mias = lista(e), suyas = lista({ t: e.t, turno: !e.turno, enroque: e.enroque, alPaso: -1 });
  return {
    filas: [[mias.filter(v => v.jaque).length, 'JAQUES', C.hielo], [mias.filter(v => v.come).length, 'CAPTURAS', C.ok], [suyas.length, 'COME EL RIVAL', C.ambar]],
    encima() {
      const g = Math.max(3, cel * 0.045);
      for (const v of suyas) flecha(v.m.de, v.m.a, C.ambar, g * 0.8, true);
      for (const v of mias) {
        const col = !v.come ? C.hielo : v.s > 0 ? C.ok : v.s < 0 ? C.peligro : C.tinta;
        const [ex, ey] = flecha(v.m.de, v.m.a, col, g);
        if (v.jaque) {
          x.fillStyle = C.fondo; x.beginPath(); x.arc(ex, ey, cel * 0.13, 0, 7); x.fill();
          x.strokeStyle = col; x.lineWidth = 2; x.stroke();
          texto('+', ex, ey + 1, cel * 0.22, col, MONO, 700, 'center');
        }
      }
    },
  };
}
// 5: qué cambió con la última jugada del rival: a qué apunta la pieza que movió,
// qué líneas destapó y qué piezas tuyas quedaron en riesgo que antes no lo estaban.
function capaAmenaza(e) {
  const movida = ultima && e.t[ultima.a] && !e.t[ultima.a].blanca ? ultima.a : -1;
  const directas = [], destapadas = [], nuevas = [];
  if (movida >= 0 && previa) {
    for (const j of ataques(e.t, movida)) if (e.t[j] && e.t[j].blanca) directas.push(j);
    for (let j = 0; j < 64; j++) {
      if (!e.t[j] || !e.t[j].blanca) continue;
      const antes = new Set(quienesAtacan(previa.t, j, false));
      for (const a of quienesAtacan(e.t, j, false)) if (a !== movida && !antes.has(a)) destapadas.push([a, j]);
    }
    const yaEstaban = new Set(colgadas(previa.t).filter(c => c.blanca).map(c => c.i));
    for (const c of colgadas(e.t)) if (c.blanca && !yaEstaban.has(c.i)) nuevas.push(c.i);
    for (const j of nuevas) casilla(j, 'rgba(255,179,71,.3)');
  }
  return {
    filas: [[directas.length + destapadas.length, 'TE APUNTA', C.ambar], [nuevas.length, 'NUEVAS EN RIESGO', C.peligro]],
    encima() {
      const g = Math.max(3, cel * 0.07);
      for (const j of directas) flecha(movida, j, C.ambar, g);
      for (const [a, j] of destapadas) flecha(a, j, C.ambar, g, true);
      for (const j of nuevas) aro(j, C.peligro, 0.46, cel * 0.06, true);
      if (movida >= 0) aro(movida, C.ambar, 0.46, cel * 0.05);
    },
  };
}
// 6: clavadas y enfiladas. Línea desde la pieza que mira, aro en la de adelante, punto en la de atrás.
function capaRayos(e) {
  const rs = rayosX(e.t);
  return {
    filas: [[rs.filter(r => r.blanca).length, 'RAYOS TUYOS', C.hielo], [rs.filter(r => !r.blanca).length, 'DEL RIVAL', C.ambar]],
    encima() {
      for (const r of rs) {
        const col = r.blanca ? C.hielo : C.ambar, [ax, ay] = centro(r.de), [bx2, by2] = centro(r.b);
        x.strokeStyle = col; x.lineWidth = Math.max(3, cel * 0.05); x.lineCap = 'round';
        x.setLineDash(r.tipo === 'enfilada' ? [cel * 0.12, cel * 0.12] : []);
        x.beginPath(); x.moveTo(ax, ay); x.lineTo(bx2, by2); x.stroke(); x.setLineDash([]);
        aro(r.a, col, 0.44, cel * 0.07);
        x.fillStyle = col; x.beginPath(); x.arc(bx2, by2, cel * 0.12, 0, 7); x.fill();
      }
    },
  };
}
// 7: peones pasados (flecha verde), débiles (barra roja) y columnas sin peones.
function capaEstructura(e) {
  const { lista, abiertas } = peones(e.t);
  for (const f of abiertas) { x.fillStyle = 'rgba(92,225,255,.13)'; x.fillRect(bx + f * cel, by, cel, S); }
  const debil = p => p.aislado || p.doblado;
  return {
    filas: [[lista.filter(p => p.blanca && p.pasado).length, 'PASADOS TUYOS', C.ok], [lista.filter(p => !p.blanca && p.pasado).length, 'PASADOS RIVAL', C.ambar],
      [lista.filter(p => p.blanca && debil(p)).length, 'DÉBILES TUYOS', C.peligro], [abiertas.length, 'COLUMNAS ABIERTAS', C.hielo]],
    encima() {
      for (const p of lista) {
        const [cx, cy] = centro(p.i), d = p.blanca ? -1 : 1;
        if (debil(p)) { x.fillStyle = C.peligro; x.fillRect(cx - cel * 0.3, cy + cel * 0.4, cel * 0.6, Math.max(3, cel * 0.06)); }
        if (p.pasado) {
          x.fillStyle = p.blanca ? C.ok : C.ambar;
          x.beginPath(); x.moveTo(cx + cel * 0.34, cy + d * cel * 0.36); x.lineTo(cx + cel * 0.2, cy + d * cel * 0.14); x.lineTo(cx + cel * 0.48, cy + d * cel * 0.14); x.closePath(); x.fill();
        }
      }
    },
  };
}

// ---------- registro en pantalla ----------
function curva(px, py, w, h, valores, color) {
  x.strokeStyle = C.linea; x.lineWidth = 1;
  for (const v of [0, 0.5, 1]) { x.beginPath(); x.moveTo(px, py + h * v); x.lineTo(px + w, py + h * v); x.stroke(); }
  if (!valores.length) return;
  const pts = valores.map((v, k) => [px + (valores.length === 1 ? w / 2 : w * k / (valores.length - 1)), py + h * (1 - v / 100)]);
  x.strokeStyle = color; x.lineWidth = Math.max(2, u * 0.1); x.lineJoin = 'round';
  x.beginPath(); pts.forEach(([a, b], k) => k ? x.lineTo(a, b) : x.moveTo(a, b)); x.stroke();
  x.fillStyle = color;
  for (const [a, b] of pts) { x.beginPath(); x.arc(a, b, Math.max(3, u * 0.14), 0, 7); x.fill(); }
}
function pantallaRegistro() {
  x.fillStyle = C.panel; x.fillRect(bx, by, S, S);
  const alto = S / 5, m = S * 0.04;
  for (let k = 0; k < 4; k++) {
    const lista = deTipo(k + 1).slice(-20), y = by + k * alto, ult = lista[lista.length - 1];
    x.strokeStyle = C.linea; x.lineWidth = 1; x.beginPath(); x.moveTo(bx, y + alto); x.lineTo(bx + S, y + alto); x.stroke();
    texto((k + 1) + ' · ' + CAPAS[k], bx + m, y + alto * 0.2, S * 0.032, C.apagado, SANS, 700);
    curva(bx + m, y + alto * 0.36, S * 0.58, alto * 0.54, lista.map(r => r.precision), C.hielo);
    texto(ult ? ult.precision + '%' : '\u2013', bx + S - m, y + alto * 0.42, S * 0.075, ult ? (ult.precision >= 90 ? C.ok : C.tinta) : C.lineaF, MONO, 700, 'right');
    if (ult) texto(ult.seg + ' s · ' + deTipo(k + 1).length + ' ráf.', bx + S - m, y + alto * 0.76, S * 0.03, C.apagado, MONO, 400, 'right');
  }
  const ps = registro.partidas, y = by + 4 * alto;
  const cuenta = r => ps.filter(p => p.res === r).length;
  texto('PARTIDAS', bx + m, y + alto * 0.2, S * 0.032, C.apagado, SANS, 700);
  texto(cuenta('GANASTE') + ' G   ' + cuenta('PERDISTE') + ' P   ' + cuenta('TABLAS') + ' T', bx + m, y + alto * 0.6, S * 0.06, C.tinta, MONO, 700);
  const ult5 = ps.slice(-5), reg = ult5.length ? (ult5.reduce((s, p) => s + p.regaladas, 0) / ult5.length).toFixed(1) : '\u2013';
  texto(reg, bx + S - m, y + alto * 0.42, S * 0.075, C.peligro, MONO, 700, 'right');
  texto('regalado por partida', bx + S - m, y + alto * 0.76, S * 0.03, C.apagado, MONO, 400, 'right');
}
function copiarRegistro() {
  const s = JSON.stringify(registro);
  const fin2 = ok => { aviso = ok ? 'COPIADO' : 'NO SE PUDO'; dibujar(); setTimeout(() => { aviso = ''; dibujar(); }, 1600); };
  if (navigator.clipboard) navigator.clipboard.writeText(s).then(() => fin2(true), () => fin2(false)); else fin2(false);
}
function traerRegistro() {
  const s = prompt('Pegá acá el registro copiado en el otro aparato');
  if (!s) return;
  try {
    const r = JSON.parse(s);
    if (!Array.isArray(r.rafagas) || !Array.isArray(r.partidas)) throw 0;
    const clave = v => v.fecha, ya = new Set([...registro.rafagas, ...registro.partidas].map(clave));
    registro.rafagas.push(...r.rafagas.filter(v => !ya.has(clave(v)))); registro.partidas.push(...r.partidas.filter(v => !ya.has(clave(v))));
    registro.rafagas.sort((a, b) => a.fecha < b.fecha ? -1 : 1); registro.partidas.sort((a, b) => a.fecha < b.fecha ? -1 : 1);
    guardarRegistro(); aviso = 'SUMADO';
  } catch (e) { aviso = 'NO ES UN REGISTRO'; }
  dibujar(); setTimeout(() => { aviso = ''; dibujar(); }, 1600);
}

// ---------- pantalla ----------
// Reparte las filas de números en el alto que haya, achicando si son muchas.
function filas(P, y, yFin, lista) {
  if (!lista.length) return;
  const cols = ancho ? 1 : 2, renglones = Math.ceil(lista.length / cols), w = P.w / cols;
  const paso = Math.max(20, Math.min(u * 1.95, (yFin - y) / renglones)), num = Math.min(u * 1.6, paso * 0.8);
  lista.forEach(([n, rotulo, color], k) => {
    const px = P.x + (k % cols) * w, py = y + Math.floor(k / cols) * paso + paso / 2;
    texto(String(n), px, py, num, color, MONO, 700);
    const tam = Math.min(u * 0.64, paso * 0.5), dx = Math.max(num * 1.7, String(n).length * num * 0.62 + 8);
    x.font = `600 ${Math.round(Math.max(13, tam))}px ${SANS}`;
    const cabe = (w - dx - 8) / (x.measureText(rotulo).width || 1);
    if (cabe < 1) { x.save(); x.translate(px + dx, py + 1); x.scale(Math.max(0.7, cabe), 1); texto(rotulo, 0, 0, tam, C.tinta, SANS, 600); x.restore(); }
    else texto(rotulo, px + dx, py + 1, tam, C.tinta, SANS, 600);
  });
}

// Texto corrido partido en renglones que entran en el ancho. Devuelve dónde termina.
function parrafo(s, px, y, w, tam, color) {
  tam = Math.max(14, tam);
  x.font = `600 ${Math.round(tam)}px ${SANS}`;
  const lineas = []; let linea = '';
  for (const pal of s.split(' ')) {
    const prueba = linea ? linea + ' ' + pal : pal;
    if (x.measureText(prueba).width > w && linea) { lineas.push(linea); linea = pal; } else linea = prueba;
  }
  if (linea) lineas.push(linea);
  lineas.forEach((l, k) => texto(l, px, y + tam * 0.6 + k * tam * 1.3, tam, color, SANS, 600));
  return y + lineas.length * tam * 1.3;
}

function dibujar() {
  if (!W) return;
  x.fillStyle = C.fondo; x.fillRect(0, 0, W, H);
  zonas = [];
  ancho = W > H * 1.35;
  u = Math.max(22, Math.min(W, H) / 36);
  let P;
  if (ancho) {
    S = Math.floor(Math.min(H - u * 3.4, W - u * 30) / 8) * 8;
    bx = Math.round((W - S) / 2); by = Math.round((H - S) / 2 - u * 0.4);
    P = { x: bx + S + u * 2, y: by, w: W - (bx + S + u * 2) - u * 1.5, h: S };
  } else {
    S = Math.floor(Math.min(W - 16, H * 0.54) / 8) * 8;
    bx = Math.round((W - S) / 2); by = 8;
    P = { x: bx, y: by + S + u * 3.6, w: S, h: H - (by + S + u * 3.6) - 10 };
  }
  cel = S / 8;

  const enRafaga = modo === 'rafaga', enRegistro = modo === 'registro';
  const e = enRafaga ? raf.e : freno ? freno.est : est;
  const hechas = [];
  if (enRegistro) pantallaRegistro();
  else {
    tablero();
    if (!enRafaga) {
      if (ultima) for (const c of [ultima.de, ultima.a]) casilla(c, e.t[ultima.a] && e.t[ultima.a].blanca ? 'rgba(92,225,255,.13)' : 'rgba(255,179,71,.2)');
      if (freno) { casilla(freno.m.de, 'rgba(92,225,255,.13)'); casilla(freno.m.a, 'rgba(92,225,255,.13)'); hechas.push(capaColgadas(freno.mias)); }
      else if (!pensando && !fin) {
        if (capas.has(7)) hechas.push(capaEstructura(e));
        if (capas.has(2)) hechas.push(capaControl(e));
        if (capas.has(3)) hechas.push(capaColgadas(colgadas(e.t)));
        if (capas.has(5)) hechas.push(capaAmenaza(e));
        if (capas.has(6)) hechas.push(capaRayos(e));
        if (capas.has(4)) hechas.push(capaJaques(e));
        if (elegida >= 0) { casilla(elegida, 'rgba(92,225,255,.22)', C.hielo); if (capas.has(1)) hechas.push(capaMovilidad(e)); }
      }
    } else {
      if (raf.foco >= 0) casilla(raf.foco, 'rgba(92,225,255,.25)', C.hielo);
      for (const i of raf.marcadas) casilla(i, 'rgba(47,191,113,.26)', C.ok);
      for (const i of raf.malas) casilla(i, 'rgba(255,90,110,.2)');
      if (raf.fase === 'ver' || raf.fase === 'ejemplo') {
        const faltan = [...raf.sol].filter(i => !raf.marcadas.has(i)), ej = raf.fase === 'ejemplo';
        if (raf.tipo === 3) hechas.push(capaColgadas(raf.colg.filter(c => !raf.marcadas.has(c.i))));
        else for (const i of faltan) casilla(i, ej ? 'rgba(47,191,113,.26)' : 'rgba(255,90,110,.28)', ej ? C.ok : C.peligro);
      }
    }
    for (let i = 0; i < 64; i++) if (e.t[i]) pieza(e.t, i);
    for (const h of hechas) h.encima();
    if (enRafaga) {
      if (raf.fase === 'ver' || raf.fase === 'ejemplo') {
        const g = Math.max(3, cel * 0.05), ej = raf.fase === 'ejemplo';
        if (raf.tipo === 2) for (const a of raf.sol) flecha(a, raf.foco, e.t[a].blanca ? C.hielo : C.ambar, g);
        if (raf.tipo === 4) for (const m of raf.caps) flecha(m.de, m.a, C.hielo, g);
        if (raf.tipo === 1) for (const i of raf.sol) if (!raf.marcadas.has(i) && !e.t[i]) { const [cx, cy] = centro(i); x.fillStyle = ej ? C.ok : C.peligro; x.beginPath(); x.arc(cx, cy, cel * 0.13, 0, 7); x.fill(); }
      }
      for (const i of raf.marcadas) { const [cx, cy] = centro(i); tilde(cx + cel * 0.3, cy - cel * 0.3, cel * 0.11, C.ok, cel * 0.06); }
      for (const i of raf.malas) { const [cx, cy] = centro(i); cruz(cx + cel * 0.32, cy - cel * 0.32, cel * 0.09, C.peligro, cel * 0.06); }
    }
  }
  x.strokeStyle = C.lineaF; x.lineWidth = 2; x.strokeRect(bx - 1, by - 1, S + 2, S + 2);

  // riel: en partida prende y apaga capas; en ráfaga elige qué capa se practica
  const sep = u * (ancho ? 0.4 : 0.25);
  const lado = ancho ? Math.min(u * 2.6, (S - 6 * sep) / 7) : (S - 6 * sep) / 7, al = ancho ? lado : Math.min(lado, u * 1.9);
  CAPAS.forEach((_, k) => {
    const n = k + 1, rx = ancho ? bx - u * 2.6 - lado : bx + k * (lado + sep), ry = ancho ? by + k * (lado + sep) : by + S + u * 1.25;
    const hay = enRafaga ? n <= 4 : !enRegistro, activa = hay && (enRafaga ? tipoRafaga === n : capas.has(n));
    x.fillStyle = activa ? C.hielo : C.panel; x.fillRect(rx, ry, lado, al);
    x.strokeStyle = activa ? C.hielo : hay ? C.lineaF : C.linea; x.lineWidth = 2; x.strokeRect(rx + 1, ry + 1, lado - 2, al - 2);
    texto(String(n), rx + lado / 2, ry + al / 2 + 1, al * 0.5, activa ? C.fondo : hay ? C.tinta : '#3b5666', MONO, 700, 'center');
    if (n <= 4 && dominada(n)) tilde(rx + lado - al * 0.24, ry + al * 0.24, al * 0.11, activa ? C.fondo : C.ok, Math.max(2, al * 0.07));
    if (hay) zonas.push({ x: rx, y: ry, w: lado, h: al, fn: () => {
      if (enRafaga) { tipoRafaga = n; guardarPartida(); nuevaRafaga(); }
      else { capas.has(n) ? capas.delete(n) : capas.add(n); guardarPartida(); dibujar(); }
    } });
  });

  // panel: solapas
  const hs = u * 1.5, gs = u * 0.3, ws = (P.w - gs * 2) / 3;
  boton(P.x, P.y, ws, hs, 'PARTIDA', modo === 'partida', () => { modo = 'partida'; dibujar(); });
  boton(P.x + ws + gs, P.y, ws, hs, 'RÁFAGA', enRafaga, () => { modo = 'rafaga'; if (!raf) nuevaRafaga(); else dibujar(); });
  boton(P.x + (ws + gs) * 2, P.y, ws, hs, 'REGISTRO', enRegistro, () => { modo = 'registro'; dibujar(); });
  const hb = u * 1.8, yB = P.y + P.h - hb, wb = (P.w - gs) / 2;
  const tt = ancho ? u * 1.5 : u * 1.15, yT = P.y + hs + tt * 0.95, yF = yT + tt * 0.9, yFin = yB - u * 0.4;
  const titulo = s => {
    x.font = `800 ${Math.round(tt)}px ${SANS}`;
    texto(s, P.x, yT, tt * Math.min(1, P.w / x.measureText(s).width), C.tinta, SANS, 800);
  };
  // Número grande con su rótulo al lado, puesto después de medir el número.
  const grande = (num, rotulo, y, color, antes, mejoro) => {
    const tam = ancho ? u * 2.2 : u * 1.6;
    texto(num, P.x, y, tam, color, MONO, 700);
    const dx = x.measureText(num).width + u * 0.7;
    texto(rotulo, P.x + dx, y - (antes ? u * 0.4 : 0), u * 0.64, C.tinta, SANS, 600);
    if (antes) texto(antes + ' \u2192 ' + num, P.x + dx, y + u * 0.5, u * 0.62, mejoro ? C.ok : C.peligro, MONO, 700);
  };
  const pasoG = ancho ? u * 3.2 : u * 2.2;

  if (modo === 'partida') {
    if (freno) {
      titulo('¿SEGURO?');
      filas(P, yF, yFin, [['\u2212' + freno.pierde, 'PERDÉS', C.peligro]]);
      boton(P.x, yB, wb, hb, 'VOLVER', true, () => { freno = null; dibujar(); });
      boton(P.x + wb + gs, yB, wb, hb, 'JUGAR IGUAL', false, () => aplicar(freno.m));
    } else {
      titulo(fin || (pensando ? 'PIENSA…' : enJaque(est, true) ? 'JAQUE' : 'TE TOCA'));
      const lista = [];
      for (const h of hechas) lista.push(...h.filas);
      filas(P, yF, yFin, lista);
      boton(P.x, yB, wb, hb, 'DESHACER', false, deshacer, !historia.length || pensando);
      boton(P.x + wb + gs, yB, wb, hb, 'NUEVA', !!fin, nuevaPartida);
    }
  } else if (enRegistro) {
    titulo(aviso || 'REGISTRO');
    grande(String(diasSeguidos()), 'DÍAS SEGUIDOS', yF + pasoG * 0.5, C.hielo);
    grande(String(registro.rafagas.length), 'RÁFAGAS', yF + pasoG * 1.5, C.tinta);
    if (ancho) grande(String(registro.partidas.length), 'PARTIDAS', yF + pasoG * 2.5, C.tinta);
    boton(P.x, yB, wb, hb, 'COPIAR', false, copiarRegistro);
    boton(P.x + wb + gs, yB, wb, hb, 'TRAER', false, traerRegistro);
  } else if (rafFin) {
    titulo(CAPAS[raf.tipo - 1] + ' ' + rafFin.n);
    const a = rafFin.antes;
    grande(rafFin.precision + '%', 'ACIERTO', yF + pasoG * 0.5, C.hielo, a && a.precision + '%', a && rafFin.precision >= a.precision);
    grande(rafFin.seg + ' s', 'POR POSICIÓN', yF + pasoG * 1.5, C.tinta, a && a.seg + ' s', a && rafFin.seg <= a.seg);
    boton(P.x, yB, P.w, hb, 'OTRA', true, nuevaRafaga);
  } else {
    const ej = raf.fase === 'ejemplo', tp = u * 0.62;
    titulo(ej ? 'EJEMPLO · ' + PREGUNTA[raf.tipo] : PREGUNTA[raf.tipo]);
    let y = yT + tt * 0.75;
    y = parrafo('Sos las blancas, las de abajo. ' + AYUDA[raf.tipo] + (ej ? '' : raf.sol.size === 1 ? ' Hay una sola.' : ' Hay ' + raf.sol.size + '.'), P.x, y, P.w, tp, raf.fase === 'buscar' ? C.tinta : C.apagado);
    if (raf.fase !== 'buscar') y = parrafo((ej ? 'Así se ve la respuesta. ' : '') + LEYENDA[raf.tipo], P.x, y + tp * 0.5, P.w, tp, C.tinta);
    if (ej) boton(P.x, yB, P.w, hb, 'EMPEZAR', true, listo);
    else {
      const seg = raf.fase === 'buscar' ? (performance.now() - raf.t0) / 1000 : raf.seg;
      const s = raf.res.reduce((a2, r) => ({ ac: a2.ac + r.aciertos, mal: a2.mal + r.faltan + r.malas }), { ac: 0, mal: 0 });
      filas(P, y + u * 0.5, yFin, [[raf.marcadas.size + '/' + raf.sol.size, 'ENCONTRADAS', C.hielo], [raf.k + '/' + POR_RAFAGA, 'POSICIÓN', C.tinta], [seg.toFixed(0), 'SEGUNDOS', C.apagado], [s.ac, 'BIEN', C.ok], [s.mal, 'MAL', C.peligro]]);
      boton(P.x, yB, hb, hb, '?', false, verEjemplo);
      boton(P.x + hb + gs, yB, P.w - hb - gs, hb, raf.fase === 'buscar' ? 'NO LAS VEO' : 'SIGUE', raf.fase !== 'buscar', listo);
    }
  }
  if (ancho) texto('hecho por Kvothesson', P.x, H - u * 0.9, u * 0.5, '#4a7084', MONO, 400);
}

// ---------- manos ----------
cv.addEventListener('click', ev => {
  const z = zonas.find(z => ev.clientX >= z.x && ev.clientX < z.x + z.w && ev.clientY >= z.y && ev.clientY < z.y + z.h);
  if (z) return z.fn();
  const f = Math.floor((ev.clientX - bx) / cel), r = Math.floor((ev.clientY - by) / cel);
  if (r < 0 || r > 7 || f < 0 || f > 7 || modo === 'registro') return;
  const i = r * 8 + f;
  if (modo === 'rafaga') { if (!rafFin) tocarEnRafaga(i); return; }
  if (freno || pensando || fin) return;
  const m = elegida >= 0 && legalesDe(est, elegida).find(m => m.a === i);
  if (m) return intentar(m);
  elegida = est.t[i] && est.t[i].blanca && i !== elegida ? i : -1;
  dibujar();
});
addEventListener('keydown', ev => {
  if (modo === 'rafaga') { if (ev.key === ' ' || ev.key === 'Enter') { ev.preventDefault(); rafFin ? nuevaRafaga() : listo(); } return; }
  if (modo !== 'partida') return;
  if (freno) { if (ev.key === 'Escape') { freno = null; dibujar(); } else if (ev.key === 'Enter') aplicar(freno.m); return; }
  if (+ev.key >= 1 && +ev.key <= 7) { capas.has(+ev.key) ? capas.delete(+ev.key) : capas.add(+ev.key); guardarPartida(); dibujar(); }
  if (ev.key === 'Backspace') deshacer();
});
addEventListener('resize', medir);
setInterval(() => { if (modo === 'rafaga' && raf && !rafFin && raf.fase === 'buscar') dibujar(); }, 250);

// Atajos por URL para llegar a una pantalla puntual:
// ?demo=freno | jugada | rafaga | rafaga-ejemplo | rafaga-ver | fin | registro, con ?tipo=1..4 para la ráfaga.
if (q.get('elegida')) elegida = +q.get('elegida');
if (q.get('tipo')) tipoRafaga = +q.get('tipo');
cargarPartida();
medir();
if (demo === 'freno') { est = leerFEN('r1bq1rk1/ppp2ppp/2n2n2/2bpp1B1/2B1P3/2NP1N2/PPP2PPP/R2Q1RK1 w - - 0 7'); intentar({ de: 45, a: 28 }); }
else if (demo === 'jugada') intentar({ de: 52, a: 36 });
else if (demo && demo.startsWith('rafaga')) {
  modo = 'rafaga'; nuevaRafaga(); if (demo !== 'rafaga-ejemplo') listo();
  if (demo === 'rafaga-ver') { const [a] = raf.sol; if (a !== undefined) tocarEnRafaga(a); for (let i = 0; i < 64; i++) if (tocable(i) && !raf.sol.has(i)) { tocarEnRafaga(i); break; } listo(); }
} else if (demo === 'fin') { modo = 'rafaga'; nuevaRafaga(); listo(); raf.fase = 'ver'; rafFin = { precision: 78, seg: 9.4, antes: { precision: 64, seg: 12.1 }, n: 2 }; dibujar(); }
else if (demo === 'registro') {
  const f = k => new Date(Date.now() - k * 86400000).toISOString();
  registro = { rafagas: [], partidas: [{ fecha: f(2), res: 'PERDISTE', regaladas: 9 }, { fecha: f(1), res: 'PERDISTE', regaladas: 5 }, { fecha: f(0), res: 'GANASTE', regaladas: 2 }] };
  [[3, [48, 55, 61, 58, 70, 74, 83, 91, 92, 95]], [1, [70, 82, 88, 93]], [2, [40, 52, 49, 63]], [4, [66]]].forEach(([tipo, vs]) => vs.forEach((v, k) => registro.rafagas.push({ fecha: f(Math.max(0, 3 - k)), tipo, precision: v, seg: +(14 - k * 0.8).toFixed(1) })));
  modo = 'registro'; dibujar();
}
// Para probar sin manos desde la consola.
window.vision = { get est() { return est; }, get raf() { return raf; }, get registro() { return registro; }, intentar, aplicar, listo, nuevaRafaga };
