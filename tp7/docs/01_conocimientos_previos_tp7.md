# Conocimientos Previos Nuevos — Trabajo Práctico 7

Este documento explica todos los conceptos teóricos y técnicos **nuevos** que necesitás comprender antes de leer el código o defender el **TP7** (*Monitor de Red en Tiempo Real con Simulador de Eventos tipo Kafka*).

---

## 1. Del modelo Petición-Respuesta a la Arquitectura Orientada a Eventos (EDA)

En proyectos web clásicos (por ejemplo, una API REST CRUD), la comunicación sigue el modelo **Petición-Respuesta (*Request-Response*)**: el cliente pregunta (*"dame la lista de usuarios"*) y el servidor responde. Si algo cambia en el servidor, el cliente no se entera hasta que vuelva a preguntar.

En el TP7 cambiamos de paradigma hacia una **Arquitectura Orientada a Eventos (*Event-Driven Architecture*, EDA)**:

- **Evento**: es un registro **inmutable** de algo que ya ocurrió en el sistema en un instante concreto (por ejemplo: *"a las 14:22:05, el nodo `node-2` pasó de `online` a `degraded`"*).
- **Productor (*Producer*)**: componente que detecta o genera un cambio y **publica** el evento, sin saber ni importarle quién lo va a consumir.
- **Broker / Bus de eventos**: intermediario que recibe los eventos del productor, los ordena y los distribuye.
- **Consumidor / Suscriptor (*Consumer / Subscriber*)**: componente que se **suscribe** mediante una función *callback* para reaccionar automáticamente cada vez que llega un evento.

### Patrón Publicador-Suscriptor (Pub/Sub)
En el patrón **Pub/Sub**, pueden existir **múltiples suscriptores simultáneos** escuchando el mismo flujo de eventos de forma desacoplada:
- Un suscriptor puede registrar auditoría o métricas.
- Otro puede actualizar la interfaz gráfica en React.
- Otro puede disparar notificaciones o alertas.

Además, toda suscripción debe devolver una **función de desuscripción (*unsubscribe*)** para que, cuando un componente deje de existir, deje de recibir eventos y no queden referencias colgadas en memoria (*memory leaks*).

---

## 2. Apache Kafka: Conceptos Fundamentales

**Apache Kafka** es una plataforma distribuida de *streaming* de eventos muy utilizada en producción (bancos, telecomunicaciones, telemetría, redes). Aunque en el TP7 implementamos un **simulador en memoria** en lugar de levantar un clúster Kafka real con Docker, el diseño respeta sus conceptos centrales:

| Concepto en Kafka | Qué significa | Cómo se refleja en el TP7 |
|---|---|---|
| **Tópico (*Topic*)** | Canal lógico o categoría donde se agrupan eventos del mismo dominio. | Dos tópicos: `'network-telemetry'` (cambios de estado, latencia y conexiones) y `'network-alarms'` (alarmas). |
| **Partición (*Partition*)** | Subdivisión ordenada dentro de un tópico. Particionar por clave de entidad garantiza que todos los eventos de una misma entidad conserven orden. | Particiones `0..4`, asignadas de forma determinística según el `nodeId` (`node-1` → 0, ..., `node-5` → 4). |
| **Offset** | Número entero secuencial y estrictamente creciente que identifica la posición de cada mensaje. | `metadata.offset` (`0, 1, 2, 3...`), usado junto al `timestamp` para garantizar orden cronológico estricto. |
| **Producer ID** | Identificador de quien emitió el mensaje. | `metadata.producerId = 'kafka-network-producer'`. |
| **Correlation ID** | Identificador compartido por todos los eventos generados dentro de un mismo ciclo o transacción. | `metadata.correlationId` (ej. `corr-5-1700000005000`), permite rastrear qué evento de latencia causó una alarma en el mismo tick. |
| **Cola FIFO** | *First-In, First-Out*: el primer evento que entra es el primero que se procesa. | `brokerQueue` encola los eventos del tick y `flushBrokerQueue()` los despacha ordenados cronológicamente. |

---

## 3. Monitoreo de Red y NOC (*Network Operations Center*)

