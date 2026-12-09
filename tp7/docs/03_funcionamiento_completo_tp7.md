# Explicación Completa del Funcionamiento del Proyecto — TP7

Este documento explica **en detalle cómo funciona todo el proyecto TP7**, recorriendo su arquitectura, el flujo de datos completo en tiempo real, cada archivo del código fuente y la suite de pruebas automatizadas.

---

## 1. Arquitectura General y Flujo de Datos

El sistema está dividido en dos capas claramente separadas:
1. **Capa de Dominio y Simulación (`/lib`)**: escrita en TypeScript puro, sin dependencias de React ni del navegador. Contiene los tipos y el motor `KafkaNetworkSimulator`.
2. **Capa de Presentación (`/app` y `/components`)**: aplicación Next.js 15 (App Router) que se suscribe al simulador y renderiza el tablero NOC en español en tema oscuro.

```mermaid
flowchart TD
    subgraph S1["1. Simulación de Red (cada 1 a 3 segundos)"]
        A["Reloj automático dispara un tick"] --> B["Elige 1 o 2 nodos al azar"]
        B --> C["Actualiza estado, latencia, conexiones y tendencia"]
    end

    subgraph S2["2. Motor de Eventos tipo Kafka (en memoria)"]
        C --> D["Genera eventos de cambio\n(estado, latencia, conexiones)"]
        C --> E["Revisa umbrales de alarma\n(caído / >300 ms / <50 conex.)"]
        C --> F["Guarda foto de latencias\n(últimos 20 puntos)"]
        D --> G["Cola Kafka (brokerQueue)\nOrdena cronológicamente y guarda\nlos últimos 50 eventos"]
        E --> G
        G --> H["Avisa a suscriptores\nde eventos individuales"]
    end

    subgraph S3["3. Actualización del Dashboard (React)"]
        F --> I["Arma Snapshot completo\n(nodos + gráfico + eventos + alarmas)"]
        G --> I
        I --> J["app/page.tsx actualiza el estado\ny redibuja los 4 módulos"]
        J --> K["StatsOverview\n(4 métricas globales)"]
        J --> L["5 × NodeCard\n(tarjetas de nodos)"]
        J --> M["LatencyChart\n(gráfico Recharts)"]
        J --> N["EventLog\n(lista de eventos)"]
    end
```

---

## 2. Estructura de Archivos del Proyecto

```text
tp7/
├── app/
│   ├── globals.css              # Tailwind CSS v4, tokens de tema oscuro NOC y variables CSS
│   ├── layout.tsx               # Server Component raíz (<html lang="es" className="dark">)
│   └── page.tsx                 # Client Component principal: orquesta simulador y dashboard
├── components/
│   ├── ui/
│   │   ├── badge.tsx            # Primitivo shadcn/ui (variantes default, warning, destructive, info, etc.)
│   │   └── card.tsx             # Primitivo shadcn/ui (Card, CardHeader, CardTitle, CardDescription, CardContent)
│   ├── stats-overview.tsx       # Panel superior con las 4 métricas generales de red
│   ├── node-card.tsx            # Tarjeta individual para cada uno de los 5 nodos
│   ├── latency-chart.tsx        # Gráfico multilínea Recharts con los últimos 20 puntos
│   └── event-log.tsx            # Registro scrolleable de los últimos 50 eventos y alarmas
├── lib/
│   ├── types.ts                 # Contratos TypeScript (nodos, eventos discriminados, snapshots)
│   ├── kafka-simulator.ts       # Motor de simulación de red y broker Kafka en memoria
│   └── utils.ts                 # Helper cn() (clsx + tailwind-merge)
├── tests/
│   └── kafka-simulator.test.ts  # Suite de pruebas automatizadas con node:test
└── docs/                        # Documentación de estudio, decisiones y funcionamiento
```

---

## 3. Ciclo de Vida Completo (Paso a Paso)

### Paso 1: Renderizado inicial en servidor (SSR)
1. Next.js renderiza `app/layout.tsx` (Server Component), que establece `<html lang="es" className="dark">`, el título `"Monitor de Red en Tiempo Real — TP7"` y el fondo `bg-slate-950`.
2. Dentro del layout se renderiza `app/page.tsx`. Como su estado inicial es `const [snapshot, setSnapshot] = useState<SimulatorSnapshot | null>(null)`, tanto el servidor como el primer frame del navegador renderizan el encabezado con el indicador `"EN VIVO"` y el estado de carga `"Inicializando monitor de red..."`. Esto evita cualquier *Hydration Mismatch*.

