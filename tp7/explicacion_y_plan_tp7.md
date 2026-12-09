# Trabajo Práctico 7 (Monitor de Red en Tiempo Real con Simulador Kafka en Memoria): Conceptos Clave, Decisiones Técnicas y Funcionamiento Completo

Este documento reúne el material teórico, arquitectónico y técnico del **TP7** (*Programación Avanzada — 2025*):
1. **En qué consiste el TP7** y cuáles son sus objetivos funcionales y académicos.
2. **Los conceptos clave nuevos** necesarios para comprender la solución (arquitectura orientada a eventos, simulador Kafka en memoria, máquina de estados, evaluación independiente de alarmas y stack frontend moderno).
3. **La justificación de cada decisión técnica tomada** frente a alternativas posibles.
4. **La explicación archivo por archivo** de la implementación real y cómo verificarla.

---

## 1. En qué consiste el TP7

El **Trabajo Práctico 7** consiste en desarrollar una **aplicación web de monitoreo de red en tiempo real** orientada a un entorno **NOC (*Network Operations Center*)**, construida en **español** y con estética **oscura** de alto contraste, que simula y supervisa **5 nodos geográficos de una red de datos** mediante un **simulador de eventos tipo Apache Kafka implementado íntegramente en memoria**.

### 1.1 Alcance funcional implementado

1. **Simulación dinámica de 5 nodos de red**:
   - `node-1` → `Node-US-East`
   - `node-2` → `Node-EU-West`
   - `node-3` → `Node-Asia-Pacific`
   - `node-4` → `Node-SA-Brazil`
   - `node-5` → `Node-AU-Sydney`
   Cada nodo mantiene estado (`online`, `degraded`, `offline`), latencia en milisegundos acotada a `[50, 500]`, conexiones activas (`>= 0`), tendencia (`improving`, `worsening`, `stable`) y marca temporal de última actualización (`lastUpdated`).
2. **Simulador de eventos Kafka en memoria (`/lib/kafka-simulator.ts`)**:
   - Emite eventos automáticamente cada **1 a 3 segundos** (`MIN_INTERVAL_MS = 1000`, `MAX_INTERVAL_MS = 3000`).
   - Produce eventos tipados de cuatro categorías: `NODE_STATUS_CHANGE`, `LATENCY_UPDATE`, `CONNECTION_CHANGE` y `ALARM`.
   - Enruta cada evento a su tópico (`network-telemetry` o `network-alarms`), calcula partición determinística (`0..4`), asigna un `offset` estrictamente creciente, incluye `correlationId` y despacha en orden cronológico a múltiples suscriptores mediante callbacks.
3. **Dashboard NOC automático en español**:
   - **Resumen general (`stats-overview.tsx`)**: Nodos Activos (`X / 5`), Latencia Promedio (`ms`), Total de Conexiones y Alarmas Activas.
   - **Tarjetas por nodo (`node-card.tsx`)**: Estado con código de colores (`En línea` verde, `Degradado` ámbar, `Caído` rojo), latencia, conexiones activas, tendencia (`Mejorando`, `Empeorando`, `Estable`) y hora de actualización (`HH:mm:ss`).
   - **Gráfico de latencia (`latency-chart.tsx`)**: Gráfico multilínea en Recharts con una serie de color distinto por nodo, eje Y fijo `[0, 500] ms`, eje X temporal y ventana móvil de los **últimos 20 puntos de datos**.
   - **Registro de eventos y alarmas (`event-log.tsx`)**: Historial cronológico inverso visual (más reciente arriba) acotado a los **últimos 50 eventos**, con iconos distintivos por tipo/severidad y badges de color (`Crítico`, `Advertencia`, `Info`, `Estado`, `Latencia`, `Conexiones`).
   - **Monitoreo 100% automático**: No existen botones de iniciar/pausar/reiniciar ni controles manuales de inyección de fallas; el sistema opera de forma autónoma apenas se monta en el navegador.

---

## 2. Conceptos clave nuevos

