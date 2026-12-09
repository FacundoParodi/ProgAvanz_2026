# Resumen de Estudio — TP7 (Monitor de Red en Tiempo Real)

Guía rápida y sintetizada del **TP7** (*Programación Avanzada — 2025*) pensada para **estudiar y repasar antes de una defensa oral o evaluación**.

---

## 1. El proyecto en 30 segundos

El **TP7** es un **panel de monitoreo de red en tiempo real (NOC)** hecho con **Next.js 15, TypeScript, Tailwind CSS v4, Recharts y shadcn/ui**. Simula **5 nodos geográficos** usando un **simulador de eventos tipo Apache Kafka en memoria** (sin Docker ni librerías externas de colas) que emite eventos cada **1 a 3 segundos**, evalúa **alarmas por umbrales** y actualiza automáticamente una interfaz en **español** con tema oscuro.

---

## 2. Flujo del sistema en 6 pasos

```mermaid
flowchart TD
    A["1. Timer (cada 1 a 3 segundos)"] --> B["2. Simulador actualiza 1 o 2 nodos"]
    B --> C["3. Genera eventos y evalúa alarmas"]
    C --> D["4. Broker FIFO ordena y guarda (máx. 50 eventos)"]
    D --> E["5. Emite Snapshot inmutable a suscriptores"]
    E --> F["6. React actualiza el Dashboard"]
```

1. **Timer (`setTimeout`)**: dispara un tick automático cada `1000–3000 ms`.
2. **Simulador (`step()`)**: elige 1 o 2 nodos, aplica la máquina de estados (`online ↔ degraded ↔ offline`), recalcula latencia (`50–500 ms`), conexiones y tendencia.
3. **Productor + Alarmas**: genera eventos tipados (`NODE_STATUS_CHANGE`, `LATENCY_UPDATE`, `CONNECTION_CHANGE`, `ALARM`) y agrega un punto al historial de latencia (máx. **20**).
4. **Broker FIFO (`flushBrokerQueue`)**: ordena por `timestamp` + `offset`, guarda en el log (máx. **50**) y notifica callbacks protegidos con `try/catch`.
5. **Snapshot**: emite una copia defensiva del estado completo a `app/page.tsx`.
6. **UI**: React actualiza las 4 tarjetas de resumen, las 5 tarjetas de nodo, el gráfico Recharts y el log de eventos.

---

## 3. Números y Reglas Clave (para saber de memoria)

| Concepto | Valor / Regla |
|---|---|
| **Cantidad de nodos** | **5**: `Node-US-East` (`node-1`), `Node-EU-West` (`node-2`), `Node-Asia-Pacific` (`node-3`), `Node-SA-Brazil` (`node-4`), `Node-AU-Sydney` (`node-5`). |
| **Estados posibles** | `online` (En línea / verde), `degraded` (Degradado / ámbar), `offline` (Caído / rojo). |
| **Transiciones FSM** | Nunca salta directo `online ↔ offline` en ticks normales; siempre pasa por `degraded`. |
| **Intervalo de eventos** | Aleatorio entre **1 y 3 segundos** (`1000–3000 ms`). |
| **Rango de latencia** | Siempre acotado (*clamped*) a **`[50, 500] ms`**. |
| **Cálculo de tendencia** | `offline` → Empeorando; `delta <= -8 ms` → Mejorando; `delta >= +8 ms` → Empeorando; resto → Estable. |
| **Tipos de evento (4)** | `NODE_STATUS_CHANGE`, `LATENCY_UPDATE`, `CONNECTION_CHANGE`, `ALARM`. |
| **Tópicos Kafka (2)** | `network-telemetry` (operativos) y `network-alarms` (alarmas). Particiones `0..4` por nodo. |
| **Reglas de alarma (3)** | **Crítico**: nodo `offline` · **Advertencia**: latencia `> 300 ms` · **Info**: conexiones `< 50`. |
| **Alarmas simultáneas** | Son **independientes** (`${nodeId}:${metric}`): un nodo caído puede activar las 3 a la vez, sin duplicarse, y se resuelven solas al normalizarse. |
| **Límites de memoria** | Historial gráfico: últimos **20 puntos** · Registro de eventos: últimos **50 eventos**. |
| **Controles manuales** | **Ninguno** en la UI (monitoreo 100% automático). |

---

## 4. Mapa Rápido de Archivos