Un **NOC** es un centro de operaciones donde se supervisa en tiempo real la salud de una infraestructura de red. Para entender el dominio del TP7 conviene conocer estas métricas:

- **Nodo de red**: un punto o servidor geográfico de la infraestructura (en el TP7 simulamos 5: `Node-US-East`, `Node-EU-West`, `Node-Asia-Pacific`, `Node-SA-Brazil`, `Node-AU-Sydney`).
- **Latencia (ms)**: tiempo en milisegundos que tarda un paquete de datos en viajar y volver. Menor latencia significa mejor rendimiento; mayor latencia indica congestión o fallas. En el TP7 se acota al rango `[50, 500] ms`.
- **Conexiones activas**: cantidad de sesiones simultáneas atendidas por el nodo. Si un nodo cae (`offline`), sus conexiones bajan a `0`.
- **Estados operativos**:
  - `online` (*En línea* — verde): funciona con normalidad.
  - `degraded` (*Degradado* — amarillo/ámbar): sigue respondiendo, pero con latencia alta o pérdida de paquetes.
  - `offline` (*Caído* — rojo): sin respuesta.
- **Tendencia (*Trend*)**: dirección reciente del rendimiento del nodo (`Mejorando` si la latencia bajó significativamente, `Empeorando` si subió o el nodo está caído, `Estable` si casi no varió).
- **Alarmas basadas en umbrales (*Thresholds*)**: reglas automáticas que clasifican anomalías por **severidad**:
  - **Crítico**: requiere atención inmediata (nodo caído).
  - **Advertencia**: degradación relevante (latencia `> 300 ms`).
  - **Info**: aviso informativo (conexiones `< 50`).
- **Deduplicación y resolución de alarmas**: si un nodo tiene latencia de `350 ms` durante 5 ticks seguidos, no se crean 5 alarmas duplicadas en el contador de "Alarmas Activas"; se mantiene **una** alarma activa por par `(nodo, métrica)` y se resuelve automáticamente cuando la métrica vuelve al rango normal.

---

## 4. Simulación Discreta, Máquinas de Estados y Colecciones Acotadas

### Máquina de Estados Finitos (FSM)
Para que los nodos no cambien de estado de forma caótica o poco realista, se modela una **máquina de estados** con transiciones probabilísticas:
- Un nodo `online` no se apaga de la nada: primero pasa a `degraded`.
- Un nodo `degraded` puede recuperarse a `online`, seguir `degraded` o terminar cayendo a `offline`.
- Un nodo `offline` tampoco vuelve instantáneamente a `online`: primero pasa por `degraded` (recuperación parcial) y luego puede estabilizarse en `online`.

### Clamping (Acotamiento de valores)
*Clamping* significa limitar un número a un intervalo `[min, max]`:
$$\text{clamp}(x, \min, \max) = \max(\min, \min(\max, x))$$
Así garantizamos que la latencia jamás salga de `[50, 500] ms` ni las conexiones sean negativas.

### Colecciones acotadas FIFO (*Sliding Window*)
En una app en tiempo real que queda abierta durante horas, guardar todos los datos históricos en un arreglo haría crecer la RAM infinitamente y ralentizaría el navegador. Por eso se usan **ventanas deslizantes** de tamaño fijo:
- **Historial de latencia**: guarda como máximo los últimos **20 puntos**.
- **Log de eventos**: guarda como máximo los últimos **50 eventos**.
Cuando entra un elemento nuevo y se supera el límite, se descarta el más antiguo (`array.slice(-LIMIT)`).

---

## 5. Stack Frontend Moderno del TP7

### 5.1 Next.js 15 con App Router: Server Components vs. Client Components
En **Next.js 15 (App Router)**, todos los archivos dentro de `/app` son **React Server Components (RSC)** por defecto: se ejecutan en el servidor y envían HTML listo al navegador.

- **Server Component** (sin directiva): ideal para layouts estáticos, metadatos HTML (`app/layout.tsx`) y carga inicial. **No** puede usar `useState`, `useEffect` ni `setTimeout` del navegador.
- **Client Component** (con `'use client'` en la primera línea): se ejecuta e hidrata en el navegador. Es obligatorio para `app/page.tsx` y los componentes del dashboard porque manejan estado vivo, suscripciones y gráficos interactivos.

