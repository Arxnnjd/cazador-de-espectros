const STORAGE_KEY = "mansion_unlocked_level_v1";
const COMPLETED_STORAGE_KEY = "mansion_completed_levels_v1";

const LEVEL_META = [
  {
    level: 1,
    title: "Nivel 1 · Ala Principal",
    subtitle: "Biblioteca Suroeste y Estudio Sureste",
  },
  {
    level: 2,
    title: "Nivel 2 · Archivos y Guardias",
    subtitle: "Pasillos centrales, guardias y archivos",
  },
  {
    level: 3,
    title: "Nivel 3 · Santuario en Anillo",
    subtitle: "Salas conectadas, guardián y núcleo",
  },
];

export class LevelMenu {
  constructor({ onSelectLevel, onResetProgress } = {}) {
    this.onSelectLevel = onSelectLevel;
    this.onResetProgress = onResetProgress;
    this.unlockedLevel = this.loadUnlockedLevel();
    this.completedLevels = this.loadCompletedLevels();
    this.selectedLevel = this.unlockedLevel;
    this.root = null;
    this.buildDom();
    this.render();
  }

  loadUnlockedLevel() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      const parsed = Number.parseInt(raw || "1", 10);
      if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 3) {
        return parsed;
      }
    } catch (_) {}
    return 1;
  }

  loadCompletedLevels() {
    const set = new Set();
    try {
      const raw = window.localStorage.getItem(COMPLETED_STORAGE_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) {
          for (const n of arr) {
            const parsed = Number.parseInt(n, 10);
            if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 3) {
              set.add(parsed);
            }
          }
        }
      }
    } catch (_) {}

    for (let lvl = 1; lvl < this.unlockedLevel; lvl++) {
      set.add(lvl);
    }
    return set;
  }

  saveCompletedLevels() {
    try {
      window.localStorage.setItem(
        COMPLETED_STORAGE_KEY,
        JSON.stringify([...this.completedLevels].sort((a, b) => a - b))
      );
    } catch (_) {}
  }

  markLevelCompleted(level) {
    const clamped = Math.max(1, Math.min(3, level));
    this.completedLevels.add(clamped);
    this.saveCompletedLevels();
    this.unlockNextLevel(clamped);
    this.render();
  }

  saveUnlockedLevel(level) {
    const clamped = Math.max(1, Math.min(3, level));
    this.unlockedLevel = Math.max(this.unlockedLevel, clamped);
    try {
      window.localStorage.setItem(STORAGE_KEY, String(this.unlockedLevel));
    } catch (_) {}
    this.render();
  }

  unlockNextLevel(completedLevel) {
    const clamped = Math.max(1, Math.min(3, completedLevel));
    this.completedLevels.add(clamped);
    this.saveCompletedLevels();

    if (clamped >= this.unlockedLevel && clamped < 3) {
      this.saveUnlockedLevel(clamped + 1);
    } else {
      this.render();
    }
  }

  resetProgress() {
    this.unlockedLevel = 1;
    this.completedLevels.clear();
    this.selectedLevel = 1;
    try {
      window.localStorage.setItem(STORAGE_KEY, "1");
      window.localStorage.removeItem(COMPLETED_STORAGE_KEY);
    } catch (_) {}
    this.render();
    if (typeof this.onResetProgress === "function") {
      this.onResetProgress();
    }
  }

  show() {
    if (this.root) {
      this.render();
      this.root.style.display = "flex";
    }
  }

  hide() {
    if (this.root) {
      this.root.style.display = "none";
    }
  }

  buildDom() {
    const existing = document.getElementById("level-select-menu");
    if (existing) existing.remove();

    const overlay = document.createElement("div");
    overlay.id = "level-select-menu";
    Object.assign(overlay.style, {
      position: "fixed",
      inset: "0",
      zIndex: "9999",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      background: "rgba(9, 13, 22, 0.88)",
      backdropFilter: "blur(6px)",
      fontFamily: "system-ui, -apple-system, sans-serif",
      color: "#f8fafc",
      padding: "20px",
    });

    const card = document.createElement("div");
    Object.assign(card.style, {
      width: "100%",
      maxWidth: "540px",
      background: "#131a29",
      border: "1px solid #2b3852",
      borderRadius: "14px",
      padding: "24px",
      boxShadow: "0 20px 50px rgba(0, 0, 0, 0.55)",
    });

    const header = document.createElement("div");
    header.innerHTML = `
      <div style="font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#38bdf8;font-weight:700;margin-bottom:6px;">
        Selección de Niveles
      </div>
      <h2 style="margin:0 0 6px 0;font-size:22px;font-weight:700;">
        Elige dónde continuar o jugar
      </h2>
      <p style="margin:0 0 18px 0;font-size:14px;color:#94a3b8;">
        Completa cada nivel para desbloquear el siguiente. Usa <strong style="color:#e2e8f0;">E</strong> para activar interruptores y <strong style="color:#e2e8f0;">Click / F</strong> para disparar.
      </p>
    `;
    card.appendChild(header);

    this.listEl = document.createElement("div");
    Object.assign(this.listEl.style, {
      display: "flex",
      flexDirection: "column",
      gap: "10px",
      marginBottom: "20px",
    });
    card.appendChild(this.listEl);

    const footer = document.createElement("div");
    Object.assign(footer.style, {
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
      gap: "12px",
      flexWrap: "wrap",
    });

    this.resetBtn = document.createElement("button");
    this.resetBtn.type = "button";
    this.resetBtn.textContent = "Reiniciar progreso";
    Object.assign(this.resetBtn.style, {
      padding: "10px 14px",
      borderRadius: "8px",
      border: "1px solid #334155",
      background: "transparent",
      color: "#cbd5e1",
      cursor: "pointer",
      fontSize: "13px",
    });
    this.resetBtn.addEventListener("click", () => this.resetProgress());

    this.playBtn = document.createElement("button");
    this.playBtn.type = "button";
    Object.assign(this.playBtn.style, {
      padding: "11px 20px",
      borderRadius: "8px",
      border: "none",
      background: "#38bdf8",
      color: "#081018",
      fontWeight: "700",
      cursor: "pointer",
      fontSize: "14px",
    });
    this.playBtn.addEventListener("click", () => {
      const target = Math.min(this.selectedLevel, this.unlockedLevel);
      this.hide();
      if (typeof this.onSelectLevel === "function") {
        this.onSelectLevel(target);
      }
    });

    footer.appendChild(this.resetBtn);
    footer.appendChild(this.playBtn);
    card.appendChild(footer);

    overlay.appendChild(card);
    document.body.appendChild(overlay);
    this.root = overlay;
  }

  render() {
    if (!this.listEl) return;
    if (this.selectedLevel > this.unlockedLevel) {
      this.selectedLevel = this.unlockedLevel;
    }

    this.listEl.innerHTML = "";
    for (const item of LEVEL_META) {
      const isUnlocked = item.level <= this.unlockedLevel;
      const isCompleted =
        this.completedLevels.has(item.level) || item.level < this.unlockedLevel;
      const isSelected = item.level === this.selectedLevel && isUnlocked;

      const btn = document.createElement("button");
      btn.type = "button";
      btn.disabled = !isUnlocked;

      Object.assign(btn.style, {
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        width: "100%",
        textAlign: "left",
        padding: "14px 16px",
        borderRadius: "10px",
        border: isSelected
          ? "2px solid #38bdf8"
          : isUnlocked
          ? "1px solid #334155"
          : "1px solid #1e293b",
        background: isSelected
          ? "rgba(56, 189, 248, 0.14)"
          : isUnlocked
          ? "#192234"
          : "#0f1522",
        color: isUnlocked ? "#f8fafc" : "#64748b",
        cursor: isUnlocked ? "pointer" : "not-allowed",
        opacity: isUnlocked ? "1" : "0.75",
      });

      const badgeText = !isUnlocked
        ? "Bloqueado"
        : isCompleted
        ? "Completado"
        : "Disponible";

      const badgeBg = !isUnlocked
        ? "#1e293b"
        : isCompleted
        ? "rgba(34, 197, 94, 0.2)"
        : "rgba(56, 189, 248, 0.2)";

      const badgeColor = !isUnlocked
        ? "#94a3b8"
        : isCompleted
        ? "#4ade80"
        : "#38bdf8";

      btn.innerHTML = `
        <div>
          <div style="font-size:15px;font-weight:700;margin-bottom:3px;">${item.title}</div>
          <div style="font-size:12px;color:${isUnlocked ? "#94a3b8" : "#475569"};">${item.subtitle}</div>
        </div>
        <span style="font-size:12px;font-weight:700;padding:5px 10px;border-radius:999px;background:${badgeBg};color:${badgeColor};white-space:nowrap;">
          ${badgeText}
        </span>
      `;

      if (isUnlocked) {
        btn.addEventListener("click", () => {
          this.selectedLevel = item.level;
          this.render();
        });
        btn.addEventListener("dblclick", () => {
          this.selectedLevel = item.level;
          this.hide();
          if (typeof this.onSelectLevel === "function") {
            this.onSelectLevel(item.level);
          }
        });
      }

      this.listEl.appendChild(btn);
    }

    if (this.playBtn) {
      this.playBtn.textContent = `Jugar Nivel ${this.selectedLevel}`;
    }
  }
}