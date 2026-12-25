// Reglas del ajedrez, cálculo de piezas colgadas y un rival sencillo.
// Sin dependencias: anda igual en el navegador (window.R) y en node (require).
(function (g) {
  const VALOR = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
  const INICIO = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const SALTOS = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
  const RECTAS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  const TODAS = [...RECTAS, ...DIAG];
  const dentro = (r, f) => r >= 0 && r < 8 && f >= 0 && f < 8;

  // Casilla 0 = a8, 63 = h1. turno true = juegan blancas.
  function leerFEN(fen) {
    const [pos, turno = 'w', enr = '-', ap = '-'] = fen.trim().split(/\s+/);
    const t = new Array(64).fill(null);
    pos.split('/').forEach((fila, r) => {
      let f = 0;
      for (const ch of fila) {
        if (/\d/.test(ch)) f += +ch;
        else { t[r * 8 + f] = { tipo: ch.toLowerCase(), blanca: ch !== ch.toLowerCase() }; f++; }
      }
    });
    return {
      t, turno: turno === 'w',
      enroque: { K: enr.includes('K'), Q: enr.includes('Q'), k: enr.includes('k'), q: enr.includes('q') },
      alPaso: ap === '-' ? -1 : (8 - +ap[1]) * 8 + 'abcdefgh'.indexOf(ap[0]),
    };
  }

  // Casillas que una pieza ataca. Incluye las ocupadas por piezas propias: eso es defender.
  function ataques(t, i) {
    const p = t[i], r = i >> 3, f = i & 7, out = [];
    if (!p) return out;
    const paso = (dirs, largo) => {
      for (const [dr, df] of dirs) {
        let rr = r + dr, ff = f + df;
        while (dentro(rr, ff)) {
          out.push(rr * 8 + ff);
          if (!largo || t[rr * 8 + ff]) break;
          rr += dr; ff += df;
        }
      }
    };
    switch (p.tipo) {
      case 'p': { const d = p.blanca ? -1 : 1; for (const df of [-1, 1]) if (dentro(r + d, f + df)) out.push((r + d) * 8 + f + df); break; }
      case 'n': paso(SALTOS, false); break;
      case 'k': paso(TODAS, false); break;
      case 'b': paso(DIAG, true); break;
      case 'r': paso(RECTAS, true); break;
      case 'q': paso(TODAS, true); break;
    }
    return out;
  }
  function quienesAtacan(t, casilla, blancas) {
    const out = [];
    for (let i = 0; i < 64; i++) if (t[i] && t[i].blanca === blancas && ataques(t, i).includes(casilla)) out.push(i);
    return out;
  }
  function atacada(t, casilla, porBlancas) {
    for (let i = 0; i < 64; i++) if (t[i] && t[i].blanca === porBlancas && ataques(t, i).includes(casilla)) return true;
    return false;
  }
  function rey(t, blanca) {
    for (let i = 0; i < 64; i++) if (t[i] && t[i].tipo === 'k' && t[i].blanca === blanca) return i;
    return -1;
  }
  const enJaque = (est, blanca) => { const k = rey(est.t, blanca); return k >= 0 && atacada(est.t, k, !blanca); };

  // Jugadas de una pieza sin mirar si el rey propio queda en jaque.
  function seudo(est, i) {
    const t = est.t, p = t[i], out = [];
    if (!p) return out;
    const r = i >> 3, f = i & 7;
    if (p.tipo === 'p') {
      const d = p.blanca ? -1 : 1, inicio = p.blanca ? 6 : 1, corona = p.blanca ? 0 : 7;
      const pon = (a, extra) => out.push(Object.assign({ de: i, a }, (a >> 3) === corona ? { promo: 'q' } : null, extra));
      if (dentro(r + d, f) && !t[(r + d) * 8 + f]) {
        pon((r + d) * 8 + f);
        if (r === inicio && !t[(r + 2 * d) * 8 + f]) pon((r + 2 * d) * 8 + f);
      }
      for (const j of ataques(t, i)) {
        if (t[j] && t[j].blanca !== p.blanca) pon(j);
        else if (j === est.alPaso && !t[j]) pon(j, { alPaso: true });
      }
      return out;
    }
    for (const j of ataques(t, i)) if (!t[j] || t[j].blanca !== p.blanca) out.push({ de: i, a: j });
    if (p.tipo === 'k') {
      const base = p.blanca ? 60 : 4, e = est.enroque, ene = !p.blanca;
      if (i === base && !atacada(t, base, ene)) {
        const corto = p.blanca ? e.K : e.k, largo = p.blanca ? e.Q : e.q;
        const torre = j => t[j] && t[j].tipo === 'r' && t[j].blanca === p.blanca;
        if (corto && torre(base + 3) && !t[base + 1] && !t[base + 2] && !atacada(t, base + 1, ene) && !atacada(t, base + 2, ene))
          out.push({ de: i, a: base + 2, enroque: 'corto' });
        if (largo && torre(base - 4) && !t[base - 1] && !t[base - 2] && !t[base - 3] && !atacada(t, base - 1, ene) && !atacada(t, base - 2, ene))
          out.push({ de: i, a: base - 2, enroque: 'largo' });
      }
    }
    return out;
  }

  function hacer(est, m) {
    const t = est.t.slice(), p = t[m.de], e = Object.assign({}, est.enroque);
    t[m.a] = m.promo ? { tipo: m.promo, blanca: p.blanca } : p;
    t[m.de] = null;
    if (m.alPaso) t[(m.de >> 3) * 8 + (m.a & 7)] = null;
    if (m.enroque === 'corto') { t[m.a - 1] = t[m.a + 1]; t[m.a + 1] = null; }
    if (m.enroque === 'largo') { t[m.a + 1] = t[m.a - 2]; t[m.a - 2] = null; }
    if (p.tipo === 'k') { if (p.blanca) e.K = e.Q = false; else e.k = e.q = false; }
    for (const c of [m.de, m.a]) {
      if (c === 63) e.K = false; if (c === 56) e.Q = false;
      if (c === 7) e.k = false; if (c === 0) e.q = false;
    }
    const doble = p.tipo === 'p' && Math.abs(m.a - m.de) === 16;
    return { t, turno: !est.turno, enroque: e, alPaso: doble ? (m.a + m.de) / 2 : -1 };
  }
  function legalesDe(est, i) {
    const p = est.t[i];
    if (!p || p.blanca !== est.turno) return [];
    return seudo(est, i).filter(m => !enJaque(hacer(est, m), p.blanca));
  }
  function legales(est) {
    const out = [];
    for (let i = 0; i < 64; i++) if (est.t[i] && est.t[i].blanca === est.turno) out.push(...legalesDe(est, i));
    return out;
  }
  // 'mate', 'ahogado' o null.
  function final(est) {
    if (legales(est).length) return null;
    return enJaque(est, est.turno) ? 'mate' : 'ahogado';
  }

  // Cambio de piezas en una casilla: cuánto material gana el bando que empieza comiendo.
  // Siempre come con la pieza más barata y cada bando puede frenar cuando le conviene.
  function cambio(t, casilla, blancas) {
    if (!t[casilla]) return 0;
    let mejor = -1, mv = 1e9;
    for (let i = 0; i < 64; i++) {
      const p = t[i];
      if (p && p.blanca === blancas && VALOR[p.tipo] < mv && ataques(t, i).includes(casilla)) { mejor = i; mv = VALOR[p.tipo]; }
    }
    if (mejor < 0) return 0;
    const gana = VALOR[t[casilla].tipo], c = t.slice();
    c[casilla] = c[mejor]; c[mejor] = null;
    return Math.max(0, gana - cambio(c, casilla, !blancas));
  }
  // Piezas que el otro bando puede comer ganando material.
  function colgadas(t) {
    const out = [];
    for (let i = 0; i < 64; i++) {
      const p = t[i];
      if (!p || p.tipo === 'k') continue;
      const gana = cambio(t, i, !p.blanca);
      if (gana > 0) out.push({ i, gana, blanca: p.blanca, at: quienesAtacan(t, i, !p.blanca), def: quienesAtacan(t, i, p.blanca) });
    }
    return out;
  }
  // Material que deja una jugada mirando solo la casilla de llegada: positivo gana, negativo pierde.
  function saldo(est, m) {
    const come = m.alPaso ? 1 : est.t[m.a] ? VALOR[est.t[m.a].tipo] : 0;
    const e2 = hacer(est, m);
    return come - cambio(e2.t, m.a, e2.turno);
  }

  // Rayos X: una pieza de línea que mira a través de otra. Clavada: la de adelante no se puede
  // mover sin regalar la de atrás. Enfilada: la de adelante vale más y al correrse regala la de atrás.
  function rayosX(t) {
    const out = [];
    for (let i = 0; i < 64; i++) {
      const p = t[i];
      if (!p || !'brq'.includes(p.tipo)) continue;
      const dirs = p.tipo === 'b' ? DIAG : p.tipo === 'r' ? RECTAS : TODAS;
      for (const [dr, df] of dirs) {
        let r = (i >> 3) + dr, f = (i & 7) + df, a = -1, b = -1;
        while (dentro(r, f)) {
          const j = r * 8 + f;
          if (t[j]) { if (a < 0) a = j; else { b = j; break; } }
          r += dr; f += df;
        }
        if (a < 0 || b < 0) continue;
        const A = t[a], B = t[b], vp = VALOR[p.tipo];
        if (A.blanca === p.blanca || B.blanca === p.blanca || A.tipo === 'k') continue;
        const suelta = j => quienesAtacan(t, j, t[j].blanca).length === 0;
        if (B.tipo === 'k' || (VALOR[B.tipo] > VALOR[A.tipo] && (VALOR[B.tipo] > vp || suelta(b))))
          out.push({ de: i, a, b, tipo: 'clavada', blanca: p.blanca });
        else if (VALOR[A.tipo] > VALOR[B.tipo] && VALOR[A.tipo] > vp && (VALOR[B.tipo] > vp || suelta(b)))
          out.push({ de: i, a, b, tipo: 'enfilada', blanca: p.blanca });
      }
    }
    return out;
  }
  // Estructura de peones: pasados, aislados, doblados y columnas sin peones.
  function peones(t) {
    const cols = Array.from({ length: 8 }, () => ({ b: [], n: [] }));
    for (let i = 0; i < 64; i++) if (t[i] && t[i].tipo === 'p') cols[i & 7][t[i].blanca ? 'b' : 'n'].push(i >> 3);
    const lista = [];
    for (let i = 0; i < 64; i++) {
      const p = t[i];
      if (!p || p.tipo !== 'p') continue;
      const r = i >> 3, f = i & 7, lado = p.blanca ? 'b' : 'n', otro = p.blanca ? 'n' : 'b';
      const hay = c => cols[c] && cols[c][lado].length > 0;
      lista.push({
        i, blanca: p.blanca,
        doblado: cols[f][lado].length > 1,
        aislado: !hay(f - 1) && !hay(f + 1),
        pasado: [f - 1, f, f + 1].every(c => !cols[c] || cols[c][otro].every(rr => p.blanca ? rr >= r : rr <= r)),
      });
    }
    const abiertas = [];
    cols.forEach((c, f) => { if (!c.b.length && !c.n.length) abiertas.push(f); });
    return { lista, abiertas };
  }

  // ---------- rival ----------
  function evaluar(t) {
    let s = 0;
    for (let i = 0; i < 64; i++) {
      const p = t[i];
      if (!p) continue;
      const r = i >> 3, f = i & 7;
      let v = p.tipo === 'k' ? 0 : VALOR[p.tipo] * 100;
      const centro = 3.5 - Math.max(Math.abs(r - 3.5), Math.abs(f - 3.5));
      if (p.tipo === 'n' || p.tipo === 'b') v += centro * 8;
      if (p.tipo === 'p') v += centro * 5 + (p.blanca ? 6 - r : r - 1) * 4;
      if (p.tipo === 'k') v -= centro * 10;
      s += p.blanca ? v : -v;
    }
    return s;
  }
  function todasSeudo(est, soloComer) {
    const out = [];
    for (let i = 0; i < 64; i++) {
      const p = est.t[i];
      if (!p || p.blanca !== est.turno) continue;
      for (const m of seudo(est, i)) {
        const v = est.t[m.a] ? VALOR[est.t[m.a].tipo] : m.alPaso ? 1 : 0;
        if (soloComer && !v) continue;
        m.orden = v * 10 - (v ? VALOR[p.tipo] : 0);
        out.push(m);
      }
    }
    return out.sort((a, b) => b.orden - a.orden);
  }
  function quieto(est, alfa, beta, prof) {
    const base = evaluar(est.t) * (est.turno ? 1 : -1);
    if (base >= beta || prof === 0) return base;
    if (base > alfa) alfa = base;
    for (const m of todasSeudo(est, true)) {
      if (est.t[m.a] && est.t[m.a].tipo === 'k') return 90000;
      const v = -quieto(hacer(est, m), -beta, -alfa, prof - 1);
      if (v >= beta) return v;
      if (v > alfa) alfa = v;
    }
    return alfa;
  }
  function buscar(est, prof, alfa, beta) {
    if (prof === 0) return quieto(est, alfa, beta, 4);
    for (const m of todasSeudo(est, false)) {
      if (est.t[m.a] && est.t[m.a].tipo === 'k') return 90000 + prof;
      const v = -buscar(hacer(est, m), prof - 1, -beta, -alfa);
      if (v >= beta) return v;
      if (v > alfa) alfa = v;
    }
    return alfa;
  }
  // Elige la jugada del bando que mueve. prof = cuántas jugadas mira hacia adelante.
  function elegir(est, prof = 3, azar = Math.random) {
    let mejor = null, mv = -Infinity;
    for (const m of legales(est)) {
      const e2 = hacer(est, m);
      const f = final(e2);
      const v = f === 'mate' ? 1e6 : f === 'ahogado' ? 0 : -buscar(e2, prof - 1, -1e7, 1e7) + azar() * 12;
      if (v > mv) { mv = v; mejor = m; }
    }
    return mejor;
  }

  // Posición de práctica: una partida corta jugada sin cuidado, como para que queden cosas colgadas.
  function posicionDePractica(azar = Math.random) {
    for (let intento = 0; intento < 300; intento++) {
      let e = leerFEN(INICIO), roto = false;
      const jugadas = 14 + Math.floor(azar() * 26);
      for (let k = 0; k < jugadas; k++) {
        const ms = legales(e);
        if (!ms.length) { roto = true; break; }
        let mejor = null, mv = -Infinity;
        for (const m of ms) {
          const s = saldo(e, m);
          const v = azar() + (s > 0 ? 1 + s * 0.3 : s < 0 ? -1.2 : 0) + (m.enroque ? 0.6 : 0);
          if (v > mv) { mv = v; mejor = m; }
        }
        e = hacer(e, mejor);
      }
      if (roto || final(e) || enJaque(e, e.turno)) continue;
      const n = colgadas(e.t).length;
      if ((n >= 1 && n <= 4) || (n === 0 && azar() < 0.12)) return e;
    }
    return leerFEN(INICIO);
  }

  const R = { VALOR, INICIO, leerFEN, ataques, quienesAtacan, atacada, enJaque, seudo, hacer, legalesDe, legales, final, cambio, colgadas, saldo, rayosX, peones, evaluar, elegir, posicionDePractica };
  if (typeof module !== 'undefined' && module.exports) module.exports = R; else g.R = R;
})(typeof window !== 'undefined' ? window : globalThis);