### 5.2 Hidratación (*Hydration*) y *Hydration Mismatch*
Next.js primero renderiza una versión HTML inicial en el servidor (**SSR**) y luego React la "hidrata" en el navegador conectando el JavaScript.
Si el primer render usa valores aleatorios (`Math.random()`) o la hora actual (`Date.now()`), el HTML del servidor y el del navegador **no coinciden**, y React 19 lanza un error de **Hydration Mismatch**.

**Cómo se evita**: se renderiza un estado inicial determinista (`null` → pantalla de carga *"Inicializando monitor de red..."*) y recién dentro de `useEffect` (que solo corre en el cliente) se crea e inicia el simulador.

### 5.3 React 19: `useEffect`, *cleanup* y `StrictMode`
Cuando un componente inicia un temporizador o se suscribe a un flujo de eventos dentro de `useEffect`, **siempre** debe retornar una función de limpieza (*cleanup*):

```tsx
useEffect(() => {
  const unsubscribe = simulator.subscribeSnapshot(setSnapshot);
  simulator.start();
  return () => {
    unsubscribe();
    simulator.stop();
  };
}, []);
```

En modo desarrollo, **React StrictMode** monta, desmonta y vuelve a montar los componentes intencionalmente para detectar errores de limpieza. Si no tuviéramos el `return () => ...`, quedarían dos simuladores corriendo en paralelo.

### 5.4 TypeScript: Uniones Discriminadas y Genéricos
En `lib/types.ts` se usan **uniones discriminadas (*Discriminated Unions*)**:

```ts
export type NetworkEvent =
  | BaseNetworkEvent<'NODE_STATUS_CHANGE', NodeStatusChangeData>
  | BaseNetworkEvent<'LATENCY_UPDATE', LatencyUpdateData>
  | BaseNetworkEvent<'CONNECTION_CHANGE', ConnectionChangeData>
  | BaseNetworkEvent<'ALARM', AlarmEventData>;
```

El campo `type` actúa como discriminante: cuando en código escribís `if (event.type === 'ALARM')`, TypeScript deduce automáticamente que `event.data` tiene la forma `AlarmEventData` (con `severity`, `metric`, `threshold`, etc.) sin necesidad de hacer *casts* inseguros.

### 5.5 Tailwind CSS v4
A diferencia de Tailwind v3 (que requería `tailwind.config.js`), **Tailwind CSS v4** se configura directamente en CSS (`app/globals.css`):
- `@import "tailwindcss";` importa el motor.
- `@theme inline { ... }` mapea variables CSS (`--color-background`, `--color-card`, `--color-chart-1`) directamente a clases utilitarias de Tailwind.
- `@custom-variant dark (&:is(.dark *));` habilita el tema oscuro controlado por la clase `.dark` en `<html>`.

### 5.6 shadcn/ui y Recharts
- **shadcn/ui**: no es una librería cerrada que se instala desde npm como Material UI; es una colección de componentes accesibles cuyo código fuente se copia en tu proyecto (`components/ui/card.tsx`, `components/ui/badge.tsx`) usando `class-variance-authority` (`cva`) y `cn()` (`clsx` + `tailwind-merge`).
- **Recharts**: librería declarativa para construir gráficos SVG en React (`<ResponsiveContainer>`, `<LineChart>`, `<Line>`, `<XAxis>`, `<YAxis>`, `<Tooltip>`, `<Legend>`). Cada vez que cambia el arreglo `data`, el gráfico se redibuja automáticamente.

---

## 6. Glosario Rápido

- **Callback**: función que se pasa como argumento a otra función para que sea invocada cuando ocurra un evento.
- **Idempotente**: operación que, aunque se ejecute varias veces seguidas (por ejemplo, llamar a `stop()` o `unsubscribe()` dos veces), produce el mismo efecto sin errores.
- **Snapshot**: fotografía inmutable del estado completo del sistema en un instante dado.
- **PRNG con semilla (*Seeded Random*)**: generador pseudoaleatorio que, dada la misma semilla inicial, produce siempre la misma secuencia de números (clave para tests deterministas).
- **Timestamp monotónico**: marca de tiempo que nunca retrocede (`t_nuevo >= t_anterior`).
