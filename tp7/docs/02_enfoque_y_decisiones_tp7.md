# Cómo se Encaró el Proyecto y Justificación de Decisiones — TP7

Este documento detalla la **estrategia de desarrollo** seguida para construir el **TP7** (*Monitor de Red en Tiempo Real*) y **por qué** se tomó cada decisión técnica y de diseño frente a sus alternativas.

---

## 1. Cómo se encaró el proyecto (Metodología por fases)

En lugar de empezar directamente a maquetar pantallas o mezclar lógica de simulación dentro de componentes React, el proyecto se encaró de adentro hacia afuera (*domain-first*), dividido en cinco etapas claras:

### Etapa 0: Análisis del enunciado y resolución de ambigüedades
Antes de escribir código se detectaron y resolvieron las ambigüedades presentes en el PDF del TP7:
1. **Idioma**: el texto de las secciones 02–06 estaba en español, mientras que las capturas de referencia de la sección 08 estaban en inglés. Se definió construir toda la interfaz **en español**, manteniendo la estética oscura y estructura visual tipo NOC de la sección 08.
2. **Elementos funcionales vs. capturas**: las secciones 02–06 pedían indicador de tendencia (`Mejorando`/`Empeorando`) en las tarjetas de nodo y contador de `Alarmas Activas` en las estadísticas generales, mientras que las capturas mostraban `Uptime` y `Critical Alerts`. Se priorizaron fielmente los elementos funcionales de las secciones 02–06 vestidos con el tema oscuro de la sección 08.
3. **Motor de eventos**: el PDF indicaba *"Kafka (o un simulador de eventos)"* y listaba `/lib/kafka-simulator.ts`. Se definió un simulador **100% en memoria en TypeScript puro**, sin broker externo, sin Docker y sin librerías preconstruidas de colas/mensajería.
4. **Modo de operación**: monitoreo **100% automático en tiempo real**, sin controles manuales en la interfaz (sin botones de pausa/reinicio ni sliders).

### Etapa 1: Scaffold base y sistema de diseño
Se inicializó el proyecto con el stack exacto solicitado:
- Next.js 15 (`^15.5.29`) con App Router y React 19.
- TypeScript con `strict: true`.
- Tailwind CSS v4 (`@tailwindcss/postcss`) + `tw-animate-css` + `lucide-react`.
- Primitivos `shadcn/ui` (`Card`, `Badge`) y utilidad `cn()` en `lib/utils.ts`.
- Paleta oscura NOC configurada en `app/globals.css` y `app/layout.tsx` (`<html lang="es" className="dark">`).

### Etapa 2: Contratos de tipos y motor de simulación desacoplado (`/lib`)
Primero se definieron los contratos en `lib/types.ts` y luego se implementó `lib/kafka-simulator.ts` como una clase independiente de React y del DOM. Esto permitió:
- Probar toda la lógica del dominio en Node.js puro sin levantar un navegador.
- Mantener una frontera limpia entre el **estado/lógica de eventos** y la **presentación visual**.

### Etapa 3: Componentes del Dashboard (`/components` y `/app`)
Con el simulador funcionando y tipado, se construyeron los 4 módulos visuales solicitados (`stats-overview.tsx`, `node-card.tsx`, `latency-chart.tsx`, `event-log.tsx`) y se orquestaron desde `app/page.tsx` mediante una única suscripción a `SimulatorSnapshot`.

### Etapa 4: Verificación multicapa
El proyecto se validó en cuatro niveles complementarios:
1. **Pruebas automatizadas de caja negra** (`npm test`) con generador pseudoaleatorio y reloj deterministas.
2. **Chequeo estricto de tipos** (`npx tsc --noEmit`).
3. **Compilación de producción** (`npm run build`).
4. **Inspección en navegador real** sobre `next start` verificando 0 errores de consola, 0 advertencias de hidratación/Recharts, renderizado de las 5 líneas SVG y actualización automática en tiempo real.

---

## 2. Decisiones Técnicas y su Justificación

