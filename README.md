# Cazador de Espectros: Protocolo Ecto-0

Juego de exploración y disparos en primera persona hecho con Three.js (r160) y JavaScript. Entras a una mansión dividida en tres zonas (Ala Sur, Ala Este y Santuario) donde tienes que activar un interruptor, conseguir la llave y llegar al portal mientras lidias con fantasmas y cuidas tu vida, munición y cordura.

## Que hay en el juego
- **3 misiones:** Ala Sur (9 fantasmas), Ala Este (13) y Santuario (20).
- **2 armas:** Pulso (1, un disparo directo) y Dispersor (2, ráfaga en abanico que gasta más munición).
- **3 tipos de fantasma:** Errante, Acechador y Coloso, cada uno con distinta velocidad, aguante y daño.
- **Recursos y HUD:** Provisiones de munición y de calma (recuperan vida y cordura), contador de ectoplasma, radar 2D en grilla y guardado de progreso.
- **Modelos:** Usa modelos .glb en assets/models/ con respaldo procedural.

## Controles
- Moverse: W A S D o flechas ↑ ↓

- Mirar: Mouse o flechas ← →

- Disparar: Clic izquierdo o F

- Cambiar arma: 1 (Pulso) / 2 (Dispersor)

- Interruptor: E

- Cámara 1ª
- Pausa / Reiniciar / Selector: P / R / M

- Saltar intro: Espacio, Enter o Esc

## Cómo correrlo
No abras index.html directo con doble clic (file://), porque los módulos ES y los .glb piden servidor HTTP.

Opción 1:
1. Abre una terminal dentro de la carpeta del proyecto.
2. Levanta un servidor local:
   ```bash
   python3 -m http.server 8000
---------------------------------------------------------
Opción 2: con Live Server en Visual Studio Code

1. Abre la carpeta del proyecto en VS Code y ten instalada la extensión Live Server.

2. Abre index.html y haz clic en Go Live en la barra inferior derecha.
---------------------------------------------------------
Opción 3: Jugar en línea (GitHub Pages)
1. Entra directamente a https://arxnnjd.github.io/cazador-de-espectros/
2. Espera a que cargue la escena y haz clic en la pantalla para activar el control del mouse.
