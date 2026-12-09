# Guía Archivo por Archivo — TP7 (Monitor de Red en Tiempo Real)

Este documento explica **qué hace cada archivo del proyecto `tp7`**, qué exporta, cómo se conecta con los demás archivos y por qué existe. Está ordenado por capas para que puedas recorrer el proyecto de adentro hacia afuera sin perderte.

---

## Mapa rápido de carpetas

```text
tp7/
├── lib/              → Lógica pura de negocio, tipos TypeScript y simulador Kafka en memoria
├── app/              → Rutas de Next.js 15 App Router, layout raíz y estilos globales
├── components/       → Los 4 módulos visuales del dashboard NOC
│   └── ui/           → Componentes base reutilizables de shadcn/ui
├── tests/            → Pruebas automatizadas deterministas con Node.js
├── docs/             → Documentación de estudio, decisiones y guías
└── (raíz)            → Configuración de Next.js, TypeScript, Tailwind, shadcn/ui y npm
```

---

## 1. Capa de Dominio y Simulación (`/lib`)

### `lib/types.ts`
- **Qué hace**: Define **todos los contratos de tipos TypeScript** compartidos entre el simulador, los tests y la interfaz visual. No contiene lógica ejecutable; solo tipos e interfaces.
- **Qué define / exporta**:
  - Estados y categorías: `NodeStatus` (`'online' | 'degraded' | 'offline'`), `NodeTrend` (`'improving' | 'worsening' | 'stable'`), `NetworkEventType` (`'NODE_STATUS_CHANGE' | 'LATENCY_UPDATE' | 'CONNECTION_CHANGE' | 'ALARM'`), `AlarmSeverity` (`'critical' | 'warning' | 'info'`), `AlarmMetric` (`'status' | 'latency' | 'connections'`).
  - Entidades principales: `NetworkNode`, `NodeDefinition`, `NodeUpdatePatch`, `EventMetadata` (`topic`, `partition`, `offset`, `producerId`, `correlationId`).
  - **Unión discriminada `NetworkEvent`**: une los 4 tipos de evento (`BaseNetworkEvent<TType, TData>`) con su payload exacto (`NodeStatusChangeData`, `LatencyUpdateData`, `ConnectionChangeData`, `AlarmEventData`).
  - Estado agregado para la UI: `LatencyDataPoint` (un punto temporal con las 5 series `'node-1'`..`'node-5'`), `ActiveAlarm`, `NetworkStats`, `SimulatorSnapshot`.
  - Contratos de suscripción y configuración: `EventListener`, `SnapshotListener`, `KafkaSimulatorOptions`, interfaz `KafkaNetworkSimulator`.
- **Con quién se conecta**: Lo importan `lib/kafka-simulator.ts`, `app/page.tsx`, los 4 componentes de `/components` y `tests/kafka-simulator.test.ts`.
- **Por qué importa**: Centralizar los tipos garantiza que si cambia una propiedad de un nodo o evento, TypeScript avise en todo el proyecto en tiempo de compilación.

---

### `lib/kafka-simulator.ts`
- **Qué hace**: Es el **corazón del TP7**. Implementa desde cero (en TypeScript puro, sin librerías externas de colas ni Docker) la simulación de los 5 nodos de red, el productor de eventos, la cola FIFO tipo Kafka, el motor de alarmas y el sistema de suscripción Pub/Sub.
- **Qué exporta**:
  - **Constantes de contrato**: `LATENCY_HISTORY_LIMIT = 20`, `EVENT_LOG_LIMIT = 50`, `MIN_INTERVAL_MS = 1000`, `MAX_INTERVAL_MS = 3000`, `MIN_LATENCY_MS = 50`, `MAX_LATENCY_MS = 500`, `WARNING_LATENCY_THRESHOLD_MS = 300`, `INFO_CONNECTIONS_THRESHOLD = 50`, `INITIAL_NODES` (los 5 nodos geográficos).
  - **Clase `KafkaNetworkSimulator`** y **fábrica `createKafkaSimulator(options?)`**.
