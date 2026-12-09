# TP7 — Monitor de Red en Tiempo Real con Simulador Kafka en Memoria

Aplicación web de monitoreo de red en tiempo real (estética **NOC** en tema oscuro, íntegramente en español) desarrollada con **Next.js 15 (App Router)**, **TypeScript**, **Tailwind CSS v4**, **Recharts** y **shadcn/ui**. Simula y supervisa **5 nodos geográficos de red** mediante un simulador de eventos tipo **Apache Kafka** implementado íntegramente en memoria en TypeScript puro, sin broker externo ni Docker.

Para el desarrollo teórico completo, los conceptos clave nuevos y la justificación detallada de cada decisión técnica, consultar [`explicacion_y_plan_tp7.md`](./explicacion_y_plan_tp7.md).

---

## Características principales

- **5 nodos geográficos simulados**: `Node-US-East` (`node-1`), `Node-EU-West` (`node-2`), `Node-Asia-Pacific` (`node-3`), `Node-SA-Brazil` (`node-4`) y `Node-AU-Sydney` (`node-5`).
- **Simulador Kafka en memoria (`/lib/kafka-simulator.ts`)**:
  - Patrón **Productor → Broker FIFO → Consumidores (Pub/Sub)** con múltiples suscriptores mediante callbacks aislados.
  - Emisión automática cada **1 a 3 segundos** (`MIN_INTERVAL_MS = 1000`, `MAX_INTERVAL_MS = 3000`).
  - Generación de 4 tipos de eventos (`NODE_STATUS_CHANGE`, `LATENCY_UPDATE`, `CONNECTION_CHANGE`, `ALARM`) distribuidos en los tópicos `network-telemetry` y `network-alarms`, con partición determinística (`0..4`), `offset` estrictamente creciente, `correlationId` y orden cronológico garantizado.
- **Máquina de estados y métricas realistas**:
  - Transiciones progresivas `online` ↔ `degraded` ↔ `offline` (sin saltos directos `online → offline` en ciclos normales).
  - Latencia entera acotada al rango `[50, 500]` ms, conexiones activas `>= 0` y tendencia calculada (`improving` / `worsening` / `stable`).
- **Sistema de alarmas independiente por métrica**:
  - **Crítico** (`critical`): nodo caído (`status === 'offline'`).
  - **Advertencia** (`warning`): latencia elevada (`latency > 300` ms).
  - **Info** (`info`): bajo volumen de conexiones activas (`activeConnections < 50`).
- **Dashboard NOC automático en español**:
  - Panel de métricas globales (`StatsOverview`), 5 tarjetas individuales (`NodeCard`), gráfico multilínea en tiempo real con últimos **20 puntos** (`LatencyChart`) y registro cronológico de los últimos **50 eventos** (`EventLog`).
  - Monitoreo 100% automático en tiempo real sin botones ni controles manuales de simulación.

---

## Estructura del proyecto

```text
tp7/
├── app/
│   ├── globals.css                 # Tailwind CSS v4 (@import "tailwindcss", @theme inline) y variables NOC oscuras
│   ├── layout.tsx                  # RootLayout (<html lang="es" className="dark">) y metadata en español
│   └── page.tsx                    # Dashboard principal ('use client') conectado al simulador en useEffect
├── components/
│   ├── ui/
│   │   ├── badge.tsx               # Primitiva Badge de shadcn/ui con variantes semánticas
│   │   └── card.tsx                # Primitiva Card de shadcn/ui estilizada para tema oscuro
│   ├── event-log.tsx               # Registro scrollable de los últimos 50 eventos con iconos y severidad
│   ├── latency-chart.tsx           # Gráfico Recharts de 5 líneas (últimos 20 puntos, eje Y 0–500 ms)
│   ├── node-card.tsx               # Tarjeta individual de nodo (estado, latencia, conexiones, tendencia, hora)
│   └── stats-overview.tsx          # 4 tarjetas de estadísticas generales de la red
├── lib/
│   ├── kafka-simulator.ts          # Motor de simulación de red y bus Kafka en memoria
│   ├── types.ts                    # Contratos y tipos TypeScript estrictos del dominio
│   └── utils.ts                    # Helper cn() (clsx + tailwind-merge) para shadcn/ui
├── tests/
│   └── kafka-simulator.test.ts     # Pruebas automatizadas con node:test
├── components.json                 # Configuración de shadcn/ui
├── next.config.ts                  # Configuración de Next.js 15
├── postcss.config.mjs              # Plugin @tailwindcss/postcss para Tailwind v4
├── tsconfig.json                   # TypeScript estricto (allowImportingTsExtensions, noEmit)
├── package.json                    # Dependencias y scripts
├── README.md                       # Guía rápida del proyecto
└── explicacion_y_plan_tp7.md       # Documentación académica completa y justificación técnica
```

---

## Requisitos previos

- **Node.js** `v24+` (el proyecto aprovecha el soporte nativo de ejecución TypeScript de Node.js para `node --test`).
- **npm** `10+` / `11+`.
- No requiere Docker, Zookeeper ni Apache Kafka externo.

---

## Instalación y ejecución

1. **Instalar dependencias:**
   ```powershell
   npm install
   ```

2. **Ejecutar en modo desarrollo:**
   ```powershell
   npm run dev
   ```
   Luego abrir `http://localhost:3000` en el navegador. El dashboard comienza a recibir eventos automáticamente desde el primer segundo.

3. **Ejecutar pruebas automatizadas del simulador y reglas de negocio:**
   ```powershell
   npm test
   ```

4. **Verificar tipado estricto con TypeScript:**
   ```powershell
   npx tsc --noEmit
   ```

5. **Generar y ejecutar el build de producción:**
   ```powershell
   npm run build
   npm run start
   ```
