// Estados posibles de un nodo de red
export type NodeStatus = 'online' | 'degraded' | 'offline';

// Tendencia reciente de la latencia del nodo
export type NodeTrend = 'improving' | 'worsening' | 'stable';

// Tipos de eventos que produce el simulador tipo Kafka
export type NetworkEventType =
  | 'NODE_STATUS_CHANGE'
  | 'LATENCY_UPDATE'
  | 'CONNECTION_CHANGE'
  | 'ALARM';

// Niveles de severidad para las alarmas generadas
export type AlarmSeverity = 'critical' | 'warning' | 'info';

// Métrica del nodo que originó una alarma
export type AlarmMetric = 'status' | 'latency' | 'connections';

// Estructura principal que representa el estado actual de un nodo
export interface NetworkNode {
  id: string;                 // 'node-1' .. 'node-5'
  name: string;               // 'Node-US-East' .. 'Node-AU-Sydney'
  status: NodeStatus;
  activeConnections: number;  // entero >= 0
  latency: number;            // entero en ms, acotado a [50, 500]
  lastUpdated: number;        // marca temporal Unix en ms
  trend: NodeTrend;
}

// Definición estática inicial de un nodo (ID y nombre)
export interface NodeDefinition {
  id: string;
  name: string;
}

// Parche parcial para actualizar propiedades puntuales de un nodo
export type NodeUpdatePatch = Partial<
  Pick<NetworkNode, 'status' | 'latency' | 'activeConnections'>
>;

// Metadatos estilo Apache Kafka adjuntos a cada evento
export interface EventMetadata {
  topic: 'network-telemetry' | 'network-alarms';
  partition: number;          // 0..4 (determinística por nodo)
  offset: number;             // entero estrictamente creciente (0, 1, 2, ...)
  producerId: string;         // 'kafka-network-producer'
  correlationId: string;
}

// Datos específicos cuando un nodo cambia de estado
export interface NodeStatusChangeData {
  previousStatus: NodeStatus;
  newStatus: NodeStatus;
  reason: string;             // motivo del cambio en español
}

// Datos específicos cuando cambia la latencia de un nodo
export interface LatencyUpdateData {
  previousLatency: number;
  newLatency: number;
  delta: number;
  trend: NodeTrend;
}

// Datos específicos cuando varía el número de conexiones activas
export interface ConnectionChangeData {
  previousConnections: number;
  newConnections: number;
  delta: number;
}

// Datos específicos de un evento de alarma
export interface AlarmEventData {
  severity: AlarmSeverity;
  metric: AlarmMetric;
  title: string;              // título corto en español
  message: string;            // mensaje descriptivo en español
  threshold: number | string;
  currentValue: number | string;
}

// Unión de todos los payloads posibles de un evento
export type NetworkEventData =
  | NodeStatusChangeData
  | LatencyUpdateData
  | ConnectionChangeData
  | AlarmEventData;

// Estructura base genérica que comparten todos los eventos de red
export interface BaseNetworkEvent<
  TType extends NetworkEventType,
  TData extends NetworkEventData
> {
  id: string;                 // ID único, ej.: `evt-${offset}-${timestamp}`
  type: TType;
  timestamp: number;          // Unix epoch ms, monotónicamente no decreciente
  nodeId: string;
  nodeName: string;
  description: string;        // resumen en español para el registro de eventos
  data: TData;
  metadata: EventMetadata;
}

// Unión discriminada de eventos: el campo `type` determina la forma de `data`
export type NetworkEvent =
  | BaseNetworkEvent<'NODE_STATUS_CHANGE', NodeStatusChangeData>
  | BaseNetworkEvent<'LATENCY_UPDATE', LatencyUpdateData>
  | BaseNetworkEvent<'CONNECTION_CHANGE', ConnectionChangeData>
  | BaseNetworkEvent<'ALARM', AlarmEventData>;

// Punto temporal de latencia de los 5 nodos para el gráfico Recharts
export interface LatencyDataPoint {
  timestamp: number;
  timeLabel: string;          // 'HH:mm:ss' (24h)
  'node-1': number;
  'node-2': number;
  'node-3': number;
  'node-4': number;
  'node-5': number;
}

// Alarma activa actualmente registrada por par (nodo, métrica)
export interface ActiveAlarm {
  key: string;                // `${nodeId}:${metric}`
  nodeId: string;
  nodeName: string;
  metric: AlarmMetric;
  severity: AlarmSeverity;
  message: string;
  triggeredAt: number;
}

// Estadísticas globales mostradas en el panel superior del dashboard
export interface NetworkStats {
  activeNodes: number;        // cantidad de nodos con status !== 'offline'
  totalNodes: number;         // 5
  averageLatency: number;     // promedio redondeado de latencia de los 5 nodos (ms)
  totalConnections: number;   // suma de activeConnections de los 5 nodos
  activeAlarmsCount: number;  // cantidad de alarmas activas
}

// Fotografía completa e inmutable del estado del simulador para la UI
export interface SimulatorSnapshot {
  nodes: NetworkNode[];
  stats: NetworkStats;
  latencyHistory: LatencyDataPoint[]; // máx. 20 puntos, antiguo -> nuevo
  eventLog: NetworkEvent[];           // máx. 50 eventos, antiguo -> nuevo (cronológico)
  activeAlarms: ActiveAlarm[];
}

// Callback que recibe cada evento individual emitido por el simulador
export type EventListener = (event: NetworkEvent) => void;

// Callback que recibe el snapshot completo al terminar cada ciclo
export type SnapshotListener = (snapshot: SimulatorSnapshot) => void;

// Opciones inyectables para configurar o testear el simulador de forma determinista
export interface KafkaSimulatorOptions {
  random?: () => number;
  now?: () => number;
  minIntervalMs?: number;
  maxIntervalMs?: number;
  seedInitialHistory?: boolean;
}

// Contrato público que expone el simulador de eventos tipo Kafka
export interface KafkaNetworkSimulator {
  start(): void;
  stop(): void;
  isRunning(): boolean;
  reset(): void;
  step(forcedNodeId?: string): NetworkEvent[];
  applyNodeUpdate(nodeId: string, patch: NodeUpdatePatch): NetworkEvent[];
  subscribe(listener: EventListener): () => void;
  subscribeSnapshot(listener: SnapshotListener): () => void;
  getSnapshot(): SimulatorSnapshot;
  getNodes(): NetworkNode[];
  getLatencyHistory(): LatencyDataPoint[];
  getEventLog(): NetworkEvent[];
  getActiveAlarms(): ActiveAlarm[];
  getStats(): NetworkStats;
}