A diferencia de trabajos previos centrados en APIs REST síncronas petición-respuesta (como el CRUD de TP6), el TP7 introduce **sistemas reactivos orientados a eventos**, **simulación discreta en memoria** y **renderizado moderno con Next.js 15 App Router + React 19**.

### 2.1 Arquitectura Orientada a Eventos (EDA) y patrón Productor / Broker FIFO / Consumidor

En una arquitectura **EDA (*Event-Driven Architecture*)**, los componentes no se llaman directamente entre sí para consultar estado, sino que **emiten hechos inmutables (*eventos*)** cuando algo ocurre en el dominio:

- **Productor (`kafka-network-producer`)**: Cuando la simulación detecta un cambio de estado, latencia, conexiones o un umbral de alarma superado, construye un evento `NetworkEvent` con `id`, `type`, `timestamp`, `nodeId`, `nodeName`, `description`, `data` y `metadata`.
- **Tópicos y particiones**:
  - `network-telemetry`: recibe eventos operativos (`NODE_STATUS_CHANGE`, `LATENCY_UPDATE`, `CONNECTION_CHANGE`).
  - `network-alarms`: recibe eventos de alerta (`ALARM`).
  - **Partición determinística (`0..4`)**: calculada con `getNodePartition(nodeId)` según el índice del nodo en `INITIAL_NODES`. En Kafka real, particionar por clave de entidad (`nodeId`) garantiza que todos los eventos de un mismo nodo conserven un orden relativo consistente dentro de su partición.
  - **Offset monotónico**: entero estrictamente creciente (`0, 1, 2, ...`) que identifica la posición secuencial de cada mensaje producido.
- **Broker FIFO en memoria (`brokerQueue`)**:
  - Los eventos generados en cada paso (`step()` o `applyNodeUpdate()`) se encolan en `brokerQueue`.
  - Al vaciar la cola (`flushBrokerQueue()`), se garantiza el orden cronológico ordenando por `timestamp` ascendente y desempatando por `metadata.offset` ascendente.
  - Además, `nextTimestamp()` aplica `Math.max(Math.round(this.now()), this.lastTimestamp)` para asegurar marcas de tiempo **monotónicamente no decrecientes**, incluso si el reloj del sistema llegara a retroceder.
- **Consumidores (Pub/Sub con múltiples suscriptores)**:
  - `subscribe(listener)` registra callbacks independientes en un `Set<EventListener>` y devuelve una función de desuscripción **idempotente**.
  - `subscribeSnapshot(listener)` notifica a la capa visual el `SimulatorSnapshot` completo tras confirmar cada ciclo de eventos, desacoplando la lógica del simulador de React.

### 2.2 Simulación en memoria vs. broker Kafka externo

En entornos productivos, Apache Kafka requiere ejecutar un clúster (broker + KRaft/Zookeeper + red TCP + serialización binaria/JSON + contenedores Docker). Para un trabajo académico centrado en el modelado de eventos y visualización en tiempo real:

| Aspecto | Broker Kafka externo (Docker) | Simulador en memoria (`KafkaNetworkSimulator`) |
|---|---|---|
| **Infraestructura** | Docker, puertos, volúmenes, JVM | Cero dependencias externas; corre dentro de Node.js y del navegador |
| **Determinismo** | No determinista por red/scheduling | 100% determinista inyectando `random` y `now` en `createKafkaSimulator(options)` |
| **Testabilidad** | Pruebas lentas de integración | Pruebas unitarias en milisegundos con `node --test` y `applyNodeUpdate()` |
| **Fidelidad conceptual** | Protocolo binario completo | Mantiene los conceptos esenciales: tópicos, particiones, offsets, `correlationId`, cola FIFO y múltiples suscriptores |

### 2.3 Máquina de estados finitos, umbrales independientes y colecciones acotadas