- **Qué hace internamente**:
  - `start()` / `stop()` / `isRunning()` / `reset()`: controlan de forma idempotente el temporizador `setTimeout` aleatorio cada `1–3 s`.
  - `step(forcedNodeId?)`: ejecuta un ciclo de simulación — elige 1 o 2 nodos, calcula el siguiente estado con la máquina de estados (`computeNextStatus`, sin saltos directos `online ↔ offline`), recalcula latencia acotada a `[50, 500]` (`computeNextLatency`), conexiones (`computeNextConnections`) y tendencia (`calculateTrend`).
  - `applyNodeUpdate(nodeId, patch)`: aplica cambios parciales deterministas pasando por exactamente las mismas reglas (usado en los tests para probar valores límite).
  - `evaluateNodeAlarms()`: evalúa de forma independiente las 3 reglas (`offline` → Crítico, `latency > 300` → Advertencia, `activeConnections < 50` → Info), evita duplicados usando `Map` con clave `${nodeId}:${metric}` y resuelve automáticamente las alarmas al normalizarse la métrica.
  - `recordLatencyPoint()`: guarda un punto de las 5 latencias y recorta `latencyHistory` a los últimos 20.
  - `flushBrokerQueue()`: ordena `brokerQueue` por `timestamp` ascendente y `metadata.offset` ascendente, recorta `eventLog` a los últimos 50 y notifica a `eventListeners` aislando cada callback en un `try/catch`.
  - `subscribe()` / `subscribeSnapshot()`: permiten registrar múltiples suscriptores y devuelven funciones de desuscripción idempotentes.
  - Getters (`getSnapshot()`, `getNodes()`, `getLatencyHistory()`, `getEventLog()`, `getActiveAlarms()`, `getStats()`): devuelven **copias defensivas** para evitar mutaciones externas.
- **Con quién se conecta**: Importa tipos de `lib/types.ts`; es importado por `app/page.tsx` y `tests/kafka-simulator.test.ts`.

---

### `lib/utils.ts`
- **Qué hace**: Provee la función utilitaria `cn(...inputs)` estándar de `shadcn/ui`.
- **Qué contiene**: Combina `clsx` (para clases condicionales) y `tailwind-merge` (para resolver conflictos entre clases Tailwind, por ejemplo si un componente tiene `border-slate-800` por defecto y recibe `border-red-500` por prop).
- **Con quién se conecta**: Lo importan `components/ui/card.tsx`, `components/ui/badge.tsx`, `components/stats-overview.tsx`, `components/node-card.tsx` y `components/event-log.tsx`.

---

## 2. Capa de App Router y Estilos (`/app`)

### `app/layout.tsx`
- **Qué hace**: Es el **Server Component raíz** de Next.js 15 App Router que envuelve toda la aplicación.
- **Qué contiene**:
  - Importa `./globals.css`.
  - Exporta `metadata` (`title: 'Monitor de Red en Tiempo Real — TP7'` y descripción en español para el `<head>` HTML).
  - Renderiza `<html lang="es" className="dark">` y `<body className="min-h-screen bg-slate-950 font-sans text-slate-100 antialiased ...">{children}</body>`.
- **Por qué no tiene `'use client'`**: Solo define estructura HTML estática y metadatos, por lo que corre en el servidor sin enviar JavaScript innecesario al navegador.

---

### `app/globals.css`
- **Qué hace**: Configura **Tailwind CSS v4** y define toda la paleta de colores oscuros NOC del proyecto (reemplazando al viejo `tailwind.config.ts`).
- **Qué contiene**:
  - `@import "tailwindcss";` y `@import "tw-animate-css";`.
  - `@custom-variant dark (&:is(.dark *));` para activar utilidades dark cuando el `<html>` tiene la clase `.dark`.
  - Bloque `@theme inline`: define fuentes del sistema (`--font-sans`, `--font-mono`), tokens de color (`--color-background`, `--color-card`, `--color-primary`, `--color-destructive`, `--color-chart-1`..`--color-chart-5`) y radios de borde.
  - Bloque `:root, .dark`: asigna los valores hexadecimales del tema oscuro (`#020617`, `#0f172a`, `#10b981`, `#ef4444`, etc.) y `color-scheme: dark`.
  - `@layer base`: aplica borde y fondo por defecto al `body`.

---

