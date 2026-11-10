// Walkable grid for a room (x ∈ [-W/2, W/2], z ∈ [-D/2, D/2]): furniture footprints are blocked,
// A* finds a path around them and line-of-sight smoothing turns it into a few natural straight legs.

export type P = [number, number];

export class NavGrid {
  readonly nx: number; readonly nz: number;
  private blocked: Uint8Array;
  constructor(readonly W: number, readonly D: number, readonly cell = 0.25) {
    this.nx = Math.ceil(W / cell); this.nz = Math.ceil(D / cell);
    this.blocked = new Uint8Array(this.nx * this.nz);
  }
  private ix(x: number) { return Math.max(0, Math.min(this.nx - 1, Math.floor((x + this.W / 2) / this.cell))); }
  private iz(z: number) { return Math.max(0, Math.min(this.nz - 1, Math.floor((z + this.D / 2) / this.cell))); }
  private center(i: number, j: number): P { return [-this.W / 2 + (i + 0.5) * this.cell, -this.D / 2 + (j + 0.5) * this.cell]; }
  /** Block an axis-aligned rectangle, grown by `pad` (body radius). */
  block(x0: number, z0: number, x1: number, z1: number, pad = 0.3) {
    for (let i = this.ix(x0 - pad); i <= this.ix(x1 + pad); i++) for (let j = this.iz(z0 - pad); j <= this.iz(z1 + pad); j++) this.blocked[j * this.nx + i] = 1;
  }
  free(x: number, z: number) { return !this.blocked[this.iz(z) * this.nx + this.ix(x)]; }
  private nearestFree(i: number, j: number): [number, number] {
    if (!this.blocked[j * this.nx + i]) return [i, j];
    for (let r = 1; r < Math.max(this.nx, this.nz); r++)
      for (let di = -r; di <= r; di++) for (const dj of [-r, r]) for (const [a, b] of [[i + di, j + dj], [i + dj, j + di]]) {
        if (a >= 0 && b >= 0 && a < this.nx && b < this.nz && !this.blocked[b * this.nx + a]) return [a, b];
      }
    return [i, j];
  }
  /** Straight segment stays on free cells (sampled every quarter cell). */
  clear(a: P, b: P) {
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (this.cell / 4));
    for (let s = 0; s <= n; s++) { const t = n ? s / n : 0; if (!this.free(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)) return false; }
    return true;
  }
  /** Path from → to around blocked cells. With `onto`, a blocked target (a chair, a cushion) is reached by a last short step. */
  path(from: P, to: P, onto = true): P[] {
    const [si, sj] = this.nearestFree(this.ix(from[0]), this.iz(from[1])), [gi, gj] = this.nearestFree(this.ix(to[0]), this.iz(to[1]));
    const N = this.nx * this.nz, g = new Float32Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), done = new Uint8Array(N);
    const start = sj * this.nx + si, goal = gj * this.nx + gi;
    const h = (k: number) => Math.hypot(k % this.nx - gi, Math.floor(k / this.nx) - gj);
    const open = [start]; g[start] = 0;
    while (open.length) {
      let bi = 0; for (let q = 1; q < open.length; q++) if (g[open[q]] + h(open[q]) < g[open[bi]] + h(open[bi])) bi = q;
      const u = open.splice(bi, 1)[0]; if (u === goal) break; if (done[u]) continue; done[u] = 1;
      const ui = u % this.nx, uj = Math.floor(u / this.nx);
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
        if (!di && !dj) continue;
        const a = ui + di, b = uj + dj; if (a < 0 || b < 0 || a >= this.nx || b >= this.nz) continue;
        const v = b * this.nx + a; if (this.blocked[v]) continue;
        if (di && dj && (this.blocked[uj * this.nx + a] || this.blocked[b * this.nx + ui])) continue; // no corner cutting
        const w = g[u] + (di && dj ? Math.SQRT2 : 1);
        if (w < g[v]) { g[v] = w; prev[v] = u; open.push(v); }
      }
    }
    const cells: P[] = [];
    if (g[goal] !== Infinity) for (let k = goal; k >= 0; k = prev[k]) cells.unshift(this.center(k % this.nx, Math.floor(k / this.nx)));
    else return [to];
    // string-pull: keep only the corners we can't see past
    const pts: P[] = [from]; let anchor: P = from;
    for (let k = 1; k < cells.length; k++) if (!this.clear(anchor, cells[k])) { anchor = cells[k - 1]; pts.push(anchor); }
    const last = cells[cells.length - 1];
    if (this.clear(anchor, to)) pts.push(to);
    else { pts.push(last); if (onto && Math.hypot(last[0] - to[0], last[1] - to[1]) < 1) pts.push(to); } // step onto the seat itself
    return pts.slice(1);
  }
}
