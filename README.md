# Budget Mate — La Economía del Jaque Mate

Juego web de ajedrez en **3D** (móvil y escritorio) donde tu objetivo no es solo dar jaque mate en **1 o 2 jugadas**, sino **comprar el ataque más barato posible**.

- **Web**: https://budgetmate.garciagon.com

## Mecánica y Reglas

- **Coste por pieza**: Peón (`1 pt`), Caballo (`3 pts`), Alfil (`3 pts`), Torre (`5 pts`), Dama (`9 pts`).
- **Sin jaque inicial**: El rey negro no puede empezar ya amenazado.
- **Ley de infantería**: Los peones blancos solo pueden desplegarse en las filas **2 a 6** (evitando coronaciones triviales de 1 punto desde la séptima fila).
- **Casillas vigiladas (`✕`)**: Escaques donde no se permite desplegar piezas al inicio, aunque sí mover a ellos durante la secuencia.
- **Modos de juego**:
  - **Desafío Diario**: Un tablero diario común para todo el club con un máximo de **3 sellos (intentos)**, histograma real de presupuestos de la comunidad, clasificación en vivo y tarjeta de compartir sin spoilers (`🪙`).
  - **Modo Historia**: Cada semana se desbloquea una aventura temática de **9 niveles** progresivos con medallas de latón según tu presupuesto.
- **Cuentas opcionales**: Se juega al instante como invitado; crear cuenta fusiona automáticamente todo tu progreso y rachas en SQLite.

## Arquitectura

- **Frontend**: React 19 + TypeScript + Three.js (`@react-three/fiber` & `@react-three/drei`) + `chess.js` + Tailwind CSS v4.
- **Backend**: Express 5 + `node:sqlite` (`DatabaseSync`) con validación determinista server-side de cada jaque mate enviado.
