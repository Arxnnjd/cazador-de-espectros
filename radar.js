export class SpectralRadar {
  constructor(canvas, gridSize = 29) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext("2d") : null;
    this.gridSize = gridSize;
    this.cellSize = canvas ? canvas.width / gridSize : 5;
  }

  plotCell(gx, gz, color) {
    if (!this.ctx) return;
    if (gx < 0 || gx >= this.gridSize || gz < 0 || gz >= this.gridSize) return;
    this.ctx.fillStyle = color;
    this.ctx.fillRect(
      gx * this.cellSize,
      gz * this.cellSize,
      Math.ceil(this.cellSize),
      Math.ceil(this.cellSize)
    );
  }

  drawBresenhamLine(x0, y0, x1, y1, color) {
    let dx = Math.abs(x1 - x0);
    let dy = Math.abs(y1 - y0);
    let sx = x0 < x1 ? 1 : -1;
    let sy = y0 < y1 ? 1 : -1;
    let err = dx - dy;

    while (true) {
      this.plotCell(x0, y0, color);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 > -dy) {
        err -= dy;
        x0 += sx;
      }
      if (e2 < dx) {
        err += dx;
        y0 += sy;
      }
    }
  }

  drawMidpointCircle(cx, cy, radius, color) {
    let x = radius;
    let y = 0;
    let p = 1 - radius;

    const plotOctants = (px, py) => {
      this.plotCell(cx + px, cy + py, color);
      this.plotCell(cx - px, cy + py, color);
      this.plotCell(cx + px, cy - py, color);
      this.plotCell(cx - px, cy - py, color);
      this.plotCell(cx + py, cy + px, color);
      this.plotCell(cx - py, cy + px, color);
      this.plotCell(cx + py, cy - px, color);
      this.plotCell(cx - py, cy - px, color);
    };

    plotOctants(x, y);
    while (x > y) {
      y++;
      if (p <= 0) {
        p = p + 2 * y + 1;
      } else {
        x--;
        p = p + 2 * y - 2 * x + 1;
      }
      plotOctants(x, y);
    }
  }

  worldToGrid(wx, wz, playerPos, radarRange) {
    const half = Math.floor(this.gridSize / 2);
    const nx = (wx - playerPos.x) / radarRange;
    const nz = (wz - playerPos.z) / radarRange;
    return {
      gx: Math.round(half + nx * half),
      gz: Math.round(half + nz * half),
    };
  }

  render(playerPos, worldBounds, ghosts = [], pickups = [], keysList = [], switchesList = []) {
    if (!this.ctx || !this.canvas) return;
    const ctx = this.ctx;
    ctx.fillStyle = "#060a0f";
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    const half = Math.floor(this.gridSize / 2);
    const radarRange = Math.max(1, worldBounds * 0.95);

    this.drawMidpointCircle(half, half, half - 1, "rgba(70, 210, 165, 0.5)");
    this.drawMidpointCircle(
      half,
      half,
      Math.floor(half * 0.55),
      "rgba(70, 210, 165, 0.25)"
    );

    this.drawBresenhamLine(2, half, this.gridSize - 3, half, "rgba(70, 210, 165, 0.16)");
    this.drawBresenhamLine(half, 2, half, this.gridSize - 3, "rgba(70, 210, 165, 0.16)");

    for (let i = 0; i < switchesList.length; i++) {
      const sw = switchesList[i];
      if (!sw) continue;
      const { gx, gz } = this.worldToGrid(sw.x, sw.z, playerPos, radarRange);
      this.plotCell(gx, gz, sw.activated ? "#22c55e" : "#f97316");
    }

    for (let i = 0; i < pickups.length; i++) {
      const item = pickups[i];
      if (!item || !item.active || !item.mesh) continue;
      const { gx, gz } = this.worldToGrid(
        item.mesh.position.x,
        item.mesh.position.z,
        playerPos,
        radarRange
      );
      this.plotCell(gx, gz, "#38bdf8");
    }

    for (let i = 0; i < keysList.length; i++) {
      const k = keysList[i];
      if (!k || k.collected || !Array.isArray(k.pos)) continue;
      const { gx, gz } = this.worldToGrid(k.pos[0], k.pos[1], playerPos, radarRange);
      this.plotCell(gx, gz, "#fde047");
    }

    for (let i = 0; i < ghosts.length; i++) {
      const g = ghosts[i];
      if (!g || !g.alive || !g.mesh) continue;
      const { gx, gz } = this.worldToGrid(
        g.mesh.position.x,
        g.mesh.position.z,
        playerPos,
        radarRange
      );
      const color =
        g.type === "coloso"
          ? "#fbbf24"
          : g.type === "acechador"
          ? "#ff4d6d"
          : "#c084fc";
      this.plotCell(gx, gz, color);
    }

    this.plotCell(half, half, "#7bf7c8");
  }
}