### `app/page.tsx`
- **Qué hace**: Es la **página principal del dashboard** (`/`), marcada con `'use client'`. Orquesta el ciclo de vida del simulador y distribuye los datos a los 4 componentes visuales.
- **Qué hace paso a paso**:
  1. Inicializa `const [snapshot, setSnapshot] = useState<SimulatorSnapshot | null>(null)` para que SSR y el primer render del cliente coincidan (evita *Hydration Mismatch*).
  2. En `useEffect`: crea el simulador con `createKafkaSimulator()`, carga el snapshot inicial, se suscribe con `subscribeSnapshot(setSnapshot)` y llama a `simulator.start()`.
  3. En el `return` de `useEffect`: ejecuta `unsubscribe()` y `simulator.stop()` para limpiar el temporizador al desmontar (compatible con React 19 `StrictMode`).
  4. Renderiza el encabezado (*"Monitor de Red en Tiempo Real"*, subtítulo e indicador animado `"EN VIVO"`), el loader mientras `snapshot === null`, y una vez inicializado renderiza:
     - `<StatsOverview stats={snapshot.stats} />`
     - Grilla responsiva con 5 `<NodeCard />`
     - Grilla inferior de 12 columnas: `<LatencyChart />` (7 cols) + `<EventLog />` (5 cols).
- **Con quién se conecta**: Importa `createKafkaSimulator` desde `lib/kafka-simulator.ts`, `SimulatorSnapshot` desde `lib/types.ts` y los 4 componentes de `/components`.

---

## 3. Componentes del Dashboard (`/components`)

### `components/stats-overview.tsx`
- **Qué hace**: Renderiza la fila superior con las **4 tarjetas de estadísticas generales** de la red (`'use client'`).
- **Qué recibe**: `stats: NetworkStats`.
- **Qué muestra**:
  1. **Nodos Activos**: `{activeNodes} / {totalNodes}` (verde si todos están activos, ámbar si hay alguno fuera de línea).
  2. **Latencia Promedio**: `{averageLatency} ms` (resalta en ámbar si supera `300 ms`).
  3. **Total de Conexiones**: suma de conexiones activas de los 5 nodos.
  4. **Alarmas Activas**: `{activeAlarmsCount}` (verde si es `0`, borde ámbar e ícono rojo si es `> 0`).
- **Con quién se conecta**: Usa `Card*` de `components/ui/card.tsx`, íconos de `lucide-react` (`Server`, `Activity`, `Network`, `Bell`) y `cn` de `lib/utils.ts`.

---

### `components/node-card.tsx`
- **Qué hace**: Renderiza la **tarjeta individual de estado** para uno de los 5 nodos de red (`'use client'`).
- **Qué recibe**: `node: NetworkNode`.
- **Qué contiene**:
  - Mapa `STATUS_CONFIG`: traduce `'online' | 'degraded' | 'offline'` a etiqueta en español (`En línea`, `Degradado`, `Caído`), variante de `Badge`, punto luminoso verde/ámbar/rojo y borde de tarjeta.
  - Mapa `TREND_CONFIG`: traduce `'improving' | 'worsening' | 'stable'` a `Mejorando` (flecha hacia abajo verde), `Empeorando` (flecha hacia arriba roja) o `Estable` (guion gris).
  - Formateador `Intl.DateTimeFormat('es-AR', { hour12: false })` para mostrar la hora de `lastUpdated` en formato `HH:mm:ss`.
  - Muestra nombre, ID (`node-1`..`node-5`), latencia en ms (ámbar si `> 300`), conexiones activas (celeste si `< 50`), tendencia y última actualización.
- **Con quién se conecta**: Usa `Card*` (`components/ui/card.tsx`), `Badge` (`components/ui/badge.tsx`), `cn` (`lib/utils.ts`) y `lucide-react`.

---