| Archivo | Rol en una línea |
|---|---|
| `lib/types.ts` | Contratos TypeScript: nodos, unión discriminada `NetworkEvent`, metadatos Kafka y `SimulatorSnapshot`. |
| `lib/kafka-simulator.ts` | Motor completo: FSM de nodos, productor, broker FIFO, alarmas independientes, Pub/Sub y copias defensivas. |
| `lib/utils.ts` | Función `cn()` para combinar clases Tailwind sin conflictos. |
| `app/layout.tsx` | Server Component raíz: define `<html lang="es" className="dark">` y metadatos. |
| `app/globals.css` | Configuración Tailwind CSS v4 (`@theme inline`) y paleta oscura NOC. |
| `app/page.tsx` | Client Component principal: inicia el simulador en `useEffect`, evita *Hydration Mismatch* y arma el dashboard. |
| `components/stats-overview.tsx` | 4 tarjetas superiores: Nodos Activos, Latencia Promedio, Total de Conexiones y Alarmas Activas. |
| `components/node-card.tsx` | Tarjeta por nodo: estado con color, latencia, conexiones, tendencia y hora de actualización. |
| `components/latency-chart.tsx` | Gráfico Recharts de 5 líneas (últimos 20 puntos, eje Y `0–500 ms`, tooltip oscuro, sin animación por tick). |
| `components/event-log.tsx` | Lista scrolleable de los últimos 50 eventos (más reciente arriba) con ícono y badge de severidad. |
| `components/ui/card.tsx` y `badge.tsx` | Primitivos reutilizables de `shadcn/ui`. |
| `tests/kafka-simulator.test.ts` | Suite de pruebas deterministas con `node:test` (PRNG con semilla + reloj controlado). |

---

## 5. Conceptos Clave en Una Frase

- **EDA (Event-Driven Architecture)**: los componentes reaccionan a eventos inmutables emitidos cuando algo cambia, en lugar de consultar constantemente.
- **Pub/Sub**: productores publican sin conocer a los consumidores; múltiples suscriptores escuchan mediante callbacks con desuscripción.
- **Tópico / Partición / Offset**: canal lógico (`network-telemetry` / `network-alarms`), carril por nodo (`0..4`) y número secuencial creciente (`0, 1, 2...`).
- **Ventana acotada FIFO**: al superar 20 muestras o 50 eventos se descarta lo más viejo (`slice(-LIMIT)`) para mantener RAM constante.
- **Hydration Mismatch**: error que ocurre si el HTML del servidor (SSR) difiere del primer render del cliente; se evita arrancando con `snapshot = null` e iniciando el simulador dentro de `useEffect`.
- **Unión discriminada**: `NetworkEvent` usa el campo `type` para que TypeScript infiera automáticamente el tipo exacto de `event.data`.

---

## 6. Posibles Preguntas de Defensa Oral (y cómo responderlas)

1. **¿Por qué hicieron un simulador en memoria y no levantaron Apache Kafka con Docker?**
   Porque el enunciado habilita explícitamente un simulador en `/lib/kafka-simulator.ts`, evita infraestructura pesada (Docker/JVM) para una app web académica y permite modelar los conceptos esenciales de Kafka (tópicos, particiones, offsets, cola FIFO, múltiples suscriptores) con pruebas unitarias 100% deterministas.
2. **¿Cómo garantizan que los eventos se procesen en orden cronológico?**
   Con dos mecanismos: `nextTimestamp()` impide que el reloj retroceda (`Math.max(now, lastTimestamp)`), y `flushBrokerQueue()` ordena la cola por `timestamp` ascendente desempatando por `metadata.offset` estrictamente creciente.
3. **¿Qué pasa si un suscriptor lanza un error en su callback?**
   Cada llamada a un suscriptor está envuelta en `try/catch`, así que un consumidor con fallos queda aislado y no interrumpe la entrega al resto.
4. **¿Por qué `page.tsx` tiene `'use client'` pero `layout.tsx` no?**
   En Next.js 15 App Router los componentes son de servidor por defecto. `layout.tsx` solo define HTML estático y metadatos (Server Component), mientras que `page.tsx` usa `useState`, `useEffect` y timers en tiempo real (Client Component).
5. **¿Cómo evitaron errores de hidratación si el simulador usa valores aleatorios y timestamps?**
   Inicializando `snapshot` en `null` para que servidor y cliente rendericen el mismo placeholder inicial, y creando/iniciando el simulador recién dentro de `useEffect` (con limpieza `unsubscribe()` + `stop()` en el `return` para ser compatible con React 19 StrictMode).
6. **¿Por qué desactivaron las animaciones en las líneas de Recharts (`isAnimationActive={false}`)?**
   Porque al recibir datos cada 1–3 segundos, animar toda la curva en cada tick genera rebotes visuales; sin animación el gráfico fluye como un monitor real.
7. **¿Cómo evitan alarmas duplicadas si la latencia alta dura varios ticks?**
   Guardando las alarmas activas en un `Map` con clave compuesta `${nodeId}:${metric}`. Si ya existe, se actualiza sin emitir un nuevo evento `ALARM`; cuando la métrica vuelve al rango normal, la clave se borra del `Map`.
8. **¿Cómo testean algo que es aleatorio y basado en tiempo?**
   Inyectando funciones `random` (PRNG con semilla) y `now` (reloj paso a paso) en `createKafkaSimulator(options)` y usando `applyNodeUpdate()` para verificar umbrales límite exactos (`300` vs `301 ms`, `50` vs `49` conexiones) con `npm test` (`node --test`).