### Decisión 1: Motor de eventos del simulador Kafka
- **✅ Decisión tomada:** Implementar un **simulador de Kafka desde cero en memoria en TypeScript puro** (`/lib/kafka-simulator.ts`), sin broker externo, sin Docker y sin librerías de colas de terceros.
- **Por qué se eligió:**
  - Cumple estrictamente con la consigna y la restricción de no depender de librerías preconstruidas para la lógica central del simulador.
  - Permite correr el proyecto con un simple `npm run dev` en cualquier máquina sin requerir Docker, JVM ni puertos adicionales.
  - Conserva fidelidad conceptual con Kafka: tópicos (`network-telemetry`, `network-alarms`), partición determinística por `nodeId` (`0..4`), `offset` estrictamente creciente, `correlationId`, cola FIFO (`brokerQueue`) y múltiples suscriptores.
- **❌ Alternativas barajadas y descartadas:**
  - *Levantar un clúster Apache Kafka real con Docker Compose*: descartada por agregar infraestructura pesada (Docker, JVM, puertos y red) innecesaria para un TP enfocado en el frontend reactivo y el modelado de eventos.
  - *Usar librerías externas de colas/streams (RxJS, EventEmitter3)*: descartada porque la restricción del TP prohibía usar librerías preconstruidas para la lógica central del simulador.

---

### Decisión 2: Separación entre lógica de dominio y capa visual
- **✅ Decisión tomada:** Separar estrictamente el **dominio y motor de eventos en `/lib`** (TypeScript puro, independiente de React y del DOM) de la **capa de presentación en `/components` y `/app`**.
- **Por qué se eligió:**
  - Permite ejecutar y testear toda la lógica del simulador directamente en Node.js sin necesidad de levantar un navegador ni simular el DOM.
  - Mantiene bajo acoplamiento: la UI no calcula métricas ni alarmas, únicamente se suscribe y dibuja lo que recibe.
- **❌ Alternativas barajadas y descartadas:**
  - *Poner `setInterval`, cálculos de latencia, máquina de estados y alarmas dentro de `useEffect` en `app/page.tsx`*: descartada porque acopla el motor de simulación al ciclo de renderizado de React, complica los tests unitarios y mezcla responsabilidades.

---

### Decisión 3: Estrategia de suscripción y protección de estado
- **✅ Decisión tomada:** Exponer **doble suscripción** (`subscribe()` evento a evento + `subscribeSnapshot()` con foto completa del estado) y devolver **copias defensivas** en todos los *getters*.
- **Por qué se eligió:**
  - `subscribe(listener)` cumple directamente con el patrón consumidor de eventos de Kafka (múltiples suscriptores reciben cada `NetworkEvent` en orden cronológico).
  - `subscribeSnapshot(listener)` entrega a React una vista consistente y atómica (`nodes`, `stats`, `latencyHistory`, `eventLog`, `activeAlarms`) al finalizar cada ciclo, evitando múltiples re-renders intermedios cuando un mismo tick genera 3 o 4 eventos.
  - Las copias defensivas impiden que algún consumidor mute accidentalmente los arreglos internos del simulador.
- **❌ Alternativas barajadas y descartadas:**
  - *Exponer únicamente `subscribe(event)` y reconstruir nodos, historial y alarmas dentro del estado de React*: descartada porque duplicaría lógica de negocio en la capa visual y provocaría múltiples re-renders por tick.
  - *Devolver referencias directas a los arreglos internos del simulador*: descartada por el riesgo de mutaciones accidentales que corrompan el estado o impidan detectar cambios en React.

---

### Decisión 4: Testabilidad determinista sin alterar la interfaz
- **✅ Decisión tomada:** Permitir **inyección de dependencias (`random`, `now`)** en `createKafkaSimulator(options)` y exponer el método programático **`applyNodeUpdate(nodeId, patch)`** para pruebas.
- **Por qué se eligió:**
  - Hace que las pruebas automatizadas sean **100% deterministas y reproducibles** (cero pruebas *flaky*) sin afectar la aleatoriedad real en el navegador.
  - Permite probar valores límite exactos (`latency = 300` vs `301`, `activeConnections = 50` vs `49`, nodo `offline`) directamente desde los tests.
