# Referencia de diseño: MacroFactor (nutrición) y MacroFactor Workouts

Notas tomadas de 40 capturas (Xiaomi 15, 1200×2670) en `Fotos ejemplo/`. Colores medidos sobre los píxeles.
Es una guía de estilo y de cómo se ordena la información; no se copia código, marca ni imágenes.

## 1. Lenguaje visual

| Qué | Cómo se ve | Medido |
|---|---|---|
| Fondo de página / secciones | gris casi negro | `#141414` |
| Zona "hero" (arriba) y tarjetas | gris oscuro plano, sin borde ni sombra | `#1F1F1F` |
| Pistas, barras vacías, controles apagados | gris medio | `#333333` |
| Buscador, inputs | gris más claro | `#383838` |
| Texto principal / secundario | blanco / gris | `#FFFFFF` / `#A6A6A6` |
| Botón principal | **píldora blanca a todo el ancho, texto negro** ("Start Workout", "Save") | `#FFFFFF` |
| Botón "+" central | círculo blanco con "+" negro en el centro de la barra inferior | — |
| Colores de datos | calorías azul `#689FFA`, proteína salmón `#FF8661`, grasa amarillo `#FFD25F`, carbos verde `#5DB986`, peso/tendencia morado, hábitos verde | — |
| Badges de esfuerzo (RIR) | círculos chicos: 3 y 2 naranja `#FBAA12`, 1 y 0 rojo | — |

- **Títulos de pantalla**: palabra en MAYÚSCULAS, tipografía extendida (ancha) y muy gruesa: DASHBOARD, WORKOUT, LEVELS, MORE, TODAY, STRATEGY. A la derecha, botones redondos grises (filtros, calendario, +, ⋮).
- **Títulos de sección**: frase normal, semibold, blancos ("Insights & Analytics", "Habits", "Body Metrics"); a la derecha un link subrayado "See All".
- **Números grandes en peso regular**, no en negrita (595, 1166, 88.2 kg); la unidad va al lado, más chica y gris.
- Esquinas: tarjetas ~16 px, píldoras totalmente redondas.
- Mucho espacio vacío, nada de degradados ni sombras; la jerarquía sale del tono de gris.

## 2. Estructura y navegación

- **Barra inferior fija** (fondo `#1E1E1E`): 4 secciones con ícono + texto y un **"+" grande al centro** (registro rápido). La activa en blanco y negrita; las otras en gris.
  - Nutrición: Dashboard · Food Log · (+) · Strategy · More
  - Workouts: Dashboard · Workout · (+) · Levels · More
- **Buscador fijo sobre la barra** ("Search for a food" + código de barras) y un botón redondo de IA al lado.
- **Hojas inferiores** (bottom sheets) para todo lo secundario: manija arriba, ✕ a la izquierda, título centrado, filas con ícono, texto y chevron.
- **"More"** = perfil (círculo blanco con iniciales, "Member since…"), listas agrupadas (General, Feature Settings, Data Management, Community & Support, Other) y un selector de tema con miniaturas.

## 3. Cómo muestran la información

1. **Hero en carrusel con puntitos** (arriba del dashboard): tres vistas que se deslizan, cada una con su **segmentado** abajo (pista gris + píldora blanca para la opción activa):
   - *Semana*: matriz días × métricas (una barrita por día y por macro, el día de hoy enmarcado en blanco) y a la derecha el valor del día "595 of 1761".
   - *Balance*: barras de 30 días + línea punteada del objetivo, y la fórmula "1433 − 2266 = −833".
   - *Hoy*: arco grande (gauge) con el número central y a los lados "Remaining" / "Target"; debajo tres barras finas de color por macro "46 / 149 g".
