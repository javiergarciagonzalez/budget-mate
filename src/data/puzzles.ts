import type { BoardPiece, Puzzle, StoryWeek } from '../types/chess';

function fp(spec: string): BoardPiece[] {
  return spec.split(/\s+/).map((token) => {
    const color = token[0] as 'w' | 'b';
    const square = token.slice(1, 3);
    const type = token[4] as BoardPiece['type'];
    return { square, type, color, fixed: true };
  });
}

export const DAILY_PUZZLES: Puzzle[] = [
  {
    id: 'daily-1',
    number: 1,
    title: 'El Impuesto de la Coz',
    subtitle: 'Sus propias piezas le han cerrado todas las puertas.',
    difficulty: 'Accesible',
    fixedPieces: fp('bh8:k bg8:r bg7:p bh7:p wa1:k'),
    optimalCost: 3,
    parCost: 5,
    hint: 'Un caballo puede saltar a f7 sin que nadie pueda capturarlo.',
  },
  {
    id: 'daily-2',
    number: 2,
    title: 'Pasillo Vigilado',
    subtitle: 'Tres peones forman un techo sobre el monarca.',
    difficulty: 'Accesible',
    fixedPieces: fp('bg8:k bf7:p bg7:p bh7:p wg1:k'),
    forbiddenSquares: ['f6', 'h6'],
    optimalCost: 5,
    parCost: 9,
    hint: 'Con los peones restringidos hasta la sexta fila, una torre limpia la octava.',
  },
  {
    id: 'daily-3',
    number: 3,
    title: 'Pinza Diagonal',
    subtitle: 'Tu rey sostiene la oposición; coordina peón y alfil.',
    difficulty: 'Táctico',
    fixedPieces: fp('be8:k bd7:p we6:k'),
    optimalCost: 4,
    parCost: 5,
    hint: 'Un peón captura en d7 con jaque y el alfil cierra la fuga en la segunda jugada.',
  },
  {
    id: 'daily-4',
    number: 4,
    title: 'Esquina de Marfil',
    subtitle: 'La torre negra resiste a las piezas menores: hace falta artillería.',
    difficulty: 'Maestro',
    fixedPieces: fp('ba8:k bb8:r bb7:p wc6:k'),
    optimalCost: 9,
    parCost: 10,
    hint: 'Coloca la dama en c7 y acerca tu rey a b6 para tejer una red imparable.',
  },
  {
    id: 'daily-5',
    number: 5,
    title: 'Moneda Única',
    subtitle: 'El rincón de a8 cae con la inversión más humilde del tablero.',
    difficulty: 'Accesible',
    fixedPieces: fp('ba8:k ba7:p bb8:n wc7:k'),
    optimalCost: 1,
    parCost: 3,
    hint: 'Un solo peón avanzando a b7 da mate directo apoyado por tu rey.',
  },
  {
    id: 'daily-6',
    number: 6,
    title: 'Centinela Lateral',
    subtitle: 'Las casillas cercanas están vigiladas; golpea desde la distancia.',
    difficulty: 'Táctico',
    fixedPieces: fp('bh5:k bg6:p bg4:p wf5:k'),
    forbiddenSquares: ['h6', 'h4'],
    optimalCost: 9,
    parCost: 10,
    hint: 'Una dama entrando en g6 destroza el escudo lateral en dos tiempos.',
  },
  {
    id: 'daily-7',
    number: 7,
    title: 'Doble Cerrojo',
    subtitle: 'La torre de a8 vigila toda la fila trasera.',
    difficulty: 'Maestro',
    fixedPieces: fp('bh8:k ba8:r bg7:p bh7:p wf6:k'),
    forbiddenSquares: ['g6', 'f7'],
    optimalCost: 4,
    parCost: 9,
    hint: 'Combina un peón en h6 con un caballo preparado para saltar tras hxg7+.',
  },
];