### `components/latency-chart.tsx`
- **Qué hace**: Renderiza el **gráfico de líneas en tiempo real** de la latencia histórica de los 5 nodos usando **Recharts** (`'use client'`).
- **Qué recibe**: `data: LatencyDataPoint[]` (máximo 20 puntos) y `nodes: NetworkNode[]`.
- **Qué contiene**:
  - `NODE_SERIES`: asigna un color fijo y distinguible a cada nodo (`#10b981`, `#3b82f6`, `#f59e0b`, `#ec4899`, `#8b5cf6`).
  - `CustomLatencyTooltip`: tooltip oscuro en español que muestra la hora y la latencia exacta en ms de los 5 nodos al pasar el cursor.
  - Guard `mounted` (`useState(false)` + `useEffect(() => setMounted(true), [])`): evita warnings de `ResponsiveContainer` antes del montaje en el DOM.
  - `<LineChart>` con eje Y fijo `[0, 500] ms`, eje X `timeLabel`, leyenda y 5 `<Line type="monotone" dot={false} isAnimationActive={false} />` para actualizaciones fluidas sin parpadeos.
  - Contador `{data.length} / 20 muestras` en el encabezado.
- **Con quién se conecta**: Usa `recharts`, `Card*` (`components/ui/card.tsx`) y `lib/types.ts`.

---

### `components/event-log.tsx`
- **Qué hace**: Renderiza el **registro scrolleable de los últimos 50 eventos y alarmas** emitidos por el simulador Kafka (`'use client'`).
- **Qué recibe**: `events: NetworkEvent[]` (en orden cronológico `antiguo → nuevo`).
- **Qué contiene**:
  - Invierte una copia (`[...events].reverse()`) para mostrar los eventos más recientes arriba sin mutar la prop.
  - `getEventBadge(event)`: asigna etiqueta y estilo (`Crítico` rojo, `Advertencia` ámbar, `Info` celeste para alarmas; `Estado`, `Latencia`, `Conexiones` para telemetría).
  - `renderEventIcon(event)`: elige el ícono de `lucide-react` según severidad o tipo (`OctagonAlert`, `AlertTriangle`, `Info`, `RefreshCw`, `Activity`, `Cable`).
  - Resalta visualmente las filas de alarmas críticas y advertencias, muestra timestamp `HH:mm:ss`, nombre del nodo, descripción en español y el contador `{orderedEvents.length} / 50`.
- **Con quién se conecta**: Usa `Card*`, `Badge`, `cn`, `lucide-react` y `lib/types.ts`.

---

## 4. Primitivos de UI — shadcn/ui (`/components/ui`)

### `components/ui/card.tsx`
- **Qué hace**: Implementa las piezas reutilizables de tarjeta de `shadcn/ui` adaptadas al tema oscuro NOC (`bg-slate-900/80`, bordes `slate-800/80`, sombra sutil y `backdrop-blur-sm`).
- **Qué exporta**: `Card`, `CardHeader`, `CardTitle`, `CardDescription`, `CardAction`, `CardContent`, `CardFooter`.
- **Con quién se conecta**: Lo usan los 4 componentes de `/components`.

---

### `components/ui/badge.tsx`
- **Qué hace**: Implementa el componente de etiqueta/píldora `Badge` de `shadcn/ui` usando `class-variance-authority` (`cva`).
- **Qué exporta**: `Badge`, `badgeVariants`, interfaz `BadgeProps` con las variantes `default` (verde), `secondary` (gris), `destructive` (rojo), `warning` (ámbar), `info` (celeste) y `outline`.
- **Con quién se conecta**: Lo usan `components/node-card.tsx` y `components/event-log.tsx`.

---

## 5. Pruebas Automatizadas (`/tests`)

### `tests/kafka-simulator.test.ts`
- **Qué hace**: Suite de **pruebas automatizadas de caja negra** que verifica toda la lógica del simulador de forma 100% determinista ejecutando `npm test` (`node --test tests/*.test.ts`).
- **Qué contiene**:
  - Helpers `createSeededRandom(seed)` (PRNG Mulberry32) y `createSteppingClock()` para eliminar la aleatoriedad y el tiempo real en los tests.
  - Pruebas que validan: constantes y 5 nodos iniciales, transiciones FSM realistas sin saltos `online → offline`, clamping `[50, 500]`, generación de los 4 tipos de evento con metadatos Kafka completos, múltiples suscriptores + aislamiento de errores, orden cronológico estricto incluso ante retroceso del reloj, evaluación/resolución de las 3 reglas de alarma en valores límite (`300` vs `301`, `50` vs `49`, `offline`) y límites FIFO (`20` y `50`).