#### Máquina de estados de los nodos (`online` ↔ `degraded` ↔ `offline`)
En `computeNextStatus()`, las transiciones modelan un ciclo de degradación y recuperación realista:
- **`online`**: permanece `online` la mayor parte del tiempo; si la latencia supera `290 ms` aumenta la probabilidad de pasar a `degraded` (`0.6` frente a `0.14`). **Nunca salta directamente de `online` a `offline`** en ciclos normales (`step()`).
- **`degraded`**: puede recuperarse a `online`, mantenerse `degraded` o escalar a `offline` (con mayor probabilidad si `latency >= 380 ms`).
- **`offline`**: la latencia simulada se mantiene alta (`[380, 500] ms`, simulando timeouts) y las conexiones caen a `0`. Para volver a operar, **siempre transiciona primero a `degraded`** (`roll < 0.4`) antes de poder regresar a `online`.

#### Evaluación independiente de alarmas por métrica
En `evaluateNodeAlarms()`, cada nodo actualizado se evalúa contra **tres reglas independientes** (ninguna regla suprime a otra), identificadas en el mapa `activeAlarms` mediante la clave compuesta `${nodeId}:${metric}`:
1. `node.status === 'offline'` → métrica `status`, severidad **`critical`** (`"Crítico"`).
2. `node.latency > 300` (`WARNING_LATENCY_THRESHOLD_MS`) → métrica `latency`, severidad **`warning`** (`"Advertencia"`).
3. `node.activeConnections < 50` (`INFO_CONNECTIONS_THRESHOLD`) → métrica `connections`, severidad **`info`** (`"Info"`).

- **Deduplicación de alarmas activas**: si una condición ya estaba activa en `activeAlarms`, se actualiza su mensaje/estado sin volver a emitir un evento `ALARM` duplicado.
- **Resolución automática**: cuando la métrica vuelve al rango normal (`status !== 'offline'`, `latency <= 300`, `activeConnections >= 50`), la clave `${nodeId}:${metric}` se elimina de `activeAlarms`, decrementando `stats.activeAlarmsCount`.
- **Simultaneidad**: si un nodo cae (`offline`), tiene `latency: 450` y `activeConnections: 0`, se registran y emiten las **3 alarmas independientes** (`critical`, `warning`, `info`).

#### Colecciones acotadas FIFO (memoria O(1) acotada)
Un monitor continuo en el navegador no puede acumular arreglos infinitos porque degradaría el rendimiento del gráfico y consumiría memoria sin límite:
- `latencyHistory`: máximo **`LATENCY_HISTORY_LIMIT = 20`** puntos (`slice(-20)`).
- `eventLog`: máximo **`EVENT_LOG_LIMIT = 50`** eventos (`slice(-50)`), almacenados en orden cronológico (`antiguo → nuevo`) y mostrados en `EventLog` en orden inverso (`[...events].reverse()`) para ver los más recientes primero.

### 2.4 Stack Frontend Moderno: Next.js 15, React 19, Tailwind CSS v4, Recharts y shadcn/ui

1. **Next.js 15 App Router y límites Server/Client**:
   - `app/layout.tsx` es un **Server Component** que define el documento `<html lang="es" className="dark">`, el fondo oscuro `bg-slate-950` y los metadatos HTML.
   - `app/page.tsx` y los 4 componentes del dashboard llevan `'use client'` porque consumen estado reactivo en tiempo real (`useState`, `useEffect`) y APIs del navegador (temporizadores y medición SVG de Recharts).
2. **Prevención de *Hydration Mismatch* (SSR vs. Cliente)**:
   - Si el simulador se inicializara con `Math.random()` y `Date.now()` durante el primer render, el HTML generado en SSR diferiría del primer render en el cliente, causando errores de hidratación en React 19.
   - **Solución aplicada**: `app/page.tsx` inicializa `const [snapshot, setSnapshot] = useState<SimulatorSnapshot | null>(null)` para que SSR y el primer frame del cliente rendericen exactamente el mismo placeholder (`"Inicializando monitor de red..."`). Recién dentro de `useEffect` se crea `createKafkaSimulator()`, se carga el snapshot inicial, se suscribe la vista y se llama a `simulator.start()`.
   - El retorno de limpieza (`unsubscribe()` + `simulator.stop()`) garantiza compatibilidad total con el doble montaje de **React 19 StrictMode** en desarrollo, evitando timers huérfanos.