export const STORY_WEEKS: StoryWeek[] = [
  {
    id: 'week-1',
    weekNumber: 1,
    title: 'La Contabilidad del Rey',
    subtitle: 'Nueve estudios sobre cómo derribar monarcas con calderilla.',
    unlockDate: '2026-12-14',
    levels: [
      {
        id: 'w1-1',
        number: 1,
        title: 'I. El Recibo del Pasillo',
        subtitle: 'Aprende el oficio: una fila abierta y tres peones egoístas.',
        difficulty: 'Accesible',
        fixedPieces: fp('bg8:k bf7:p bg7:p bh7:p wa1:k'),
        optimalCost: 5,
        parCost: 9,
        hint: 'Una torre en cualquier columna abierta baja hasta la octava fila.',
      },
      {
        id: 'w1-2',
        number: 2,
        title: 'II. Herradura Barata',
        subtitle: '¿Para qué pagar cinco monedas si bastan tres?',
        difficulty: 'Accesible',
        fixedPieces: fp('bh8:k bg8:r bg7:p bh7:p wb1:k'),
        optimalCost: 3,
        parCost: 5,
        hint: 'Coloca un caballo a salto de f7.',
      },
      {
        id: 'w1-3',
        number: 3,
        title: 'III. Dos Monedas de Cobre',
        subtitle: 'Tu rey sujeta los hombros del rival; dos peones hacen el resto.',
        difficulty: 'Accesible',
        fixedPieces: fp('ba8:k bb7:p wc8:k'),
        optimalCost: 2,
        parCost: 5,
        hint: 'Dos peones encadenados en a6 y b5 abren paso con axb7+.',
      },
      {
        id: 'w1-4',
        number: 4,
        title: 'IV. El Golpe de Un Punto',
        subtitle: 'El caballo negro le ha quitado la última ventana a su rey.',
        difficulty: 'Accesible',
        fixedPieces: fp('bh8:k bh7:p bg8:n wf7:k'),
        optimalCost: 1,
        parCost: 3,
        hint: 'Un simple peón avanzando a g7 remata apoyado por tu rey en f7.',
      },
      {
        id: 'w1-5',
        number: 5,
        title: 'V. Escolta Diagonal',
        subtitle: 'Rompe el escudo de f7 combinando peón y alfil.',
        difficulty: 'Táctico',
        fixedPieces: fp('be8:k bf7:p we6:k'),
        optimalCost: 4,
        parCost: 5,
        hint: 'Coloca un peón en g6 y un alfil que vigile la salida tras gxf7+.',
      },
      {
        id: 'w1-6',
        number: 6,
        title: 'VI. El Muro de Nogal',
        subtitle: 'Con la guardia cubriendo cuatro casillas, maniobra con tu rey y dama.',
        difficulty: 'Táctico',
        fixedPieces: fp('bd8:k bc7:p be7:p wd6:k'),
        forbiddenSquares: ['c6', 'e6', 'c8', 'e8'],
        optimalCost: 9,
        parCost: 10,
        hint: 'Una dama en el flanco permite avanzar el rey blanco en la primera jugada.',
      },
      {
        id: 'w1-7',
        number: 7,
        title: 'VII. Pinza de Bronce',
        subtitle: 'Un alfil defensor exige coordinar caballo e infantería.',
        difficulty: 'Táctico',
        fixedPieces: fp('ba8:k ba7:p bb7:b wc6:k'),
        forbiddenSquares: ['b8'],
        optimalCost: 4,
        parCost: 9,
        hint: 'Un peón en a6 captura el alfil en b7 mientras un caballo cierra la red.',
      },
      {
        id: 'w1-8',
        number: 8,
        title: 'VIII. Jaula en la Banda',
        subtitle: 'Las casillas laterales a6 y a4 están selladas al despliegue.',
        difficulty: 'Maestro',
        fixedPieces: fp('ba5:k bb6:p bb4:p wc5:k'),
        forbiddenSquares: ['a6', 'a4'],
        optimalCost: 9,
        parCost: 10,
        hint: 'Sitúa la dama en b2 y da paso con Kc6 para cerrar todas las fugas.',
      },
      {
        id: 'w1-9',
        number: 9,
        title: 'IX. Auditoría Final',
        subtitle: 'Tres casillas críticas están prohibidas frente al rincón.',
        difficulty: 'Maestro',
        fixedPieces: fp('bh8:k bc8:r bg7:p bh7:p wf6:k'),
        forbiddenSquares: ['g6', 'h6', 'f7'],
        optimalCost: 9,
        parCost: 10,
        hint: 'Desde la séptima fila lejana (a7), la dama apunta directa a g7.',
      },
    ],
  },
  {
    id: 'week-2',
    weekNumber: 2,
    title: 'Cerco en la Frontera',
    subtitle: 'Nueve posiciones de asedio contra defensas atrincheradas.',
    unlockDate: '2026-12-21',
    levels: [
      {
        id: 'w2-1',
        number: 1,
        title: 'I. Garita Norte',
        subtitle: 'El rincón occidental guarda un mate de caballería clásico.',
        difficulty: 'Accesible',
        fixedPieces: fp('ba8:k bb8:r ba7:p bb7:p wh1:k'),
        optimalCost: 3,
        parCost: 5,
      },
      {
        id: 'w2-2',
        number: 2,
        title: 'II. Sombra Diagonal',
        subtitle: 'El rincón oscuro inferior cae desde la gran diagonal.',
        difficulty: 'Accesible',
        fixedPieces: fp('bh1:k bg1:r bh2:p wf2:k'),
        optimalCost: 3,
        parCost: 5,
      },
      {
        id: 'w2-3',
        number: 3,
        title: 'III. Estocada Doble',
        subtitle: 'Dos peones en tercera fila bastan para derribar g4.',
        difficulty: 'Accesible',
        fixedPieces: fp('bh5:k bh6:p bg4:p wf5:k'),
        optimalCost: 2,
        parCost: 5,
      },
      {
        id: 'w2-4',
        number: 4,
        title: 'IV. Puente Levadizo',
        subtitle: 'La columna abierta es una autopista.',
        difficulty: 'Táctico',
        fixedPieces: fp('bc8:k bb7:p bc7:p bd7:p wa1:k'),
        optimalCost: 5,
        parCost: 9,
      },
      {
        id: 'w2-5',
        number: 5,
        title: 'V. Salto sobre el Foso',
        subtitle: 'Los muros altos no detienen a la caballería.',
        difficulty: 'Táctico',
        fixedPieces: fp('ba1:k bb1:r ba2:p bb2:p wh8:k'),
        optimalCost: 3,
        parCost: 5,
      },
      {
        id: 'w2-6',
        number: 6,
        title: 'VI. Centinela Dormido',
        subtitle: 'El alfil negro bloquea la única salida de su señor.',
        difficulty: 'Táctico',
        fixedPieces: fp('bg8:k bh8:b bg7:p bh7:p we7:k'),
        optimalCost: 1,
        parCost: 3,
      },
      {
        id: 'w2-7',
        number: 7,
        title: 'VII. Dos Monedas',
        subtitle: 'La infantería coordinada captura el caballo defensor con mate.',
        difficulty: 'Maestro',
        fixedPieces: fp('bh4:k bh5:p bg3:n wf4:k'),
        optimalCost: 2,
        parCost: 5,
      },
      {
        id: 'w2-8',
        number: 8,
        title: 'VIII. Bastión Sur',
        subtitle: 'Con casillas vigiladas alrededor, apunta desde lejos.',
        difficulty: 'Maestro',
        fixedPieces: fp('be1:k bd2:p bf2:p we3:k'),
        forbiddenSquares: ['d1', 'f1'],
        optimalCost: 9,
        parCost: 10,
      },
      {
        id: 'w2-9',
        number: 9,
        title: 'IX. Capitulación',
        subtitle: 'Cierra la frontera con un alfil y una descubierta real.',
        difficulty: 'Maestro',
        fixedPieces: fp('ba8:k bb8:n ba7:p wc6:k'),
        forbiddenSquares: ['b6', 'c7'],
        optimalCost: 3,
        parCost: 5,
      },
    ],
  },
  {
    id: 'week-3',
    weekNumber: 3,
    title: 'Geometría de Café',
    subtitle: 'Miniaturas de sobremesa inspiradas en antiguos clubes europeos.',
    unlockDate: '2026-12-28',
    levels: [
      {
        id: 'w3-1',
        number: 1,
        title: 'I. Café de la Régence',
        subtitle: 'Dos peones blancos desarman el flanco derecho.',
        difficulty: 'Accesible',
        fixedPieces: fp('bh6:k bh7:p bg5:p wf6:k'),
        optimalCost: 2,
        parCost: 5,
      },
      {
        id: 'w3-2',
        number: 2,
        title: 'II. Gambito del Tasador',
        subtitle: 'Calcula el salto exacto hacia b3.',
        difficulty: 'Accesible',
        fixedPieces: fp('ba1:k ba2:p bb1:n wc2:k'),
        optimalCost: 3,
        parCost: 5,
      },
      {
        id: 'w3-3',
        number: 3,
        title: 'III. Torre de Papel',
        subtitle: 'La octava fila vuelve a dictar sentencia.',
        difficulty: 'Accesible',
        fixedPieces: fp('bf8:k be7:p bf7:p bg7:p wh1:k'),
        optimalCost: 5,
        parCost: 9,
      },
      {
        id: 'w3-4',
        number: 4,
        title: 'IV. Horquilla Silenciosa',
        subtitle: 'Peón y alfil ahogan a un rey rodeado de torres.',
        difficulty: 'Táctico',
        fixedPieces: fp('bg8:k bf8:r bg7:p bh7:r wa1:k'),
        optimalCost: 4,
        parCost: 5,
      },
      {
        id: 'w3-5',
        number: 5,
        title: 'V. Tinta Seca',
        subtitle: 'Captura lateral y estocada diagonal.',
        difficulty: 'Táctico',
        fixedPieces: fp('bd8:k bc7:p wd6:k'),
        optimalCost: 4,
        parCost: 5,
      },
      {
        id: 'w3-6',
        number: 6,
        title: 'VI. Espejo Vienés',
        subtitle: 'Peón y caballo superan a dos torres simétricas.',
        difficulty: 'Táctico',
        fixedPieces: fp('be8:k bd8:r bf8:r be7:p wa1:k'),
        optimalCost: 4,
        parCost: 5,
      },
      {
        id: 'w3-7',
        number: 7,
        title: 'VII. El Reloj de Bronce',
        subtitle: 'Una sola moneda en g6 decide la partida.',
        difficulty: 'Maestro',
        fixedPieces: fp('bh8:k bg8:b bh7:p wf6:k'),
        optimalCost: 1,
        parCost: 3,
      },
      {
        id: 'w3-8',
        number: 8,
        title: 'VIII. Celada de Invierno',
        subtitle: 'Con b6 y c8 cerradas, un peón en a6 rompe el muro.',
        difficulty: 'Maestro',
        fixedPieces: fp('ba8:k ba7:p bb7:p wc7:k'),
        forbiddenSquares: ['b6', 'c8'],
        optimalCost: 1,
        parCost: 3,
      },
      {
        id: 'w3-9',
        number: 9,
        title: 'IX. Gran Maestro Tacaño',
        subtitle: 'El examen final de la tercera semana.',
        difficulty: 'Maestro',
        fixedPieces: fp('bg8:k bf8:r bf7:p bh7:p wg6:k'),
        forbiddenSquares: ['h6', 'g7'],
        optimalCost: 9,
        parCost: 10,
      },
    ],
  },
];

