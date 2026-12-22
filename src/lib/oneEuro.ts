// The One Euro filter (Casiez et al., CHI 2012): smooths a jittery signal hard when it is still and lightly when it moves fast,
// so a skeleton stops shaking at rest without lagging behind a quick rep.
export class OneEuro {
  private x?: number; private dx = 0; private t?: number;
  constructor(private minCutoff = 1.2, private beta = 0.02, private dCutoff = 1) {}
  private static alpha(cutoff: number, dt: number) { const tau = 1 / (2 * Math.PI * cutoff); return 1 / (1 + tau / dt); }
  filter(v: number, tMs: number): number {
    if (this.x === undefined || this.t === undefined || tMs <= this.t) { this.x = v; this.t = tMs; return v; }
    const dt = Math.min(0.5, (tMs - this.t) / 1000); this.t = tMs;
    const rawDx = (v - this.x) / dt;
    this.dx += OneEuro.alpha(this.dCutoff, dt) * (rawDx - this.dx);
    const cutoff = this.minCutoff + this.beta * Math.abs(this.dx);
    this.x += OneEuro.alpha(cutoff, dt) * (v - this.x);
    return this.x;
  }
  reset() { this.x = undefined; this.t = undefined; this.dx = 0; }
}

/** Smooths every landmark's x and y. Points the model is unsure of pass through and reset, so a joint that reappears doesn't slide in. */
export class LandmarkSmoother {
  private f: OneEuro[][] = [];
  constructor(private minCutoff = 1.2, private beta = 8) {}
  apply<T extends { x: number; y: number; visibility?: number }>(pts: T[], tMs: number): T[] {
    if (!pts.length) { this.f = []; return pts; }
    return pts.map((p, i) => {
      const fs = (this.f[i] ??= [new OneEuro(this.minCutoff, this.beta), new OneEuro(this.minCutoff, this.beta)]);
      if ((p.visibility ?? 1) < 0.3) { fs[0].reset(); fs[1].reset(); return p; }
      return { ...p, x: fs[0].filter(p.x, tMs), y: fs[1].filter(p.y, tMs) };
    });
  }
}