3. **Tailwind CSS v4 (`@tailwindcss/postcss` + `@theme inline`)**:
   - Tailwind v4 elimina la necesidad de `tailwind.config.ts` tradicional: la configuración vive directamente en `app/globals.css` con `@import "tailwindcss";`, `@import "tw-animate-css";`, `@custom-variant dark (&:is(.dark *));` y el bloque `@theme inline` que mapea tokens CSS (`--color-background`, `--color-card`, `--color-chart-1`..`5`) hacia utilidades Tailwind.
4. **Recharts v3 y guard de montaje (`mounted`)**:
   - `ResponsiveContainer` mide el ancho/alto del contenedor en el DOM del cliente; en SSR o antes del montaje puede emitir advertencias por dimensiones `-1`. `components/latency-chart.tsx` utiliza `const [mounted, setMounted] = useState(false)` + `useEffect(() => setMounted(true), [])` y `isAnimationActive={false}` en las 5 `<Line />` para actualizaciones fluidas sin parpadeos.
5. **shadcn/ui**:
   - Se incorporan las primitivas `Card` (`components/ui/card.tsx`) y `Badge` (`components/ui/badge.tsx`) junto con `cn()` (`lib/utils.ts`), estilizadas sobre la paleta oscura NOC (`slate-950` / `slate-900` / `emerald` / `amber` / `red` / `sky`).

---

## 3. Justificación de las decisiones técnicas tomadas

| # | Decisión técnica | Alternativas descartadas | Por qué se eligió esta opción |
|---|---|---|---|
| **1** | **Simulador Kafka escrito desde cero en TypeScript puro (`/lib/kafka-simulator.ts`)** | Librerías externas de colas/RxJS o levantar Apache Kafka en Docker | Cumple la restricción académica de no usar librerías preconstruidas para el motor de eventos, elimina la fricción de Docker/JVM en el cliente web y permite controlar particiones, offsets y reglas de alarma con total claridad. |
| **2** | **Next.js 15 (App Router) + TypeScript `strict: true` + React 19** | Vite SPA plano o Next.js Pages Router | Stack solicitado por la cátedra; App Router separa limpiamente el layout servidor (`layout.tsx`) de la aplicación interactiva (`page.tsx`) y TypeScript estricto detecta errores en uniones discriminadas (`NetworkEvent`) en tiempo de compilación. |
| **3** | **Tailwind CSS v4 + shadcn/ui (`Card`, `Badge`) + `lucide-react`** | CSS Modules puros o Material UI | Tailwind v4 reduce archivos de configuración (`@theme inline` en `globals.css`), y shadcn/ui aporta componentes accesibles cuyo código fuente queda dentro del proyecto (`components/ui/*`), totalmente personalizables para tema oscuro NOC. |
| **4** | **Recharts v3 (`ResponsiveContainer` + `LineChart` sin animaciones por tick)** | Chart.js o SVG manual | Recharts es declarativo en React, compatible con React 19 en su versión `^3.11.3`, y desactivar `isAnimationActive` evita que las líneas reboten cada 1–3 segundos cuando entra una nueva muestra. |
| **5** | **Colecciones acotadas FIFO (`20` puntos de latencia y `50` eventos)** | Historiales ilimitados en memoria | Mantiene constante el uso de RAM y el costo de renderizado del DOM/SVG sin importar cuántas horas permanezca abierto el monitor. |
| **6** | **Orden cronológico (`timestamp` + `offset`) y aislamiento con `try/catch`** | Despacho sin ordenamiento ni protección de callbacks | Garantiza consistencia temporal aunque dos eventos compartan milisegundo o el reloj oscile, y evita que un suscriptor defectuoso interrumpa la entrega al resto de consumidores. |
| **7** | **Monitoreo 100% automático sin controles manuales en la UI** | Botones de Pausa/Reanudar, sliders de intervalo o inyección manual | Fiel al modelo de un tablero NOC pasivo en tiempo real y al requisito explícito de la consigna; la determinabilidad para pruebas se expone únicamente por API (`step`, `applyNodeUpdate`, opciones inyectables) sin contaminar la interfaz. |
| **8** | **TypeScript "erasable" + extensiones `.ts` en `/lib` y `/tests` + `node --test`** | Instalar Jest/Vitest con transpilación adicional | Node.js `v24` ejecuta archivos `.ts` nativamente eliminando tipos en tiempo de carga. Evitando `enum`/`namespace` y habilitando `allowImportingTsExtensions: true` + `noEmit: true` en `tsconfig.json`, toda la suite de pruebas corre con cero dependencias externas de testing (`node --test tests/*.test.ts`). |
| **9** | **Fuentes del sistema (`font-sans`, `font-mono`) en `globals.css`** | Descarga remota de `next/font/google` en build | Garantiza que `npm run build` sea 100% reproducible incluso en entornos sin acceso a internet o detrás de proxies restrictivos. |