export function getDailyPuzzleForDate(date = new Date()): {
  puzzle: Puzzle;
  dayNumber: number;
  dateKey: string;
} {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  const dateKey = `${year}-${month}-${day}`;

  const epoch = Date.UTC(2026, 11, 17); // 2026-12-17
  const todayUtc = Date.UTC(year, date.getUTCMonth(), date.getUTCDate());
  const daysSinceLaunch = Math.max(0, Math.floor((todayUtc - epoch) / 86400000));

  const base = DAILY_PUZZLES[daysSinceLaunch % DAILY_PUZZLES.length];
  const dayNumber = daysSinceLaunch + 1;

  return {
    puzzle: {
      ...base,
      number: dayNumber,
    },
    dayNumber,
    dateKey,
  };
}

export function findPuzzleById(puzzleId: string): Puzzle | null {
  const daily = DAILY_PUZZLES.find((p) => p.id === puzzleId);
  if (daily) return daily;
  for (const week of STORY_WEEKS) {
    const level = week.levels.find((l) => l.id === puzzleId);
    if (level) return level;
  }
  return null;
}

export function isWeekUnlocked(week: StoryWeek, now = new Date()): boolean {
  const unlockMs = new Date(`${week.unlockDate}T00:00:00Z`).getTime();
  return now.getTime() >= unlockMs;
}