### Paso 2: Montaje en el cliente y arranque automático
Al montarse `HomePage` en el navegador, se ejecuta su `useEffect`:
1. Instancia el simulador llamando a `createKafkaSimulator()`.
   - El constructor ejecuta `initializeState()`: crea los 5 nodos iniciales en estado `'online'`, con latencias aleatorias en `[75, 165] ms`, conexiones en `[85, 220]`, tendencia `'stable'` y siembra 1 punto inicial en `latencyHistory`.
2. Toma la foto inicial con `setSnapshot(simulator.getSnapshot())`, reemplazando el loader por el dashboard completo.
3. Registra la vista como suscriptora mediante `simulator.subscribeSnapshot((nextSnapshot) => setSnapshot(nextSnapshot))`.
4. Inicia el reloj automático con `simulator.start()`, que agenda el primer tick vía `scheduleNextTick()`.

### Paso 3: Qué ocurre en cada tick (cada 1 a 3 segundos)
Cuando vence el `setTimeout` aleatorio entre `1000 ms` y `3000 ms`, se ejecuta `step()`:
1. **Marca de tiempo monotónica**: `nextTimestamp()` devuelve `Math.max(Math.round(this.now()), this.lastTimestamp)` para garantizar que el tiempo nunca retroceda.
2. **Selección de nodos**: `selectNodesForStep()` elige aleatoriamente **1 nodo** (60% de probabilidad) o **2 nodos** (40% de probabilidad) distintos para actualizar en este ciclo.
3. **Correlación**: genera un `correlationId` único (`corr-<seq>-<timestamp>`) compartido por todos los eventos del tick.
4. **Actualización de cada nodo seleccionado**:
   - **Estado (`computeNextStatus`)**: aplica la máquina de estados probabilística (`online ↔ degraded ↔ offline`, sin saltos directos `online ↔ offline`).
   - **Latencia (`computeNextLatency`)**: calcula la nueva latencia según el estado y la acota a `[50, 500] ms`:
     - Si `offline`: rango `[380, 500] ms`.
     - Si `degraded`: rango `[220, 500] ms`.
     - Si `online`: mayormente `[50, 260] ms`, con un 14% de probabilidad de pico entre `285` y `340 ms`.
   - **Conexiones (`computeNextConnections`)**: si `offline` pasa a `0`; si recupera de `offline → degraded` arranca en `[25, 90]`; en operación normal fluctúa dentro de `[15, 350]`.
   - **Tendencia (`calculateTrend`)**:
     - Si `status === 'offline'` → `'worsening'`.
     - Si `newLatency - previousLatency <= -8` → `'improving'`.
     - Si `newLatency - previousLatency >= 8` → `'worsening'`.
     - En otro caso → `'stable'`.
5. **Producción de eventos de telemetría**: solo si el valor efectivamente cambió respecto al valor anterior, construye eventos tipados en el tópico `'network-telemetry'`:
   - `NODE_STATUS_CHANGE`
   - `LATENCY_UPDATE`
   - `CONNECTION_CHANGE`
6. **Evaluación de alarmas (`evaluateNodeAlarms`)**: evalúa las 3 reglas independientes y, cuando una alarma se activa por primera vez (no existía en `activeAlarms`), la guarda en el `Map` con clave `${nodeId}:${metric}` y emite un evento `ALARM` en el tópico `'network-alarms'`:
   - `node.status === 'offline'` → `critical` (*Crítico*).
   - `node.latency > 300` → `warning` (*Advertencia*).
   - `node.activeConnections < 50` → `info` (*Info*).
   Si una condición deja de cumplirse y existía en `activeAlarms`, la elimina del `Map` (resolución automática).
7. **Registro de serie temporal**: `recordLatencyPoint(timestamp)` agrega un `LatencyDataPoint` con la latencia actual de los 5 nodos y recorta `latencyHistory` a los últimos **20** puntos (`slice(-20)`).
8. **Despacho FIFO (`flushBrokerQueue`)**:
   - Encola todos los eventos producidos en `brokerQueue`.
   - Ordena por `timestamp` ascendente y desempata por `metadata.offset` ascendente.
   - Agrega los eventos a `eventLog` y lo recorta a los últimos **50** eventos (`slice(-50)`).
   - Recorre los `eventListeners` y llama a cada callback dentro de un `try/catch` para aislar errores.