---

## 4. Funcionamiento del proyecto archivo por archivo

### 4.1 Capa de dominio y simulación (`/lib`)

- **`lib/types.ts`**: Define todos los contratos de tipos estrictos:
  - Estados y tendencias: `NodeStatus` (`'online' | 'degraded' | 'offline'`), `NodeTrend` (`'improving' | 'worsening' | 'stable'`).
  - Nodos y métricas: `NetworkNode`, `NetworkStats`, `LatencyDataPoint`, `ActiveAlarm`, `SimulatorSnapshot`.
  - Eventos Kafka tipados mediante unión discriminada `NetworkEvent` (`BaseNetworkEvent<TType, TData>`) para `NODE_STATUS_CHANGE`, `LATENCY_UPDATE`, `CONNECTION_CHANGE` y `ALARM`, junto con `EventMetadata` (`topic`, `partition`, `offset`, `producerId`, `correlationId`).
  - Opciones e interfaz pública: `KafkaSimulatorOptions`, `NodeUpdatePatch` y `KafkaNetworkSimulator`.
- **`lib/kafka-simulator.ts`**:
  - Exporta constantes de contrato (`LATENCY_HISTORY_LIMIT = 20`, `EVENT_LOG_LIMIT = 50`, `MIN_INTERVAL_MS = 1000`, `MAX_INTERVAL_MS = 3000`, `MIN_LATENCY_MS = 50`, `MAX_LATENCY_MS = 500`, `WARNING_LATENCY_THRESHOLD_MS = 300`, `INFO_CONNECTIONS_THRESHOLD = 50`, `INITIAL_NODES`) y la fábrica `createKafkaSimulator(options?)`.
  - Implementa la clase `KafkaNetworkSimulator`:
    - `start()` / `stop()`: gestionan de forma idempotente el temporizador `setTimeout` aleatorio entre `1000` y `3000` ms. Nunca se auto-inicia al importar el módulo.
    - `step(forcedNodeId?)`: selecciona 1 o 2 nodos, calcula siguiente estado, latencia, conexiones y tendencia, genera eventos de telemetría, evalúa alarmas independientes (`evaluateNodeAlarms`), registra un nuevo `LatencyDataPoint`, encola y vacía `brokerQueue` en orden cronológico (`flushBrokerQueue`) y notifica a los suscriptores de snapshot (`notifySnapshotListeners`).
    - `applyNodeUpdate(nodeId, patch)`: permite inyectar actualizaciones parciales deterministas (usadas por la suite de pruebas para validar umbrales exactos como `300` vs `301` ms, `50` vs `49` conexiones y estado `offline`) aplicando las mismas reglas de clamping, eventos, alarmas e historial.
    - `subscribe(listener)` y `subscribeSnapshot(listener)`: devuelven funciones de cancelación idempotentes y envuelven cada invocación en `try/catch`.
- **`lib/utils.ts`**: Exporta `cn(...inputs)` combinando `clsx` y `tailwind-merge` para componer clases Tailwind sin conflictos en los componentes shadcn/ui.