- **❌ Alternativas barajadas y descartadas:**
  - *Acoplar directamente `Math.random()` y `Date.now()` dentro de todos los métodos*: descartada porque hace imposible garantizar que un test verifique todos los umbrales y transiciones en cada ejecución.
  - *Agregar botones de debug o controles manuales en la UI para forzar fallas*: descartada porque el requisito definió un tablero de monitoreo 100% automático sin controles manuales.

---

### Decisión 5: Modelo de transiciones de estado de los nodos
- **✅ Decisión tomada:** Modelar una **máquina de estados finitos (FSM) sin saltos directos `online ↔ offline`** en ciclos normales, junto con *clamping* estricto de latencia al rango `[50, 500] ms`.
- **Por qué se eligió:**
  - Cumple el requisito de transiciones realistas (`online → degraded → offline`): un nodo `online` primero se degrada (con mayor probabilidad si su latencia supera `290 ms`) y un nodo `offline` siempre pasa primero por `degraded` al iniciar su recuperación.
  - El *clamping* garantiza que jamás aparezcan latencias negativas o por encima de `500 ms` que rompan las invariantes o el gráfico.
- **❌ Alternativas barajadas y descartadas:**
  - *Elegir el siguiente estado completamente al azar en cada tick (`online`, `degraded` u `offline` con igual probabilidad)*: descartada porque produce cambios bruscos e irreales (un nodo sano cayendo instantáneamente y volviendo a `online` al segundo siguiente).

---

### Decisión 6: Motor de evaluación y gestión de alarmas
- **✅ Decisión tomada:** Evaluar las **3 reglas de alarma de forma independiente** y gestionar las alarmas activas en un `Map` indexado por la clave compuesta **`${nodeId}:${metric}`** (deduplicación + resolución automática).
- **Por qué se eligió:**
  - Un mismo nodo puede reflejar simultáneamente varias anomalías reales (por ejemplo: caído `Crítico` + latencia `> 300 ms` `Advertencia` + conexiones `< 50` `Info`) sin que una oculte a la otra.
  - Evita spam de eventos `ALARM` repetidos mientras la condición persiste, y elimina automáticamente la alarma del contador apenas la métrica vuelve al rango normal.
- **❌ Alternativas barajadas y descartadas:**
  - *Evaluar alarmas con una cadena `if / else if`*: descartada porque una alarma de mayor severidad ocultaría las demás anomalías del mismo nodo.
  - *Emitir y acumular una alarma nueva en cada tick sin deduplicar*: descartada porque inflaría artificialmente el contador de "Alarmas Activas" e inundaría el log de eventos.

---

### Decisión 7: Gestión de memoria de historiales en tiempo real
- **✅ Decisión tomada:** Usar **colecciones acotadas FIFO (ventanas deslizantes)** con límite estricto de **`20` puntos** para el historial de latencia y **`50` eventos** para el registro de eventos.
- **Por qué se eligió:**
  - Cumple exactamente los límites pedidos en el enunciado (`LATENCY_HISTORY_LIMIT = 20`, `EVENT_LOG_LIMIT = 50`).
  - Garantiza consumo de memoria y tiempo de renderizado constantes (`O(1)` acotado) aunque el tablero quede abierto durante horas.
- **❌ Alternativas barajadas y descartadas:**
  - *Almacenar todos los puntos y eventos de forma ilimitada en arreglos crecientes*: descartada porque degradaría el rendimiento del navegador y del gráfico SVG con el paso del tiempo.

---

### Decisión 8: Garantía de orden cronológico y tolerancia a fallos en suscriptores
- **✅ Decisión tomada:** Asegurar **timestamps monotónicos** (`Math.max(now, lastTimestamp)`), ordenar `brokerQueue` por **`timestamp` + `offset`** y envolver cada callback de suscriptor en **`try/catch`**.
- **Por qué se eligió:**
  - Garantiza orden cronológico estricto incluso si dos eventos ocurren en el mismo milisegundo o si el reloj del sistema se ajusta hacia atrás.
  - Aísla fallos: si un suscriptor lanza una excepción, el resto de los consumidores siguen recibiendo eventos normalmente.