9. **Actualización de React (`notifySnapshotListeners`)**: genera un nuevo `SimulatorSnapshot` con copias defensivas y lo entrega a `HomePage`, disparando un re-render limpio de los 4 módulos visuales.
10. **Reprogramación**: `scheduleNextTick()` agenda el siguiente tick aleatorio entre `1000` y `3000 ms`.

### Paso 4: Desmontaje limpio
Si el usuario abandona la página (o durante el doble montaje de React 19 StrictMode en desarrollo), el *cleanup* de `useEffect` ejecuta `unsubscribe()` y `simulator.stop()`, cancelando el `setTimeout` activo para evitar fugas de memoria.

---

## 4. Detalle de Cada Archivo del Código Fuente

### 4.1 `lib/types.ts`
Define todos los contratos del sistema con TypeScript estricto:
- **Tipos básicos**: `NodeStatus`, `NodeTrend`, `NetworkEventType`, `AlarmSeverity`, `AlarmMetric`.
- **`NetworkNode`**: representa un nodo (`id`, `name`, `status`, `activeConnections`, `latency`, `lastUpdated`, `trend`).
- **`EventMetadata`**: metadatos estilo Kafka (`topic`, `partition`, `offset`, `producerId`, `correlationId`).
- **`NetworkEvent`**: unión discriminada sobre `BaseNetworkEvent<TType, TData>` que vincula cada tipo de evento con su estructura `data` exacta (`NodeStatusChangeData`, `LatencyUpdateData`, `ConnectionChangeData`, `AlarmEventData`).
- **`LatencyDataPoint`**: fila para Recharts con `timestamp`, `timeLabel` (`HH:mm:ss`) y las claves `'node-1'` a `'node-5'`.
- **`ActiveAlarm`, `NetworkStats`, `SimulatorSnapshot`**: contratos de estado agregado que consume la UI.
- **`KafkaSimulatorOptions` y `KafkaNetworkSimulator`**: interfaz pública y opciones inyectables (`random`, `now`, `minIntervalMs`, `maxIntervalMs`, `seedInitialHistory`).

### 4.2 `lib/kafka-simulator.ts`
Exporta las constantes del contrato (`LATENCY_HISTORY_LIMIT = 20`, `EVENT_LOG_LIMIT = 50`, `MIN_INTERVAL_MS = 1000`, `MAX_INTERVAL_MS = 3000`, `MIN_LATENCY_MS = 50`, `MAX_LATENCY_MS = 500`, `WARNING_LATENCY_THRESHOLD_MS = 300`, `INFO_CONNECTIONS_THRESHOLD = 50`, `INITIAL_NODES`), la clase `KafkaNetworkSimulator` y la fábrica `createKafkaSimulator(options?)`.

Métodos públicos principales:
- `start()` / `stop()` / `isRunning()` / `reset()`: control del ciclo de vida (idempotentes).
- `step(forcedNodeId?)`: ejecuta un tick de simulación (útil tanto para el timer interno como para tests).
- `applyNodeUpdate(nodeId, patch)`: aplica un parche parcial (`status`, `latency`, `activeConnections`) aplicando exactamente las mismas reglas de clamping, eventos, alarmas e historial.
- `subscribe(listener)` / `subscribeSnapshot(listener)`: devuelven funciones de desuscripción idempotentes.
- `getSnapshot()`, `getNodes()`, `getLatencyHistory()`, `getEventLog()`, `getActiveAlarms()`, `getStats()`: consultores con copias defensivas.

### 4.3 `components/stats-overview.tsx`
Recibe `stats: NetworkStats` y muestra 4 tarjetas en grilla responsiva (`1 → 2 → 4` columnas):
1. **Nodos Activos**: `{activeNodes} / {totalNodes}` (cuenta nodos cuyo estado no es `'offline'`). Ícono verde si están todos activos, ámbar si hay caídos.
2. **Latencia Promedio**: `{averageLatency} ms` (promedio redondeado de los 5 nodos). Resalta en ámbar si supera `300 ms`.
3. **Total de Conexiones**: suma de `activeConnections` de los 5 nodos.
4. **Alarmas Activas**: `activeAlarmsCount` (tamaño del `Map` de alarmas activas). Verde si es `0`, borde ámbar e ícono rojo si es `> 0`.

