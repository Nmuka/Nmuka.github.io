/* ROLEVE survey: calibration and adjustment maths.
   Pure functions, no DOM. Units are metres, angles in degrees unless noted.
   Plan coordinates: x to the right, y down the screen (seen from above). AR world: x right, y up, z toward the viewer,
   so an AR point maps to the plan as (x, z) with no mirroring. */
(function (root) {
  'use strict';
  const hyp = Math.hypot;
  const mean = a => a.reduce((s, v) => s + v, 0) / (a.length || 1);
  const rms = a => Math.sqrt(a.reduce((s, v) => s + v * v, 0) / (a.length || 1));
  const sd = a => { if (a.length < 2) return 0; const m = mean(a); return Math.sqrt(a.reduce((s, v) => s + (v - m) * (v - m), 0) / (a.length - 1)); };

  /* Solve a small dense linear system A x = b (Gaussian elimination, partial pivoting). */
  function solve(A, b) {
    const n = b.length, M = A.map((r, i) => [...r, b[i]]);
    for (let c = 0; c < n; c++) {
      let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      if (Math.abs(M[p][c]) < 1e-12) return null;
      [M[c], M[p]] = [M[p], M[c]];
      for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
    }
    return M.map((r, i) => r[n] / r[i]);
  }

  /* 4x4 column-major matrix (WebXR) applied to a point. */
  function xform(m, p) {
    return { x: m[0] * p.x + m[4] * p.y + m[8] * p.z + m[12], y: m[1] * p.x + m[5] * p.y + m[9] * p.z + m[13], z: m[2] * p.x + m[6] * p.y + m[10] * p.z + m[14] };
  }

  /* Average a burst of position samples. Returns the mean point and the horizontal (plan) spread. */
  function average(samples) {
    const n = samples.length; if (!n) return null;
    const m = { x: mean(samples.map(s => s.x)), y: mean(samples.map(s => s.y)), z: mean(samples.map(s => s.z)) };
    const d = samples.map(s => hyp(s.x - m.x, s.z - m.z));
    return { ...m, n, sd: rms(d), max: Math.max(...d) };
  }

  /* Pivot calibration: the phone's reference point (e.g. the middle of its bottom edge) is held on one floor mark
     while the phone is turned. Each pose i gives R_i o + t_i = p, with o the offset in phone space and p the mark.
     Least squares for o and p, lightly pulled toward a prior offset so the unobservable direction stays sensible. */
  function pivot(poses, prior, lambda) {
    prior = prior || { x: 0, y: -0.07, z: 0 }; lambda = lambda ?? 1e-3;
    if (!poses || poses.length < 3) return { err: 'Need at least 3 positions' };
    const N = Array.from({ length: 6 }, () => Array(6).fill(0)), v = Array(6).fill(0);
    for (const m of poses) {
      const R = [[m[0], m[4], m[8]], [m[1], m[5], m[9]], [m[2], m[6], m[10]]], t = [m[12], m[13], m[14]];
      for (let r = 0; r < 3; r++) {
        const row = [R[r][0], R[r][1], R[r][2], r === 0 ? -1 : 0, r === 1 ? -1 : 0, r === 2 ? -1 : 0], rhs = -t[r];
        for (let i = 0; i < 6; i++) { v[i] += row[i] * rhs; for (let j = 0; j < 6; j++) N[i][j] += row[i] * row[j]; }
      }
    }
    const pr = [prior.x, prior.y, prior.z];
    for (let i = 0; i < 3; i++) { N[i][i] += lambda; v[i] += lambda * pr[i]; }
    const x = solve(N, v); if (!x) return { err: 'Turn the phone through a wider range of angles' };
    const o = { x: x[0], y: x[1], z: x[2] }, p = { x: x[3], y: x[4], z: x[5] };
    const res = poses.map(m => { const q = xform(m, o); return hyp(q.x - p.x, q.z - p.z); });
    /* spread of headings, so we can warn when the phone was barely turned */
    const hd = poses.map(m => Math.atan2(m[8], m[10]) * 180 / Math.PI);
    let span = 0; for (const a of hd) for (const b of hd) { let d = Math.abs(a - b) % 360; if (d > 180) d = 360 - d; span = Math.max(span, d); }
    return { o, p, res, rms: rms(res), max: Math.max(...res), span, n: poses.length };
  }

  /* 2D best fit from source points to target points: rotation and shift, optionally scale (Helmert).
     pairs: [{s:{x,y}, t:{x,y}}]. Fixed scale may be given (e.g. from a scale calibration). */
  function helmert(pairs, opt) {
    opt = opt || {}; const n = pairs.length; if (!n) return null;
    const cs = { x: mean(pairs.map(p => p.s.x)), y: mean(pairs.map(p => p.s.y)) }, ct = { x: mean(pairs.map(p => p.t.x)), y: mean(pairs.map(p => p.t.y)) };
    let a = 0, b = 0, ss = 0;
    for (const p of pairs) { const sx = p.s.x - cs.x, sy = p.s.y - cs.y, tx = p.t.x - ct.x, ty = p.t.y - ct.y; a += sx * tx + sy * ty; b += sx * ty - sy * tx; ss += sx * sx + sy * sy; }
    let th = n >= 2 ? Math.atan2(b, a) : (opt.rot || 0) * Math.PI / 180;
    let k = opt.fixScale ?? 1; if (opt.freeScale && n >= 2 && ss > 0) k = hyp(a, b) / ss;
    const c = Math.cos(th) * k, s = Math.sin(th) * k;
    const tx = ct.x - (c * cs.x - s * cs.y), ty = ct.y - (s * cs.x + c * cs.y);
    const T = { a: c, b: s, tx, ty, rot: th * 180 / Math.PI, scale: k };
    const res = pairs.map(p => { const q = apply2(T, p.s); return { dx: q.x - p.t.x, dy: q.y - p.t.y, d: hyp(q.x - p.t.x, q.y - p.t.y) }; });
    const dof = 2 * n - (opt.freeScale ? 4 : 3);
    const sigma = dof > 0 ? Math.sqrt(res.reduce((s, r) => s + r.d * r.d, 0) / dof) : null;
    return { ...T, res, rms: rms(res.map(r => r.d)), max: Math.max(...res.map(r => r.d)), sigma, n };
  }
  const apply2 = (T, p) => ({ x: T.a * p.x - T.b * p.y + T.tx, y: T.b * p.x + T.a * p.y + T.ty });

  /* Scale check on a measured baseline. obs: [{ar: metres measured in AR}], ref: laser distance. */
  function scaleCheck(obs, ref) {
    const ar = obs.map(o => o.ar).filter(v => v > 0);
    if (!ar.length || !(ref > 0)) return null;
    const m = mean(ar), factor = ref / m, ppm = (m - ref) / ref * 1e6;
    const s = sd(ar), se = ar.length > 1 ? s / Math.sqrt(ar.length) : null;
    /* significant if the error is more than twice its standard error and more than 2 mm */
    const sig = se != null ? Math.abs(m - ref) > 2 * se && Math.abs(m - ref) > 0.002 : Math.abs(m - ref) > 0.005;
    return { mean: m, ref, err: m - ref, pct: (m - ref) / ref * 100, ppm, factor, sd: s, se, n: ar.length, sig };
  }

  /* Drift: at check times the same mark was re-observed. drift(t) is the observed offset, 0 at the start,
     linear between checks and held after the last one. Returns the correction to add to a point captured at t. */
  function driftAt(checks, t, t0) {
    const c = [{ t: t0, dx: 0, dz: 0 }, ...checks.filter(k => k.t > t0).sort((a, b) => a.t - b.t)];
    if (c.length === 1 || t <= t0) return { dx: 0, dz: 0 };
    for (let i = 1; i < c.length; i++) {
      const p = c[i - 1], k = c[i];
      if (t <= k.t) { const f = (t - p.t) / ((k.t - p.t) || 1); return { dx: -(p.dx + f * (k.dx - p.dx)), dz: -(p.dz + f * (k.dz - p.dz)) }; }
    }
    const l = c[c.length - 1]; return { dx: -l.dx, dz: -l.dz };
  }

  /* Grade a session from its numbers. Tolerances in metres. */
  function grade(q) {
    const worst = Math.max(q.reg ?? 0, q.drift ?? 0, q.pivot ?? 0, q.spread ?? 0);
    if (q.unchecked && worst <= 0.03) return { g: 'B', t: 'Not checked against control markers or a check point, so it cannot be rated A.' };
    if (q.lost) return { g: 'C', t: 'Tracking was lost during capture. Check the plan against laser readings.' };
    if (worst <= 0.01) return { g: 'A', t: 'Within 1 cm' };
    if (worst <= 0.03) return { g: 'B', t: 'Within 3 cm' };
    return { g: 'C', t: 'Over 3 cm. Re-check with a laser meter before relying on it.' };
  }

  const Geo = { solve, xform, average, pivot, helmert, apply2, scaleCheck, driftAt, grade, mean, rms, sd };
  if (typeof module !== 'undefined' && module.exports) module.exports = Geo; else root.Geo = Geo;
})(typeof window !== 'undefined' ? window : globalThis);