2. **Tarjetas de insight en grilla de 2 columnas**: título, subtítulo ("Last 7 Days"), mini gráfico (línea o barras), divisor, **valor grande + unidad + chevron**. Toda la tarjeta abre el detalle.
3. **Hábitos**: grilla de puntitos de 30 días (encendidos en color) + "2/7 this week".
4. **Anillos semanales**: tres círculos (Músculos / Series / Ejercicios) "0 · 42 left", el del medio más grande.
5. **Tira de días**: círculos con número y día abreviado; el borde del círculo es un **anillo de progreso** de ese día; hoy con un punto debajo; bajo la tira, los totales del día con barritas de color.
6. **Detalle de una métrica**: pestañas con ícono y subrayado (Sets / Volume), resumen "Average / Total" con números grandes, rango de fechas, gráfico con eje a la derecha, selector de rango en píldoras **1W 1M 3M 6M 1Y All** + "D ▾", leyenda en tarjeta y una **tarjeta explicativa morada** con ampolleta ("What is Weight Trend?").
7. **Calendario mensual**: grilla de círculos; días registrados con anillo verde; mes y año en píldoras desplegables; leyenda Tracked / Untracked; "Streak 0 days".
8. **Registro del día (timeline)**: píldoras de hora (7 AM, 8 AM…) con "+" para agregar; los registros como tarjetas con ícono, nombre, macros y botón redondo de editar.
9. **Programa**: lista de días (Upper / Rest Day / Lower…) con casilla cuadrada para marcar, ejercicios resumidos en una línea y **chips de músculos** (rectángulos grises chicos).
10. **Detalle de entrenamiento**: "Target Muscles" en tarjetas horizontales con una **figura del cuerpo con los músculos en azul**; lista de ejercicios con foto (o monograma "KF" si no hay), series numeradas con rango de reps y badge RIR; menú ⋮; botón blanco fijo "Start Workout".
11. **Entrenamiento en curso**: cronómetro general + descanso arriba; tira de miniaturas de los ejercicios con barra de avance; nombre del ejercicio y "Set 1 of 3"; chips (Info, Warm Up, Targets); tabla Set / objetivo / kg / reps / ✓ con inputs grises.
12. **Selector de ejercicios**: filtros en píldoras (equipo ▾, tipo ▾), músculos como tarjetas con figura, secciones con "See 155 More", filas con foto + nombre + músculos + botón "+" redondo; buscador abajo con "Done".
13. **Levels**: silueta del cuerpo como mapa de calor y lista por músculo (figura + "0 sets"), separada en tren superior e inferior.
14. **Personalizar dashboard**: "Primary Focus" como tarjetas con switch; cada sección con flechas ↑↓ para ordenar, filas con manija para arrastrar, deslizar para borrar (rojo), botón gris "Add or Remove…" y "Reset to App Defaults" en rojo.
15. **Strategy / check-in**: anillo enorme con "1 DAY until check-in" y leyenda con íconos.

## 4. Cómo lo llevamos a APEX

| MacroFactor | APEX |
|---|---|
| Paleta gris neutra `#141414 / #1F1F1F / #333 / #383838` | Nueva paleta **"Carbón"** (por defecto) en `globals.css`; las demás paletas siguen disponibles |
| Títulos anchos en mayúsculas | `Topbar` con fuente extendida (Archivo, ancho 125, vía `next/font`) en mayúsculas |
| Botón principal blanco | Botón primario = píldora blanca con texto negro; el color de acento queda para datos y destacados |
| Barra inferior con "+" central | `MobileNav`: 4 pestañas + "+" que abre un menú rápido (Registrar WOD, Nuevo récord, Reservar clase, Timer; coach: Publicar WOD, Tomar asistencia) |
| Hero en carrusel con segmentado | Inicio del atleta: Semana (matriz días × WOD/clase/récord), Hoy (arco del WOD y la racha), Liga |
| Tarjetas de insight 2×N con mini gráfico | Inicio: Récords, Asistencia, Benchmarks, XP de la semana, Peso corporal… cada una abre su detalle |
| Hábitos con puntitos | Asistencia y registro de WOD de los últimos 30 días |
| Tira de días con anillos | `/wod`, `/classes` y `/coach/publish-wod`: el anillo = completado ese día |
| Detalle con rangos 1W…All | `/prs` y estadísticas del coach |
| Levels con figura del cuerpo | `/league` + recuperación muscular (ya existe `BodyFigure`) |
| More agrupado | `/settings` con perfil arriba y grupos |
| Personalizar | Ya existe `WidgetBoard`; adoptar flechas ↑↓, filas con manija y "Restablecer" en rojo |
