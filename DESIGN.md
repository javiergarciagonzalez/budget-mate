# Budget Mate — Manifiesto de Diseño, Reglas y Alma del Proyecto

## 1. El Alma del Proyecto: «La Economía de la Elegancia»

Los puzles clásicos de ajedrez son elitistas y binarios: o ves la línea exacta de Gran Maestro o fallas.
**Budget Mate** le da la vuelta a la fantasía del ajedrez:
> *«Cualquiera puede derribar a un rey con una dama y dos torres. Un maestro lo hace con un caballo cojo y un peón.»*

No es un test de memoria táctica; es un juego de **ingeniería minimalista y tacañería creativa**.
La referencia física y emocional no es una app SaaS oscura, sino **la mesa de un club de ajedrez clásico**: el tapete de fieltro verde, las monedas de latón sobre la madera para apostar, el peso de las piezas Staunton y la planilla de papel donde anotas tu jugada y te ponen un sello de tinta al terminar.

---

## 2. Dirección Estética (Anti-Plantilla Tailwind)

Nada de `#0b1120`, tarjetas grises `rounded-xl` idénticas, iconos genéricos de dashboard ni etiquetas `UPPERCASE` espaciadas. Todo elemento visual responde a un objeto físico del mundo del ajedrez:

### Paleta Material («Salón de Club & Planilla»)
- **Tapete de Club (`#16261E`)**: Verde fieltro profundo de mesa de torneo (fondo principal en móvil, reposado y con textura sutil de grano, no negro plano).
- **Papel de Planilla (`#EAE3D2`)**: Papel crema denso con líneas finas de cuaderno de anotación para el panel de jugadas, presupuesto y certificado de victoria.
- **Tinta de Estilográfica (`#1A1917`)**: Texto principal sobre papel, nítido y editorial.
- **Tablero de Nogal y Arce (`#DFC8A2` / `#8A5A3B`)**: Madera cálida con marco fino biselado y coordenadas integradas con discreción tipográfica.
- **Latón Acuñado (`#C4963F`)**: El presupuesto se representa como **monedas/fichas reales** que gastas al sacar piezas de la caja, no un número frío en una caja gris.
- **Lacre / Tinta de Sello (`#9E2A2B`)**: Para sellar el jaque mate óptimo, errores de jaque ilegal o intentos gastados.

### Tipografía con Carácter
- **Titulares y Numeración de Puzle**: *Fraunces* o *Newsreader* (serif con carácter editorial de columna clásica de ajedrez de periódico / libro soviético de finales).
- **Interfaz, Notación Algebraica y Datos**: *Plus Jakarta Sans* / *JetBrains Mono* exclusivamente para la notación de planilla (`1. Cf7#`).

### Piezas y Tacto (Micro-interacciones con sentido)
- **La Caja de Madera (Bandeja de compra)**: Las 5 piezas descansan en un estuche dividido con su precio grabado. Al elegir o colocar una pieza, tiene sombra de elevación y caída seca sobre el escaque.
- **Piezas Fijas vs. Compradas**: Las piezas blancas compradas llevan un sutil aro de latón en la base (son «tu inversión»); las piezas fijas del tablero son de marfil/ébano mate sin aro, para distinguirlas al instante sin «puntos negros» feos encima.

---

## 3. Reglas Finales Cerradas (Eliminando Exploits)

En el prototipo v1 apareció un exploit evidente: poner un peón en 7ª fila por **1 punto** y coronar Dama (`a8=Q#`) en la jugada 1. Para que el meta sea profundo y justo:

1. **Ley del Peón (Prohibido colocar en 7ª fila)**:
   - Los peones blancos solo pueden colocarse entre las **filas 2 y 6** (nunca en la 1 ni en la 7/8). Si quieres coronar por 1 punto, tendrás que colocarlo en 6ª y lograr avanzar y coronar en 2 jugadas sin que te lo frenen.
2. **Casillas Prohibidas («Zonas Vigiladas» — opcional en puzles medios/difíciles)**:
   - Algunos tableros diarios pueden incluir 2-4 casillas marcadas donde no puedes *desplegar* piezas inicialmente (aunque sí mover a ellas después), obligando a maniobrar en vez de soltar una Dama pegada al rey negro.
3. **Prohibido Jaque Inicial**:
   - El tablero inicial debe ser 100% legal con turno de blancas (el rey negro no puede empezar amenazado, ni el rey blanco puede quedar en jaque mutuo).
4. **Jerarquía Oficial de Puntuación (Desempate)**:
   1. **Presupuesto gastado (pts)** — Menos puntos siempre gana.
   2. **Velocidad del mate** — A igualdad de puntos, *Mate en 1* supera a *Mate en 2*.
   3. **Limpieza («A la primera» ⚡)** — Tienes **3 intentos de ensayo** para tu puntuación oficial del día. Si aciertas al primer intento sin fallar, obtienes el sello *Resolución Limpia*. Después de resolverlo, se desbloquea el **Modo Laboratorio** libre para experimentar y rebajar puntos.

---

## 4. El Meta y la Progresión

- **Curva semanal tipo NYT**: Lunes directo y satisfactorio (3-5 pts, 1-2 piezas) → Domingo retorcido (combinaciones de piezas menores, bloqueos, zugzwang, 2 jugadas obligatorias).
- **3 Estándares por Puzle**:
  - *Resuelto*: Doy mate como sea (baja barrera de entrada: nadie se queda atascado).
  - *Par del Club*: Presupuesto razonable (ej. 5 pts).
  - *Presupuesto Óptimo*: El mínimo matemático verificado por el motor.
- **«Recetas Creativas»**: Si el óptimo es 4 pts, el juego reconoce cómo lo hiciste (*«La vía del Caballo: ♞+♟️»* vs *«Infantería Pura: ♟️♟️♟️♟️»*).
- **El Presupuesto Semanal**: Tu gasto total de lunes a domingo suma una tarjeta semanal (como el par de un campo de golf de 7 hoyos).

---

## 5. Competitividad y Capa Social (Sin Login Obligatorio)

Con un backend ligero (API + SQLite en el contenedor Docker del NAS):

1. **Campana de la Comunidad en Vivo**:
   - Al resolver, ves el gráfico de barras real con cuántos puntos ha gastado la gente hoy (`"Has gastado menos que el 88% de jugadores hoy"`) y cuáles han sido las recetas más populares (ocultando con `?` las recetas más baratas que la tuya hasta que te rindas o las igualas).
2. **Mesas Privadas / Clubs por Enlace (`/club/nombre`)**:
   - Eliges un apodo (identificado por token local en el navegador + código corto por si cambias de móvil).
   - Creas un Club para tu grupo de amigos y compartes el enlace: ranking diario del club y acumulado semanal estilo liga de golf (gana quien menos puntos acumule en la semana).
3. **Compartir sin Spoilers**:
   - Tarjeta visual descargable o texto limpio que enseña tu presupuesto, en cuántas jugadas diste el mate y tu percentil, **sin revelar qué piezas exactas compraste** para no estropear la deducción al grupo:
     ```text
     Budget Mate #14 — 4 pts ⚡
     🪙🪙🪙🪙 · Mate en 2 (Óptimo)
     Top 9% hoy · budgetmate.garciagon.com
     ```
4. **Modo «Arma el Reto» (UGC)**:
   - Colocas un rey negro + defensores, el servidor/cliente calcula en 2 segundos si tiene solución y cuál es el mínimo real, y te da una URL única para retar a alguien.