### 4.4 `components/node-card.tsx`
Recibe `node: NetworkNode` y utiliza dos mapas declarativos (`STATUS_CONFIG` y `TREND_CONFIG`):
- Encabezado con punto luminoso de color, nombre del nodo, ID en fuente monoespaciada y `Badge` de estado (`En línea`, `Degradado`, `Caído`).
- Bloque de métricas con **Latencia** (ámbar si `> 300 ms`) y **Conexiones** (celeste si `< 50`).
- Pie con indicador de tendencia (`Mejorando` con flecha abajo verde, `Empeorando` con flecha arriba roja, `Estable` con guion gris) y hora de última actualización formateada con `Intl.DateTimeFormat('es-AR', { hour12: false })`.

### 4.5 `components/latency-chart.tsx`
Recibe `data: LatencyDataPoint[]` y `nodes: NetworkNode[]`:
- Define `NODE_SERIES` con 5 colores fijos y distinguibles (`#10b981`, `#3b82f6`, `#f59e0b`, `#ec4899`, `#8b5cf6`).
- Usa un estado `mounted` (`useEffect(() => setMounted(true), [])`) para renderizar `<ResponsiveContainer>` solo cuando el DOM está montado en el cliente.
- Configura `<YAxis domain={[0, 500]} unit=" ms" />`, `<XAxis dataKey="timeLabel" />`, un `<CustomLatencyTooltip />` oscuro en español y 5 `<Line type="monotone" dot={false} isAnimationActive={false} />`.
- Muestra en el encabezado el contador `{data.length} / 20 muestras`.

### 4.6 `components/event-log.tsx`
Recibe `events: NetworkEvent[]` (que llegan en orden cronológico `antiguo → nuevo`):
- Invierte una copia (`const orderedEvents = [...events].reverse()`) para que los eventos más recientes aparezcan arriba sin mutar la prop.
- `getEventBadge(event)` determina etiqueta y variante visual (`Crítico`, `Advertencia`, `Info` para alarmas; `Estado`, `Latencia`, `Conexiones` para telemetría).
- `renderEventIcon(event)` asigna un ícono distintivo de `lucide-react` a cada severidad y tipo de evento.
- Resalta el borde y fondo de las filas de alarmas críticas (rojo) y advertencias (ámbar), dentro de un contenedor scrolleable (`h-[340px] overflow-y-auto`) con contador `{orderedEvents.length} / 50`.

### 4.7 `app/globals.css`, `app/layout.tsx`, `components/ui/*` y `lib/utils.ts`
- `app/globals.css` configura Tailwind v4 con `@theme inline` y las variables CSS del tema oscuro.
- `components/ui/card.tsx` y `components/ui/badge.tsx` proveen los bloques base de shadcn/ui.
- `lib/utils.ts` exporta `cn()` combinando `clsx` y `tailwind-merge`.

---

## 5. Cómo Funcionan las Pruebas Automatizadas (`tests/kafka-simulator.test.ts`)

Las pruebas se ejecutan con `npm test` (`node --test tests/*.test.ts`) usando el runner nativo de Node.js y dos utilidades deterministas:
- `createSeededRandom(seed)`: PRNG Mulberry32 que produce siempre la misma secuencia aleatoria para una semilla dada.
- `createSteppingClock(startMs, incrementMs)`: reloj controlado que avanza de forma predecible.

La suite valida de forma automatizada:
1. Constantes de configuración, los 5 nodos iniciales y sus invariantes.
2. Transiciones realistas entre `online`, `degraded` y `offline` (verificando que no haya saltos directos `online → offline` en `step()`) y acotamiento estricto de latencia `[50, 500]`.
3. Generación de los 4 tipos de eventos con metadatos Kafka completos (`topic`, `partition`, `offset`, `producerId`, `correlationId`).
4. Múltiples suscriptores concurrentes, desuscripción idempotente, `subscribeSnapshot` y aislamiento frente a callbacks que lanzan excepciones.
5. Orden cronológico estricto (`timestamp` no decreciente incluso si el reloj retrocede, `offset` estrictamente creciente).
6. Reglas de alarma en valores límite (`300` vs `301 ms`, `50` vs `49` conexiones, `offline`), coexistencia de las 3 alarmas simultáneas en un nodo y resolución automática al volver a valores normales.
7. Límites estrictos de ventanas acotadas (`latencyHistory <= 20`, `eventLog <= 50`) y ciclo de vida `start()` / `stop()` / `reset()`.
