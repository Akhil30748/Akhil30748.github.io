// wave-lab simulation core: the 2D wave equation on a grid.
//
//   u_tt + 2*gamma*u_t = c^2 * (u_xx + u_yy)
//
// Discretised with the leapfrog scheme (second order in space and time).
// `courant` is c*dt/dx. The scheme is stable for courant <= 1/sqrt(2).
// The file has no dependencies and runs in the browser and in Node.
(function (root) {
  "use strict";

  class WaveSim {
    constructor(nx, ny, options = {}) {
      if (!Number.isInteger(nx) || !Number.isInteger(ny) || nx < 3 || ny < 3) {
        throw new Error("nx and ny must be integers of at least 3");
      }
      this.nx = nx;
      this.ny = ny;
      this.courant = options.courant ?? 0.5;
      this.damping = options.damping ?? 0; // gamma*dt, uniform
      const n = nx * ny;
      this.u = new Float64Array(n);
      this.prev = new Float64Array(n);
      this.next = new Float64Array(n);
      this.wall = new Uint8Array(n); // 1 = solid, the wave is held at zero
      this.speed = new Float64Array(n).fill(1); // local speed relative to c
      this.sponge = new Float64Array(n); // extra damping near the edges
      this.steps = 0;
    }

    index(x, y) {
      return y * this.nx + x;
    }

    // Absorbing layer `width` cells thick so waves leave instead of reflecting.
    setAbsorbingEdges(width, strength = 0.12) {
      const { nx, ny } = this;
      for (let y = 0; y < ny; y++) {
        for (let x = 0; x < nx; x++) {
          const d = Math.min(x, y, nx - 1 - x, ny - 1 - y);
          const s = width > 0 && d < width ? (1 - d / width) ** 2 * strength : 0;
          this.sponge[this.index(x, y)] = s;
        }
      }
    }

    reset() {
      this.u.fill(0);
      this.prev.fill(0);
      this.steps = 0;
    }

    clearObstacles() {
      this.wall.fill(0);
      this.speed.fill(1);
    }

    // Add a Gaussian bump at rest (same displacement in the current and previous step).
    addPulse(cx, cy, amplitude = 1, radius = 3) {
      const { nx, ny } = this;
      const r = Math.ceil(radius * 3);
      for (let y = Math.max(1, Math.floor(cy - r)); y <= Math.min(ny - 2, Math.ceil(cy + r)); y++) {
        for (let x = Math.max(1, Math.floor(cx - r)); x <= Math.min(nx - 2, Math.ceil(cx + r)); x++) {
          const i = this.index(x, y);
          if (this.wall[i]) continue;
          const g = amplitude * Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (radius * radius));
          this.u[i] += g;
          this.prev[i] += g;
        }
      }
    }

    step() {
      const { nx, ny, u, prev, next, wall, speed, sponge } = this;
      const c2 = this.courant * this.courant;
      for (let y = 1; y < ny - 1; y++) {
        let i = y * nx + 1;
        for (let x = 1; x < nx - 1; x++, i++) {
          if (wall[i]) {
            next[i] = 0;
            continue;
          }
          const lap = u[i - 1] + u[i + 1] + u[i - nx] + u[i + nx] - 4 * u[i];
          const g = this.damping + sponge[i];
          next[i] = (2 * u[i] - (1 - g) * prev[i] + c2 * speed[i] * speed[i] * lap) / (1 + g);
        }
      }
      this.prev = u;
      this.u = next;
      this.next = prev;
      this.steps++;
    }

    // Discrete energy that the undamped leapfrog scheme conserves exactly
    // (uniform speed): kinetic part from two time levels, potential part from
    // the product of neighbour differences at the two levels.
    energy() {
      const { nx, ny, u, prev } = this;
      const c2 = this.courant * this.courant;
      let kinetic = 0;
      let potential = 0;
      for (let y = 0; y < ny; y++) {
        for (let x = 0; x < nx; x++) {
          const i = y * nx + x;
          const v = u[i] - prev[i];
          kinetic += v * v;
          if (x + 1 < nx) potential += (u[i + 1] - u[i]) * (prev[i + 1] - prev[i]);
          if (y + 1 < ny) potential += (u[i + nx] - u[i]) * (prev[i + nx] - prev[i]);
        }
      }
      return 0.5 * kinetic + 0.5 * c2 * potential;
    }

    maxAbs() {
      let m = 0;
      for (let i = 0; i < this.u.length; i++) m = Math.max(m, Math.abs(this.u[i]));
      return m;
    }
  }

  if (typeof module !== "undefined" && module.exports) module.exports = { WaveSim };
  else root.WaveSim = WaveSim;
})(typeof globalThis !== "undefined" ? globalThis : this);