- **Con quién se conecta**: Importa `lib/kafka-simulator.ts`, `lib/types.ts` y los módulos nativos `node:test` y `node:assert/strict`.

---

## 6. Archivos de Configuración y Raíz del Proyecto

| Archivo | Qué hace exactamente |
|---|---|
| `package.json` | Manifiesto del proyecto (`tp7-network-monitor`): define los scripts (`dev`, `build`, `start`, `test`) y las dependencias (`next`, `react`, `recharts`, `lucide-react`, `tailwindcss`, `clsx`, `tailwind-merge`, `class-variance-authority`, `typescript`). |
| `package-lock.json` | Árbol exacto de versiones instaladas por `npm` para asegurar instalaciones reproducibles en cualquier máquina. |
| `tsconfig.json` | Configuración de TypeScript: `strict: true`, `noEmit: true`, `allowImportingTsExtensions: true` (clave para correr `node --test` directo sobre `.ts`), plugin de Next.js y alias `@/*` apuntando a la raíz `./*`. |
| `next.config.ts` | Archivo de configuración de Next.js 15 (actualmente vacío con los defaults óptimos de Next 15). |
| `postcss.config.mjs` | Conecta el plugin `@tailwindcss/postcss` para que Next.js procese Tailwind CSS v4 al compilar `app/globals.css`. |
| `components.json` | Configuración oficial de `shadcn/ui` (estilo `new-york`, `rsc: true`, `tsx: true`, `app/globals.css`, alias `@/components`, `@/lib/utils`, íconos `lucide`). |
| `.gitignore` | Lista los archivos y carpetas que Git debe ignorar (`node_modules`, `.next`, `build`, `.env*`, `*.tsbuildinfo`, `next-env.d.ts`, etc.). |
| `next-env.d.ts` | Archivo autogenerado por Next.js que agrega las definiciones de tipos globales de Next.js al proyecto TypeScript (no se edita a mano). |
| `tsconfig.tsbuildinfo` | Caché incremental autogenerada por TypeScript (`incremental: true`) para acelerar compilaciones y chequeos de tipos (no se edita a mano). |
| `README.md` | Documentación de entrada del repositorio: descripción rápida del TP7, requisitos, estructura y comandos para instalar, correr, testear y compilar. |
| `explicacion_y_plan_tp7.md` | Documento académico general en la raíz del proyecto que resume conceptos, decisiones y funcionamiento en un solo archivo. |

---

## 7. Carpeta de Documentación de Estudio (`/docs`)

| Archivo | Qué contiene |
|---|---|
| `docs/01_conocimientos_previos_tp7.md` | Explicación didáctica de todos los conceptos previos nuevos (EDA, Pub/Sub, Kafka, NOC, FSM, Next.js 15 App Router, SSR/Hidratación, React 19, Tailwind v4, Recharts, shadcn/ui). |
| `docs/02_enfoque_y_decisiones_tp7.md` | Cómo se encaró el proyecto etapa por etapa y justificación detallada de cada decisión técnica frente a las alternativas descartadas. |
| `docs/03_funcionamiento_completo_tp7.md` | Explicación completa del funcionamiento de punta a punta: diagrama de flujo, ciclo de vida tick a tick y detalle de módulos. |
| `docs/04_resumen_estudio_tp7.md` | Resumen condensado para estudiar: elevator pitch, flujo en 6 pasos, tabla de números clave y preguntas típicas de defensa oral. |
| `docs/05_guia_archivo_por_archivo_tp7.md` | Este documento: inventario completo explicando qué hace cada archivo del proyecto. |

---

## 8. Carpetas Autogeneradas (No se editan a mano)

- **`node_modules/`**: Contiene todas las librerías de terceros descargadas por `npm install` (Next.js, React, Recharts, Tailwind, etc.). Se regenera ejecutando `npm install`.
- **`.next/`**: Carpeta de salida y caché generada por Next.js al ejecutar `npm run dev` o `npm run build` (bundles compilados, manifiestos de rutas y tipos internos). Se regenera automáticamente al compilar o levantar el servidor.