### 4.2 Capa de presentación (`/app` y `/components`)

- **`app/globals.css`**: Define `@import "tailwindcss"`, `@import "tw-animate-css"`, el bloque `@theme inline` y la paleta oscura NOC (`--background: #020617`, `--card: #0f172a`, `--primary: #10b981`, `--destructive: #ef4444`, `--chart-1`..`--chart-5`).
- **`app/layout.tsx`**: Server Component raíz con `<html lang="es" className="dark">`, título `"Monitor de Red en Tiempo Real — TP7"` y estilos base de `body`.
- **`app/page.tsx`**: Client Component principal. Muestra el encabezado con el indicador pasivo `"EN VIVO"`, maneja el estado inicial `null` para evitar discrepancias SSR/CSR, instancia e inicia el simulador dentro de `useEffect` (deteniéndolo en el cleanup) y renderiza los 4 módulos del dashboard.
- **`components/stats-overview.tsx`**: Muestra las 4 tarjetas superiores en español (`Nodos Activos`, `Latencia Promedio`, `Total de Conexiones`, `Alarmas Activas`) con resaltado visual según umbrales.
- **`components/node-card.tsx`**: Muestra cada nodo con punto luminoso de estado, badge (`En línea`, `Degradado`, `Caído`), latencia actual en ms, conexiones activas, indicador de tendencia (`Mejorando`, `Empeorando`, `Estable`) y hora de última actualización formateada en `es-AR` 24h (`HH:mm:ss`).
- **`components/latency-chart.tsx`**: Renderiza con Recharts el gráfico `LineChart` de las últimas 20 muestras con 5 series de colores fijos (`#10b981`, `#3b82f6`, `#f59e0b`, `#ec4899`, `#8b5cf6`), eje Y `[0, 500]`, tooltip oscuro personalizado en español y guard `mounted` para SSR.
- **`components/event-log.tsx`**: Muestra los últimos 50 eventos en orden inverso (más reciente primero), con icono distintivo de `lucide-react`, timestamp, nodo afectado, descripción en español y badge de severidad/categoría (`Crítico`, `Advertencia`, `Info`, `Estado`, `Latencia`, `Conexiones`).
- **`components/ui/card.tsx` y `components/ui/badge.tsx`**: Primitivas reutilizables de shadcn/ui adaptadas al tema oscuro NOC.

### 4.3 Pruebas automatizadas (`/tests`)

- **`tests/kafka-simulator.test.ts`**: Suite de 7 pruebas de caja negra con `node:test` y `node:assert/strict` (usando generador pseudoaleatorio y reloj deterministas):
  1. Verificación de constantes de configuración y los 5 nodos iniciales con sus invariantes.
  2. Verificación de transiciones realistas entre `online`, `degraded` y `offline` (sin saltos directos `online → offline`) y clamping de latencia `[50, 500]`.
  3. Generación de los 4 tipos de eventos con `metadata` Kafka completa (`topic`, `partition` determinística, `offset`, `producerId`, `correlationId`).
  4. Soporte de múltiples suscriptores, desuscripción idempotente, `subscribeSnapshot` y aislamiento ante callbacks que lanzan excepciones.
  5. Orden cronológico estricto (`timestamp` no decreciente incluso ante retroceso del reloj, `offset` estrictamente creciente).
  6. Evaluación y resolución independiente de reglas de alarma (`latency > 300`, `status === 'offline'`, `activeConnections < 50`, y disparo simultáneo de las 3 en un mismo nodo).
  7. Límites estrictos de colecciones acotadas (`latencyHistory <= 20`, `eventLog <= 50`) y ciclo de vida `start()` / `stop()` / `reset()`.

---

## 5. Comandos de verificación

Desde la raíz del proyecto (`tp7/`):

```powershell
# 1. Ejecutar las pruebas unitarias y de integración del simulador
npm test

# 2. Verificar tipos estrictos con TypeScript
npx tsc --noEmit

# 3. Compilar el build de producción de Next.js 15
npm run build
```