- **❌ Alternativas barajadas y descartadas:**
  - *Confiar en que `Date.now()` nunca retrocede y despachar eventos sin ordenar*: descartada porque ante relojes no monotónicos o múltiples eventos en el mismo milisegundo se puede perder el orden determinista.
  - *Invocar callbacks sin `try/catch`*: descartada porque un solo suscriptor defectuoso rompería todo el bucle de notificación del broker.

---

### Decisión 9: Integración segura con Next.js 15 (SSR), React 19 y Recharts
- **✅ Decisión tomada:** Inicializar `snapshot` en **`null`** en `app/page.tsx` arrancando el simulador dentro de `useEffect` (con *cleanup*), proteger `LatencyChart` con un guard **`mounted`** y usar **`isAnimationActive={false}`** en las 5 líneas de Recharts.
- **Por qué se eligió:**
  - Evita errores de **Hydration Mismatch** entre el HTML generado en SSR y el primer render en el cliente.
  - El *cleanup* (`unsubscribe()` + `simulator.stop()`) garantiza compatibilidad total con el doble montaje de React 19 `StrictMode` en desarrollo, sin timers huérfanos.
  - El guard `mounted` evita warnings de `ResponsiveContainer` antes de que el DOM exista, y desactivar animaciones evita rebotes molestos en las curvas cada 1–3 segundos.
- **❌ Alternativas barajadas y descartadas:**
  - *Inicializar el simulador con datos aleatorios directamente en el render inicial*: descartada porque produce *Hydration Mismatch* en React 19 al diferir el servidor del cliente.
  - *Dejar activas las animaciones por defecto de Recharts*: descartada porque hace que las 5 líneas salten y se redibujen con retraso en cada actualización de tiempo real.

---

### Decisión 10: Herramienta de testing y tipografía reproducible
- **✅ Decisión tomada:** Usar **`node --test` nativo** con TypeScript *erasable* (`allowImportingTsExtensions: true`) y **fuentes del sistema** en `app/globals.css`.
- **Por qué se eligió:**
  - Node.js ejecuta `node --test tests/*.test.ts` de forma directa con **cero dependencias externas de testing** y en milisegundos.
  - Usar fuentes del sistema asegura que `npm run build` compile de forma 100% reproducible incluso sin conexión a internet o detrás de proxies restrictivos.
- **❌ Alternativas barajadas y descartadas:**
  - *Instalar Jest o Vitest con configuración de transpilación adicional*: descartada porque agrega dependencias y complejidad innecesaria cuando Node ya corre pruebas TypeScript nativamente.
  - *Cargar tipografías remotas con `next/font/google` durante el build*: descartada porque puede hacer fallar `npm run build` en entornos offline o con acceso restringido a red.

---

## 3. Cuadro Resumen de Decisiones

| Área | Decisión adoptada | Beneficio principal |
|---|---|---|
| **Eventos** | Simulador Kafka en memoria en TS puro | Cero infraestructura externa, 100% determinista y fiel a Kafka |
| **Arquitectura** | Dominio (`/lib`) separado de UI (`/components`, `/app`) | Testabilidad en Node.js y bajo acoplamiento |
| **Suscripciones** | `subscribe()` + `subscribeSnapshot()` + `try/catch` | Múltiples consumidores aislados y renders atómicos en React |
| **Estados** | FSM sin saltos `online ↔ offline` + clamping `[50, 500]` | Comportamiento realista de red |
| **Alarmas** | `Map` por `${nodeId}:${metric}` con 3 reglas independientes | Sin duplicados, resolución automática y coexistencia de severidades |
| **Memoria** | Buffers FIFO de 20 puntos y 50 eventos | Consumo de RAM y costo SVG constantes |
| **SSR / React 19** | `snapshot = null` inicial + `useEffect` con cleanup | Cero errores de hidratación y cero timers huérfanos |
| **Gráficos** | Recharts v3 con `mounted` guard e `isAnimationActive={false}` | Render estable en tiempo real sin warnings |
| **Testing** | `node --test` nativo + PRNG/reloj inyectables | 8 pruebas reproducibles en milisegundos sin dependencias extra |
