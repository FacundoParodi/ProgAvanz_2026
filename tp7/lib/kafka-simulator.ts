import type {
  ActiveAlarm,
  AlarmEventData,
  AlarmMetric,
  AlarmSeverity,
  ConnectionChangeData,
  EventListener,
  EventMetadata,
  KafkaNetworkSimulator as KafkaNetworkSimulatorContract,
  KafkaSimulatorOptions,
  LatencyDataPoint,
  LatencyUpdateData,
  NetworkEvent,
  NetworkEventData,
  NetworkEventType,
  NetworkNode,
  NetworkStats,
  NodeDefinition,
  NodeStatus,
  NodeStatusChangeData,
  NodeTrend,
  NodeUpdatePatch,
  SimulatorSnapshot,
  SnapshotListener,
} from './types.ts';

// Constantes de configuración y umbrales definidos por la consigna del TP7
export const LATENCY_HISTORY_LIMIT = 20;
export const EVENT_LOG_LIMIT = 50;
export const MIN_INTERVAL_MS = 1000;
export const MAX_INTERVAL_MS = 3000;
export const MIN_LATENCY_MS = 50;
export const MAX_LATENCY_MS = 500;
export const WARNING_LATENCY_THRESHOLD_MS = 300;
export const INFO_CONNECTIONS_THRESHOLD = 50;

// Definición inicial de los 5 nodos geográficos supervisados
export const INITIAL_NODES: readonly NodeDefinition[] = [
  { id: 'node-1', name: 'Node-US-East' },
  { id: 'node-2', name: 'Node-EU-West' },
  { id: 'node-3', name: 'Node-Asia-Pacific' },
  { id: 'node-4', name: 'Node-SA-Brazil' },
  { id: 'node-5', name: 'Node-AU-Sydney' },
];

const PRODUCER_ID = 'kafka-network-producer';

// Redondea y limita un entero al intervalo cerrado [min, max]
function clampInteger(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(value)));
}

// Acota la latencia estrictamente al rango [50, 500] ms
function clampLatency(latency: number): number {
  return clampInteger(latency, MIN_LATENCY_MS, MAX_LATENCY_MS);
}

// Asegura que las conexiones activas sean un entero mayor o igual a 0
function clampConnections(connections: number): number {
  return Math.max(0, Math.round(connections));
}

// Formatea un timestamp Unix a etiqueta horaria 'HH:mm:ss' (24 h)
function formatTimeLabel(timestamp: number): string {
  const date = new Date(timestamp);
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const seconds = String(date.getSeconds()).padStart(2, '0');
  return `${hours}:${minutes}:${seconds}`;
}

// Traduce el estado técnico del nodo a su etiqueta en español
function statusToSpanish(status: NodeStatus): string {
  switch (status) {
    case 'online':
      return 'En línea';
    case 'degraded':
      return 'Degradado';
    case 'offline':
      return 'Caído';
  }
}

// Genera una descripción en español explicando el motivo del cambio de estado
function describeStatusTransitionReason(
  previousStatus: NodeStatus,
  newStatus: NodeStatus
): string {
  if (newStatus === 'offline') {
    return 'Pérdida de respuesta del nodo tras fallos consecutivos';
  }
  if (previousStatus === 'offline' && newStatus === 'degraded') {
    return 'Recuperación parcial iniciada desde estado caído';
  }
  if (previousStatus === 'degraded' && newStatus === 'online') {
    return 'Estabilización de latencia y recuperación operativa';
  }
  if (previousStatus === 'online' && newStatus === 'degraded') {
    return 'Degradación detectada por aumento de latencia o pérdida de paquetes';
  }
  return `Transición de estado de ${statusToSpanish(previousStatus)} a ${statusToSpanish(newStatus)}`;
}

// Calcula la tendencia del nodo según el estado y la variación de latencia (±8 ms)
function calculateTrend(
  previousLatency: number,
  newLatency: number,
  status: NodeStatus
): NodeTrend {
  if (status === 'offline') {
    return 'worsening';
  }
  const delta = newLatency - previousLatency;
  if (delta <= -8) {
    return 'improving';
  }
  if (delta >= 8) {
    return 'worsening';
  }
  return 'stable';
}

// Asigna una partición determinística (0..4) según el ID del nodo
function getNodePartition(nodeId: string): number {
  const idx = INITIAL_NODES.findIndex((item) => item.id === nodeId);
  return idx >= 0 ? idx : 0;
}

// Motor principal que simula los 5 nodos de red y un broker de eventos tipo Kafka en memoria
export class KafkaNetworkSimulator implements KafkaNetworkSimulatorContract {
  private readonly random: () => number;
  private readonly now: () => number;
  private readonly minIntervalMs: number;
  private readonly maxIntervalMs: number;
  private readonly seedInitialHistory: boolean;

  private nodes: NetworkNode[] = [];
  private latencyHistory: LatencyDataPoint[] = [];
  private eventLog: NetworkEvent[] = [];
  private brokerQueue: NetworkEvent[] = [];
  private activeAlarms: Map<string, ActiveAlarm> = new Map();

  private readonly eventListeners: Set<EventListener> = new Set();
  private readonly snapshotListeners: Set<SnapshotListener> = new Set();

  private offset = 0;
  private correlationSequence = 0;
  private lastTimestamp = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private running = false;

  // Inicializa opciones (inyectables para tests) y crea el estado inicial de los 5 nodos
  constructor(options: KafkaSimulatorOptions = {}) {
    this.random = options.random ?? Math.random;
    this.now = options.now ?? Date.now;

    const rawMin = options.minIntervalMs ?? MIN_INTERVAL_MS;
    const rawMax = options.maxIntervalMs ?? MAX_INTERVAL_MS;
    this.minIntervalMs = Math.max(0, Math.round(rawMin));
    this.maxIntervalMs = Math.max(this.minIntervalMs, Math.round(rawMax));
    this.seedInitialHistory = options.seedInitialHistory ?? true;

    this.initializeState();
  }

  // Inicia la generación automática de eventos cada 1–3 s (idempotente)
  public start(): void {
    if (this.running) {
      return;
    }
    this.running = true;
    this.scheduleNextTick();
  }

  // Detiene la generación automática y cancela el temporizador pendiente (idempotente)
  public stop(): void {
    this.running = false;
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  // Indica si el simulador está ejecutando ticks automáticos actualmente
  public isRunning(): boolean {
    return this.running;
  }

  // Detiene el simulador, reinicia nodos/historiales/alarmas y notifica a la UI
  public reset(): void {
    this.stop();
    this.initializeState();
    this.notifySnapshotListeners();
  }

  // Ejecuta un tick de simulación: actualiza 1–2 nodos, genera eventos, evalúa alarmas y despacha
  public step(forcedNodeId?: string): NetworkEvent[] {
    const timestamp = this.nextTimestamp();
    const targetNodes = this.selectNodesForStep(forcedNodeId);
    const correlationId = this.nextCorrelationId();
    const emitted: NetworkEvent[] = [];

    for (const node of targetNodes) {
      const previousStatus = node.status;
      const previousLatency = node.latency;
      const previousConnections = node.activeConnections;

      const nextStatus = this.computeNextStatus(previousStatus, previousLatency);
      const nextLatency = this.computeNextLatency(
        previousStatus,
        nextStatus,
        previousLatency
      );
      const nextConnections = this.computeNextConnections(
        previousStatus,
        nextStatus,
        previousConnections
      );
      const nextTrend = calculateTrend(previousLatency, nextLatency, nextStatus);

      node.status = nextStatus;
      node.latency = nextLatency;
      node.activeConnections = nextConnections;
      node.trend = nextTrend;
      node.lastUpdated = timestamp;

      if (nextStatus !== previousStatus) {
        emitted.push(
          this.createStatusChangeEvent(
            node,
            previousStatus,
            nextStatus,
            timestamp,
            correlationId
          )
        );
      }

      if (nextLatency !== previousLatency) {
        emitted.push(
          this.createLatencyUpdateEvent(
            node,
            previousLatency,
            nextLatency,
            nextTrend,
            timestamp,
            correlationId
          )
        );
      }

      if (nextConnections !== previousConnections) {
        emitted.push(
          this.createConnectionChangeEvent(
            node,
            previousConnections,
            nextConnections,
            timestamp,
            correlationId
          )
        );
      }

      const alarmEvents = this.evaluateNodeAlarms(node, timestamp, correlationId);
      for (const alarmEvent of alarmEvents) {
        emitted.push(alarmEvent);
      }
    }

    this.recordLatencyPoint(timestamp);

    for (const event of emitted) {
      this.brokerQueue.push(event);
    }

    const delivered = this.flushBrokerQueue();
    this.notifySnapshotListeners();
    return delivered;
  }

  // Aplica un cambio parcial controlado sobre un nodo (usado para pruebas de valores límite)
  public applyNodeUpdate(
    nodeId: string,
    patch: NodeUpdatePatch
  ): NetworkEvent[] {
    const node = this.nodes.find((item) => item.id === nodeId);
    if (!node) {
      throw new Error(`Nodo desconocido: ${nodeId}`);
    }

    const timestamp = this.nextTimestamp();
    const correlationId = this.nextCorrelationId();
    const emitted: NetworkEvent[] = [];

    const previousStatus = node.status;
    const previousLatency = node.latency;
    const previousConnections = node.activeConnections;

    if (patch.status !== undefined) {
      node.status = patch.status;
    }
    if (patch.latency !== undefined) {
      node.latency = clampLatency(patch.latency);
    }
    if (patch.activeConnections !== undefined) {
      node.activeConnections = clampConnections(patch.activeConnections);
    }

    node.lastUpdated = timestamp;
    node.trend = calculateTrend(previousLatency, node.latency, node.status);

    if (patch.status !== undefined && node.status !== previousStatus) {
      emitted.push(
        this.createStatusChangeEvent(
          node,
          previousStatus,
          node.status,
          timestamp,
          correlationId
        )
      );
    }

    if (patch.latency !== undefined && node.latency !== previousLatency) {
      emitted.push(
        this.createLatencyUpdateEvent(
          node,
          previousLatency,
          node.latency,
          node.trend,
          timestamp,
          correlationId
        )
      );
    }

    if (
      patch.activeConnections !== undefined &&
      node.activeConnections !== previousConnections
    ) {
      emitted.push(
        this.createConnectionChangeEvent(
          node,
          previousConnections,
          node.activeConnections,
          timestamp,
          correlationId
        )
      );
    }

    const alarmEvents = this.evaluateNodeAlarms(node, timestamp, correlationId);
    for (const alarmEvent of alarmEvents) {
      emitted.push(alarmEvent);
    }

    this.recordLatencyPoint(timestamp);

    for (const event of emitted) {
      this.brokerQueue.push(event);
    }

    const delivered = this.flushBrokerQueue();
    this.notifySnapshotListeners();
    return delivered;
  }

  // Registra un callback para recibir cada evento individual; devuelve función de desuscripción
  public subscribe(listener: EventListener): () => void {
    this.eventListeners.add(listener);
    let active = true;
    return () => {
      if (!active) {
        return;
      }
      active = false;
      this.eventListeners.delete(listener);
    };
  }

  // Registra un callback para recibir el snapshot completo tras cada tick; devuelve función de desuscripción
  public subscribeSnapshot(listener: SnapshotListener): () => void {
    this.snapshotListeners.add(listener);
    let active = true;
    return () => {
      if (!active) {
        return;
      }
      active = false;
      this.snapshotListeners.delete(listener);
    };
  }

  // Devuelve una copia defensiva de los 5 nodos actuales
  public getNodes(): NetworkNode[] {
    return this.nodes.map((node) => ({ ...node }));
  }

  // Devuelve una copia defensiva del historial de latencia (máx. 20 puntos)
  public getLatencyHistory(): LatencyDataPoint[] {
    return this.latencyHistory.map((point) => ({ ...point }));
  }

  // Devuelve una copia defensiva del registro cronológico de eventos (máx. 50 eventos)
  public getEventLog(): NetworkEvent[] {
    return this.eventLog.map((event) => ({
      ...event,
      data: { ...event.data },
      metadata: { ...event.metadata },
    })) as NetworkEvent[];
  }

  // Devuelve una copia defensiva de las alarmas activas actualmente
  public getActiveAlarms(): ActiveAlarm[] {
    return Array.from(this.activeAlarms.values()).map((alarm) => ({
      ...alarm,
    }));
  }

  // Calcula las 4 métricas agregadas de la red para el panel superior
  public getStats(): NetworkStats {
    const totalNodes = this.nodes.length;
    let activeNodes = 0;
    let latencySum = 0;
    let totalConnections = 0;

    for (const node of this.nodes) {
      if (node.status !== 'offline') {
        activeNodes += 1;
      }
      latencySum += node.latency;
      totalConnections += node.activeConnections;
    }

    return {
      activeNodes,
      totalNodes,
      averageLatency: totalNodes > 0 ? Math.round(latencySum / totalNodes) : 0,
      totalConnections,
      activeAlarmsCount: this.activeAlarms.size,
    };
  }

  // Construye una fotografía completa e inmutable del estado actual del simulador
  public getSnapshot(): SimulatorSnapshot {
    return {
      nodes: this.getNodes(),
      stats: this.getStats(),
      latencyHistory: this.getLatencyHistory(),
      eventLog: this.getEventLog(),
      activeAlarms: this.getActiveAlarms(),
    };
  }

  // Restablece los 5 nodos en estado 'online', limpia colas/alarmas y siembra el primer punto histórico
  private initializeState(): void {
    const initialTimestamp = Math.max(0, Math.round(this.now()));
    this.lastTimestamp = initialTimestamp;
    this.offset = 0;
    this.correlationSequence = 0;
    this.latencyHistory = [];
    this.eventLog = [];
    this.brokerQueue = [];
    this.activeAlarms.clear();

    this.nodes = INITIAL_NODES.map((definition) => ({
      id: definition.id,
      name: definition.name,
      status: 'online',
      activeConnections: this.randomInt(85, 220),
      latency: this.randomInt(75, 165),
      lastUpdated: initialTimestamp,
      trend: 'stable',
    }));

    if (this.seedInitialHistory) {
      this.recordLatencyPoint(initialTimestamp);
    }
  }

  // Programa el siguiente tick con un retraso aleatorio entre minIntervalMs y maxIntervalMs
  private scheduleNextTick(): void {
    const delay = this.randomInt(this.minIntervalMs, this.maxIntervalMs);
    this.timer = setTimeout(() => {
      this.timer = null;
      if (!this.running) {
        return;
      }
      this.step();
      if (this.running) {
        this.scheduleNextTick();
      }
    }, delay);
  }

  // Garantiza marcas de tiempo monotónicamente no decrecientes aunque el reloj retroceda
  private nextTimestamp(): number {
    const current = Math.round(this.now());
    const next = Math.max(current, this.lastTimestamp);
    this.lastTimestamp = next;
    return next;
  }

  // Genera un ID de correlación único para agrupar todos los eventos producidos en un mismo tick
  private nextCorrelationId(): string {
    this.correlationSequence += 1;
    return `corr-${this.correlationSequence}-${this.lastTimestamp}`;
  }

  // Genera un entero aleatorio inclusivo entre min y max usando la función random inyectada
  private randomInt(min: number, max: number): number {
    if (max <= min) {
      return min;
    }
    const r = Math.min(0.999999999, Math.max(0, this.random()));
    return min + Math.floor(r * (max - min + 1));
  }

  // Selecciona 1 o 2 nodos aleatorios para actualizar en este tick (o el nodo forzado si se indica)
  private selectNodesForStep(forcedNodeId?: string): NetworkNode[] {
    if (forcedNodeId !== undefined) {
      const node = this.nodes.find((item) => item.id === forcedNodeId);
      if (!node) {
        throw new Error(`Nodo desconocido: ${forcedNodeId}`);
      }
      return [node];
    }

    const updateCount = this.random() < 0.4 ? 2 : 1;
    const pool = [...this.nodes];
    const selected: NetworkNode[] = [];

    for (let i = 0; i < updateCount && pool.length > 0; i += 1) {
      const idx = this.randomInt(0, pool.length - 1);
      const [picked] = pool.splice(idx, 1);
      if (picked) {
        selected.push(picked);
      }
    }

    return selected;
  }

  // Máquina de estados probabilística: evita saltos directos online <-> offline
  private computeNextStatus(
    currentStatus: NodeStatus,
    currentLatency: number
  ): NodeStatus {
    const roll = this.random();

    if (currentStatus === 'online') {
      const degradeThreshold = currentLatency > 290 ? 0.6 : 0.14;
      return roll < degradeThreshold ? 'degraded' : 'online';
    }

    if (currentStatus === 'degraded') {
      if (currentLatency >= 380) {
        if (roll < 0.35) {
          return 'offline';
        }
        if (roll < 0.5) {
          return 'online';
        }
        return 'degraded';
      }
      if (roll < 0.25) {
        return 'offline';
      }
      if (roll < 0.6) {
        return 'online';
      }
      return 'degraded';
    }

    // Nunca salta directamente de 'offline' a 'online' en ticks normales
    return roll < 0.4 ? 'degraded' : 'offline';
  }

  // Calcula la nueva latencia según el estado y la mantiene siempre acotada a [50, 500] ms
  private computeNextLatency(
    previousStatus: NodeStatus,
    nextStatus: NodeStatus,
    previousLatency: number
  ): number {
    if (nextStatus === 'offline') {
      const delta = this.randomInt(-25, 45);
      const candidate =
        previousStatus === 'offline'
          ? previousLatency + delta
          : this.randomInt(390, 495);
      return clampInteger(candidate, 380, MAX_LATENCY_MS);
    }

    if (nextStatus === 'degraded') {
      if (previousStatus === 'offline') {
        return clampInteger(this.randomInt(230, 340), 220, MAX_LATENCY_MS);
      }
      const delta = this.randomInt(-20, 65);
      return clampInteger(previousLatency + delta, 220, MAX_LATENCY_MS);
    }

    // En estado 'online' oscila mayormente en [50, 260] ms, con picos ocasionales hasta 340 ms
    if (this.random() < 0.14) {
      return clampInteger(this.randomInt(285, 340), MIN_LATENCY_MS, 340);
    }
    const base = previousStatus === 'degraded' ? Math.min(previousLatency, 220) : previousLatency;
    const delta = this.randomInt(-40, 35);
    return clampInteger(base + delta, MIN_LATENCY_MS, 260);
  }

  // Calcula la nueva cantidad de conexiones activas (0 si está caído, [15, 350] si opera)
  private computeNextConnections(
    previousStatus: NodeStatus,
    nextStatus: NodeStatus,
    previousConnections: number
  ): number {
    if (nextStatus === 'offline') {
      return 0;
    }

    if (previousStatus === 'offline' && nextStatus === 'degraded') {
      return this.randomInt(25, 90);
    }

    const delta =
      nextStatus === 'degraded'
        ? this.randomInt(-50, 25)
        : this.randomInt(-45, 40);
    return clampInteger(previousConnections + delta, 15, 350);
  }

  // Construye un evento genérico asignando offset monotónico y metadatos estilo Kafka
  private buildEvent<TType extends NetworkEventType, TData extends NetworkEventData>(
    type: TType,
    node: NetworkNode,
    description: string,
    data: TData,
    timestamp: number,
    correlationId: string,
    topic: EventMetadata['topic']
  ): NetworkEvent {
    const offset = this.offset;
    this.offset += 1;

    return {
      id: `evt-${offset}-${timestamp}`,
      type,
      timestamp,
      nodeId: node.id,
      nodeName: node.name,
      description,
      data,
      metadata: {
        topic,
        partition: getNodePartition(node.id),
        offset,
        producerId: PRODUCER_ID,
        correlationId,
      },
    } as NetworkEvent;
  }

  // Crea un evento NODE_STATUS_CHANGE en el tópico de telemetría
  private createStatusChangeEvent(
    node: NetworkNode,
    previousStatus: NodeStatus,
    newStatus: NodeStatus,
    timestamp: number,
    correlationId: string
  ): NetworkEvent {
    const data: NodeStatusChangeData = {
      previousStatus,
      newStatus,
      reason: describeStatusTransitionReason(previousStatus, newStatus),
    };
    const description = `${node.name} cambió de estado: ${statusToSpanish(previousStatus)} → ${statusToSpanish(newStatus)}`;

    return this.buildEvent(
      'NODE_STATUS_CHANGE',
      node,
      description,
      data,
      timestamp,
      correlationId,
      'network-telemetry'
    );
  }

  // Crea un evento LATENCY_UPDATE en el tópico de telemetría
  private createLatencyUpdateEvent(
    node: NetworkNode,
    previousLatency: number,
    newLatency: number,
    trend: NodeTrend,
    timestamp: number,
    correlationId: string
  ): NetworkEvent {
    const delta = newLatency - previousLatency;
    const signedDelta = delta >= 0 ? `+${delta}` : `${delta}`;
    const data: LatencyUpdateData = {
      previousLatency,
      newLatency,
      delta,
      trend,
    };
    const description = `Latencia en ${node.name}: ${newLatency} ms (${signedDelta} ms)`;

    return this.buildEvent(
      'LATENCY_UPDATE',
      node,
      description,
      data,
      timestamp,
      correlationId,
      'network-telemetry'
    );
  }

  // Crea un evento CONNECTION_CHANGE en el tópico de telemetría
  private createConnectionChangeEvent(
    node: NetworkNode,
    previousConnections: number,
    newConnections: number,
    timestamp: number,
    correlationId: string
  ): NetworkEvent {
    const delta = newConnections - previousConnections;
    const signedDelta = delta >= 0 ? `+${delta}` : `${delta}`;
    const data: ConnectionChangeData = {
      previousConnections,
      newConnections,
      delta,
    };
    const description = `Conexiones activas en ${node.name}: ${newConnections} (${signedDelta})`;

    return this.buildEvent(
      'CONNECTION_CHANGE',
      node,
      description,
      data,
      timestamp,
      correlationId,
      'network-telemetry'
    );
  }

  // Evalúa las 3 reglas independientes de alarma, deduplica activas y resuelve las normalizadas
  private evaluateNodeAlarms(
    node: NetworkNode,
    timestamp: number,
    correlationId: string
  ): NetworkEvent[] {
    const events: NetworkEvent[] = [];

    const rules: Array<{
      metric: AlarmMetric;
      triggered: boolean;
      severity: AlarmSeverity;
      title: string;
      message: string;
      description: string;
      threshold: number | string;
      currentValue: number | string;
    }> = [
      {
        metric: 'status',
        triggered: node.status === 'offline',
        severity: 'critical',
        title: 'Nodo caído',
        message: `Nodo ${node.name} caído / sin respuesta`,
        description: `[CRÍTICO] ${node.name}: Nodo caído sin respuesta`,
        threshold: 'online',
        currentValue: node.status,
      },
      {
        metric: 'latency',
        triggered: node.latency > WARNING_LATENCY_THRESHOLD_MS,
        severity: 'warning',
        title: 'Latencia elevada',
        message: `Latencia elevada en ${node.name}: ${node.latency} ms (> ${WARNING_LATENCY_THRESHOLD_MS} ms)`,
        description: `[ADVERTENCIA] ${node.name}: Latencia elevada (${node.latency} ms > ${WARNING_LATENCY_THRESHOLD_MS} ms)`,
        threshold: WARNING_LATENCY_THRESHOLD_MS,
        currentValue: node.latency,
      },
      {
        metric: 'connections',
        triggered: node.activeConnections < INFO_CONNECTIONS_THRESHOLD,
        severity: 'info',
        title: 'Bajo volumen de conexiones',
        message: `Bajo volumen de conexiones activas en ${node.name}: ${node.activeConnections} (< ${INFO_CONNECTIONS_THRESHOLD})`,
        description: `[INFO] ${node.name}: Conexiones activas bajas (${node.activeConnections} < ${INFO_CONNECTIONS_THRESHOLD})`,
        threshold: INFO_CONNECTIONS_THRESHOLD,
        currentValue: node.activeConnections,
      },
    ];

    for (const rule of rules) {
      const key = `${node.id}:${rule.metric}`;
      const existing = this.activeAlarms.get(key);

      if (rule.triggered) {
        if (!existing) {
          this.activeAlarms.set(key, {
            key,
            nodeId: node.id,
            nodeName: node.name,
            metric: rule.metric,
            severity: rule.severity,
            message: rule.message,
            triggeredAt: timestamp,
          });

          const alarmData: AlarmEventData = {
            severity: rule.severity,
            metric: rule.metric,
            title: rule.title,
            message: rule.message,
            threshold: rule.threshold,
            currentValue: rule.currentValue,
          };

          events.push(
            this.buildEvent(
              'ALARM',
              node,
              rule.description,
              alarmData,
              timestamp,
              correlationId,
              'network-alarms'
            )
          );
        } else {
          this.activeAlarms.set(key, {
            ...existing,
            severity: rule.severity,
            message: rule.message,
          });
        }
      } else if (existing) {
        this.activeAlarms.delete(key);
      }
    }

    return events;
  }

  // Registra una muestra con la latencia de los 5 nodos y conserva solo los últimos 20 puntos
  private recordLatencyPoint(timestamp: number): void {
    const byId = new Map<string, number>();
    for (const node of this.nodes) {
      byId.set(node.id, node.latency);
    }

    const point: LatencyDataPoint = {
      timestamp,
      timeLabel: formatTimeLabel(timestamp),
      'node-1': byId.get('node-1') ?? MIN_LATENCY_MS,
      'node-2': byId.get('node-2') ?? MIN_LATENCY_MS,
      'node-3': byId.get('node-3') ?? MIN_LATENCY_MS,
      'node-4': byId.get('node-4') ?? MIN_LATENCY_MS,
      'node-5': byId.get('node-5') ?? MIN_LATENCY_MS,
    };

    this.latencyHistory.push(point);
    if (this.latencyHistory.length > LATENCY_HISTORY_LIMIT) {
      this.latencyHistory = this.latencyHistory.slice(-LATENCY_HISTORY_LIMIT);
    }
  }

  // Vacía la cola del broker en orden cronológico (timestamp + offset), actualiza el log (máx. 50) y notifica
  private flushBrokerQueue(): NetworkEvent[] {
    if (this.brokerQueue.length === 0) {
      return [];
    }

    const ordered = [...this.brokerQueue].sort((a, b) => {
      if (a.timestamp !== b.timestamp) {
        return a.timestamp - b.timestamp;
      }
      return a.metadata.offset - b.metadata.offset;
    });
    this.brokerQueue = [];

    for (const event of ordered) {
      this.eventLog.push(event);
    }
    if (this.eventLog.length > EVENT_LOG_LIMIT) {
      this.eventLog = this.eventLog.slice(-EVENT_LOG_LIMIT);
    }

    const listeners = Array.from(this.eventListeners);
    for (const event of ordered) {
      for (const listener of listeners) {
        if (!this.eventListeners.has(listener)) {
          continue;
        }
        try {
          listener(event);
        } catch {
          // Aísla errores de un suscriptor para no interrumpir la entrega al resto
        }
      }
    }

    return ordered;
  }

  // Envía el snapshot actualizado a los suscriptores de estado aislando posibles errores
  private notifySnapshotListeners(): void {
    if (this.snapshotListeners.size === 0) {
      return;
    }
    const snapshot = this.getSnapshot();
    const listeners = Array.from(this.snapshotListeners);
    for (const listener of listeners) {
      if (!this.snapshotListeners.has(listener)) {
        continue;
      }
      try {
        listener(snapshot);
      } catch {
        // Aísla errores de un suscriptor de snapshot
      }
    }
  }
}

// Función fábrica para instanciar un nuevo simulador Kafka en memoria
export function createKafkaSimulator(
  options?: KafkaSimulatorOptions
): KafkaNetworkSimulator {
  return new KafkaNetworkSimulator(options);
}
