import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  EVENT_LOG_LIMIT,
  INITIAL_NODES,
  LATENCY_HISTORY_LIMIT,
  MAX_INTERVAL_MS,
  MAX_LATENCY_MS,
  MIN_INTERVAL_MS,
  MIN_LATENCY_MS,
  WARNING_LATENCY_THRESHOLD_MS,
  INFO_CONNECTIONS_THRESHOLD,
  createKafkaSimulator,
} from '../lib/kafka-simulator.ts';
import type {
  AlarmEventData,
  ConnectionChangeData,
  LatencyUpdateData,
  NetworkEvent,
  NodeStatus,
  NodeStatusChangeData,
  SimulatorSnapshot,
} from '../lib/types.ts';

// Generador pseudoaleatorio determinista (Mulberry32) para que los tests sean 100% reproducibles
function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Reloj determinista que avanza un incremento fijo en cada lectura
function createSteppingClock(startMs = 1_700_000_000_000, incrementMs = 1_000): () => number {
  let current = startMs;
  return () => {
    const value = current;
    current += incrementMs;
    return value;
  };
}

// Suite de pruebas de caja negra del simulador Kafka (se ejecuta con `npm test`)
describe('Kafka Network Simulator — Black-Box Acceptance Tests', () => {
  it('exposes required configuration constants and 5 initial nodes with valid invariants', () => {
    assert.equal(LATENCY_HISTORY_LIMIT, 20);
    assert.equal(EVENT_LOG_LIMIT, 50);
    assert.equal(MIN_INTERVAL_MS, 1000);
    assert.equal(MAX_INTERVAL_MS, 3000);
    assert.equal(MIN_LATENCY_MS, 50);
    assert.equal(MAX_LATENCY_MS, 500);
    assert.equal(WARNING_LATENCY_THRESHOLD_MS, 300);
    assert.equal(INFO_CONNECTIONS_THRESHOLD, 50);

    const expectedNodes = [
      { id: 'node-1', name: 'Node-US-East' },
      { id: 'node-2', name: 'Node-EU-West' },
      { id: 'node-3', name: 'Node-Asia-Pacific' },
      { id: 'node-4', name: 'Node-SA-Brazil' },
      { id: 'node-5', name: 'Node-AU-Sydney' },
    ];

    assert.equal(INITIAL_NODES.length, 5);
    assert.deepEqual(
      INITIAL_NODES.map((n) => ({ id: n.id, name: n.name })),
      expectedNodes,
    );

    const sim = createKafkaSimulator({
      random: createSeededRandom(42),
      now: createSteppingClock(),
    });

    assert.equal(sim.isRunning(), false);

    const nodes = sim.getNodes();
    assert.equal(nodes.length, 5);

    const validStatuses = new Set<NodeStatus>(['online', 'degraded', 'offline']);
    const validTrends = new Set(['improving', 'worsening', 'stable']);

    for (let i = 0; i < expectedNodes.length; i += 1) {
      const node = nodes[i];
      assert.equal(node.id, expectedNodes[i].id);
      assert.equal(node.name, expectedNodes[i].name);
      assert.ok(validStatuses.has(node.status), `Invalid status: ${node.status}`);
      assert.equal(Number.isInteger(node.latency), true);
      assert.ok(node.latency >= 50 && node.latency <= 500, `Latency out of [50, 500]: ${node.latency}`);
      assert.equal(Number.isInteger(node.activeConnections), true);
      assert.ok(node.activeConnections >= 0, `Negative connections: ${node.activeConnections}`);
      assert.ok(Number.isFinite(node.lastUpdated) && node.lastUpdated > 0);
      assert.ok(validTrends.has(node.trend), `Invalid trend: ${node.trend}`);
    }

    const stats = sim.getStats();
    assert.equal(stats.totalNodes, 5);
    assert.equal(stats.activeNodes, nodes.filter((n) => n.status !== 'offline').length);
    assert.equal(stats.activeAlarmsCount, 0);
    assert.equal(
      stats.totalConnections,
      nodes.reduce((sum, n) => sum + n.activeConnections, 0),
    );
    assert.equal(
      stats.averageLatency,
      Math.round(nodes.reduce((sum, n) => sum + n.latency, 0) / 5),
    );

    const snapshot = sim.getSnapshot();
    assert.equal(snapshot.nodes.length, 5);
    assert.equal(snapshot.latencyHistory.length, 1);
    assert.equal(snapshot.eventLog.length, 0);
    assert.equal(snapshot.activeAlarms.length, 0);

    const unseededSim = createKafkaSimulator({ seedInitialHistory: false });
    assert.equal(unseededSim.getLatencyHistory().length, 0);
  });

  it('produces realistic state transitions across online, degraded, and offline while clamping latency to [50, 500]', () => {
    const sim = createKafkaSimulator({
      random: createSeededRandom(1337),
      now: createSteppingClock(),
    });

    const observedStates = new Set<NodeStatus>();
    const observedTransitions = new Set<string>();

    for (const node of sim.getNodes()) {
      observedStates.add(node.status);
    }

    const maxSteps = 20_000;
    for (let tick = 0; tick < maxSteps; tick += 1) {
      const events = sim.step();

      for (const evt of events) {
        if (evt.type === 'NODE_STATUS_CHANGE') {
          const data = evt.data as NodeStatusChangeData;
          observedStates.add(data.previousStatus);
          observedStates.add(data.newStatus);
          observedTransitions.add(`${data.previousStatus}->${data.newStatus}`);

          // Realistic state machine: no direct online -> offline jumps in normal step()
          assert.notEqual(
            `${data.previousStatus}->${data.newStatus}`,
            'online->offline',
            'Direct online -> offline jump should not occur in normal step() ticks',
          );
        }
      }

      for (const node of sim.getNodes()) {
        assert.equal(Number.isInteger(node.latency), true);
        assert.ok(
          node.latency >= 50 && node.latency <= 500,
          `Latency ${node.latency} on ${node.id} exceeded [50, 500] at tick ${tick}`,
        );
        assert.equal(Number.isInteger(node.activeConnections), true);
        assert.ok(node.activeConnections >= 0);
      }

      if (
        observedStates.has('online') &&
        observedStates.has('degraded') &&
        observedStates.has('offline') &&
        observedTransitions.has('online->degraded') &&
        observedTransitions.has('degraded->offline') &&
        observedTransitions.has('offline->degraded') &&
        observedTransitions.has('degraded->online') &&
        tick >= 300
      ) {
        break;
      }
    }

    assert.ok(observedStates.has('online'), 'Expected to observe online state');
    assert.ok(observedStates.has('degraded'), 'Expected to observe degraded state');
    assert.ok(observedStates.has('offline'), 'Expected to observe offline state');
    assert.ok(observedTransitions.has('online->degraded'), 'Expected online->degraded transition');
    assert.ok(observedTransitions.has('degraded->offline'), 'Expected degraded->offline transition');
    assert.ok(observedTransitions.has('offline->degraded'), 'Expected offline->degraded transition');
    assert.ok(observedTransitions.has('degraded->online'), 'Expected degraded->online transition');
  });

  it('generates all 4 event types with required fields and Kafka metadata', () => {
    const sim = createKafkaSimulator({
      random: createSeededRandom(2025),
      now: createSteppingClock(),
    });

    const collected: NetworkEvent[] = [];
    sim.subscribe((event) => {
      collected.push(event);
    });

    // Run normal steps and deterministic threshold updates so all 4 event types are guaranteed
    for (let i = 0; i < 40; i += 1) {
      sim.step();
    }
    sim.applyNodeUpdate('node-1', { status: 'degraded', latency: 350, activeConnections: 30 });
    sim.applyNodeUpdate('node-1', { status: 'offline', latency: 420, activeConnections: 0 });
    sim.applyNodeUpdate('node-1', { status: 'online', latency: 110, activeConnections: 120 });

    const seenTypes = new Set(collected.map((e) => e.type));
    assert.ok(seenTypes.has('NODE_STATUS_CHANGE'), 'Missing NODE_STATUS_CHANGE event');
    assert.ok(seenTypes.has('LATENCY_UPDATE'), 'Missing LATENCY_UPDATE event');
    assert.ok(seenTypes.has('CONNECTION_CHANGE'), 'Missing CONNECTION_CHANGE event');
    assert.ok(seenTypes.has('ALARM'), 'Missing ALARM event');

    const seenIds = new Set<string>();
    const nodePartitions = new Map<string, number>();

    for (const evt of collected) {
      assert.equal(typeof evt.id, 'string');
      assert.ok(evt.id.length > 0);
      assert.equal(seenIds.has(evt.id), false, `Duplicate event id: ${evt.id}`);
      seenIds.add(evt.id);

      assert.equal(typeof evt.timestamp, 'number');
      assert.ok(Number.isFinite(evt.timestamp) && evt.timestamp > 0);
      assert.match(evt.nodeId, /^node-[1-5]$/);
      assert.equal(typeof evt.nodeName, 'string');
      assert.ok(evt.nodeName.startsWith('Node-'));
      assert.equal(typeof evt.description, 'string');
      assert.ok(evt.description.trim().length > 0);

      assert.ok(evt.metadata !== null && typeof evt.metadata === 'object');
      assert.equal(
        evt.metadata.topic,
        evt.type === 'ALARM' ? 'network-alarms' : 'network-telemetry',
      );
      assert.equal(Number.isInteger(evt.metadata.partition), true);
      assert.ok(evt.metadata.partition >= 0 && evt.metadata.partition <= 4);

      const prevPartition = nodePartitions.get(evt.nodeId);
      if (prevPartition === undefined) {
        nodePartitions.set(evt.nodeId, evt.metadata.partition);
      } else {
        assert.equal(evt.metadata.partition, prevPartition, 'Partition must be deterministic per node');
      }

      assert.equal(Number.isInteger(evt.metadata.offset), true);
      assert.ok(evt.metadata.offset >= 0);
      assert.equal(evt.metadata.producerId, 'kafka-network-producer');
      assert.equal(typeof evt.metadata.correlationId, 'string');
      assert.ok(evt.metadata.correlationId.length > 0);

      if (evt.type === 'NODE_STATUS_CHANGE') {
        const data = evt.data as NodeStatusChangeData;
        assert.ok(data.previousStatus);
        assert.ok(data.newStatus);
        assert.equal(typeof data.reason, 'string');
        assert.ok(data.reason.length > 0);
      } else if (evt.type === 'LATENCY_UPDATE') {
        const data = evt.data as LatencyUpdateData;
        assert.equal(typeof data.previousLatency, 'number');
        assert.equal(typeof data.newLatency, 'number');
        assert.equal(data.delta, data.newLatency - data.previousLatency);
        assert.ok(['improving', 'worsening', 'stable'].includes(data.trend));
      } else if (evt.type === 'CONNECTION_CHANGE') {
        const data = evt.data as ConnectionChangeData;
        assert.equal(typeof data.previousConnections, 'number');
        assert.equal(typeof data.newConnections, 'number');
        assert.equal(data.delta, data.newConnections - data.previousConnections);
      } else if (evt.type === 'ALARM') {
        const data = evt.data as AlarmEventData;
        assert.ok(['critical', 'warning', 'info'].includes(data.severity));
        assert.ok(['status', 'latency', 'connections'].includes(data.metric));
        assert.equal(typeof data.title, 'string');
        assert.ok(data.title.length > 0);
        assert.equal(typeof data.message, 'string');
        assert.ok(data.message.length > 0);
        assert.notEqual(data.threshold, undefined);
        assert.notEqual(data.currentValue, undefined);
      }
    }
  });

  it('supports multiple subscribers, idempotent unsubscribe, snapshot subscribers, and isolates throwing callbacks', () => {
    const sim = createKafkaSimulator({
      random: createSeededRandom(99),
      now: createSteppingClock(),
    });

    const sub1Events: NetworkEvent[] = [];
    const sub3Events: NetworkEvent[] = [];
    const snapshots: SimulatorSnapshot[] = [];

    const unsub1 = sim.subscribe((evt) => {
      sub1Events.push(evt);
    });

    // Faulty subscriber in the middle must not break delivery to sub3
    const unsubFaulty = sim.subscribe(() => {
      throw new Error('Simulated subscriber exception');
    });

    const unsub3 = sim.subscribe((evt) => {
      sub3Events.push(evt);
    });

    const unsubSnapshot = sim.subscribeSnapshot((snap) => {
      snapshots.push(snap);
    });

    for (let i = 0; i < 5; i += 1) {
      sim.step();
    }
    sim.applyNodeUpdate('node-2', { latency: 320 });

    assert.ok(sub1Events.length > 0);
    assert.deepEqual(sub1Events, sub3Events);
    assert.equal(snapshots.length, 6);

    const countBeforeUnsub = sub1Events.length;

    // Unsubscribe sub1 (twice to confirm idempotency) and faulty subscriber
    unsub1();
    unsub1();
    unsubFaulty();
    unsubSnapshot();
    unsubSnapshot();

    for (let i = 0; i < 5; i += 1) {
      sim.step();
    }

    assert.equal(sub1Events.length, countBeforeUnsub, 'Unsubscribed listener must not receive new events');
    assert.ok(sub3Events.length > countBeforeUnsub, 'Active listener must keep receiving events');
    assert.equal(snapshots.length, 6, 'Unsubscribed snapshot listener must not receive new snapshots');

    unsub3();
  });

  it('delivers events in strict chronological order with monotonically non-decreasing timestamps and strictly increasing offsets', () => {
    // Clock attempts to regress on one tick to verify simulator enforces monotonic timestamps
    const timestamps = [1000, 1000, 1050, 900, 1100, 1100, 1200];
    let idx = 0;
    const sim = createKafkaSimulator({
      random: createSeededRandom(77),
      now: () => {
        const value = timestamps[Math.min(idx, timestamps.length - 1)] + Math.max(0, idx - timestamps.length + 1) * 50;
        idx += 1;
        return value;
      },
    });

    const delivered: NetworkEvent[] = [];
    sim.subscribe((evt) => {
      delivered.push(evt);
    });

    for (let i = 0; i < 30; i += 1) {
      sim.step();
    }
    sim.applyNodeUpdate('node-1', { status: 'offline', latency: 410, activeConnections: 0 });

    assert.ok(delivered.length >= 30);

    for (let i = 1; i < delivered.length; i += 1) {
      const prev = delivered[i - 1];
      const curr = delivered[i];
      assert.ok(
        curr.timestamp >= prev.timestamp,
        `Timestamps out of order: ${prev.timestamp} -> ${curr.timestamp}`,
      );
      assert.ok(
        curr.metadata.offset > prev.metadata.offset,
        `Offsets not strictly increasing: ${prev.metadata.offset} -> ${curr.metadata.offset}`,
      );
    }
  });

  it('evaluates alarm rules independently for latency > 300, offline status, and connections < 50 and resolves them accurately', () => {
    const sim = createKafkaSimulator({
      random: createSeededRandom(555),
      now: createSteppingClock(),
    });

    // Normalize all nodes to healthy baselines first
    for (const n of sim.getNodes()) {
      sim.applyNodeUpdate(n.id, { status: 'online', latency: 100, activeConnections: 120 });
    }
    assert.equal(sim.getStats().activeAlarmsCount, 0);

    // 1. Latency threshold: 300 does NOT alarm, 301 triggers warning, <= 300 resolves
    const boundaryLatencyEvents = sim.applyNodeUpdate('node-1', { latency: 300 });
    assert.equal(boundaryLatencyEvents.some((e) => e.type === 'ALARM'), false);
    assert.equal(sim.getStats().activeAlarmsCount, 0);

    const warnEvents = sim.applyNodeUpdate('node-1', { latency: 301 });
    const warnAlarm = warnEvents.find((e) => e.type === 'ALARM');
    assert.ok(warnAlarm, 'Expected warning ALARM at latency 301');
    assert.equal((warnAlarm.data as AlarmEventData).severity, 'warning');
    assert.equal((warnAlarm.data as AlarmEventData).metric, 'latency');
    assert.equal(warnAlarm.metadata.topic, 'network-alarms');
    assert.equal(sim.getStats().activeAlarmsCount, 1);

    // Further spike above 300 should keep activeAlarmsCount at 1 without duplicating active alarm
    sim.applyNodeUpdate('node-1', { latency: 360 });
    assert.equal(sim.getStats().activeAlarmsCount, 1);

    // Dropping back to <= 300 resolves the active alarm
    sim.applyNodeUpdate('node-1', { latency: 300 });
    assert.equal(sim.getStats().activeAlarmsCount, 0);

    // 2. Status threshold: degraded does NOT alarm, offline triggers critical, recovery resolves
    const degradedEvents = sim.applyNodeUpdate('node-2', { status: 'degraded' });
    assert.equal(degradedEvents.some((e) => e.type === 'ALARM'), false);
    assert.equal(sim.getStats().activeAlarmsCount, 0);

    const critEvents = sim.applyNodeUpdate('node-2', { status: 'offline' });
    const critAlarm = critEvents.find((e) => e.type === 'ALARM');
    assert.ok(critAlarm, 'Expected critical ALARM when node goes offline');
    assert.equal((critAlarm.data as AlarmEventData).severity, 'critical');
    assert.equal((critAlarm.data as AlarmEventData).metric, 'status');
    assert.equal(sim.getStats().activeAlarmsCount, 1);

    sim.applyNodeUpdate('node-2', { status: 'degraded' });
    assert.equal(sim.getStats().activeAlarmsCount, 0);

    // 3. Connections threshold: 50 does NOT alarm, 49 triggers info, >= 50 resolves
    const boundaryConnEvents = sim.applyNodeUpdate('node-3', { activeConnections: 50 });
    assert.equal(boundaryConnEvents.some((e) => e.type === 'ALARM'), false);
    assert.equal(sim.getStats().activeAlarmsCount, 0);

    const infoEvents = sim.applyNodeUpdate('node-3', { activeConnections: 49 });
    const infoAlarm = infoEvents.find((e) => e.type === 'ALARM');
    assert.ok(infoAlarm, 'Expected info ALARM at activeConnections 49');
    assert.equal((infoAlarm.data as AlarmEventData).severity, 'info');
    assert.equal((infoAlarm.data as AlarmEventData).metric, 'connections');
    assert.equal(sim.getStats().activeAlarmsCount, 1);

    sim.applyNodeUpdate('node-3', { activeConnections: 50 });
    assert.equal(sim.getStats().activeAlarmsCount, 0);

    // 4. Independent multi-metric evaluation on a single node
    const multiEvents = sim.applyNodeUpdate('node-4', {
      status: 'offline',
      latency: 450,
      activeConnections: 0,
    });
    const multiAlarms = multiEvents.filter((e) => e.type === 'ALARM');
    assert.equal(multiAlarms.length, 3);

    const severities = new Set(multiAlarms.map((e) => (e.data as AlarmEventData).severity));
    const metrics = new Set(multiAlarms.map((e) => (e.data as AlarmEventData).metric));
    assert.deepEqual(severities, new Set(['critical', 'warning', 'info']));
    assert.deepEqual(metrics, new Set(['status', 'latency', 'connections']));
    assert.equal(sim.getStats().activeAlarmsCount, 3);

    // Resolve each metric independently and verify the other alarms persist
    sim.applyNodeUpdate('node-4', { status: 'degraded' });
    assert.equal(sim.getStats().activeAlarmsCount, 2);
    assert.deepEqual(
      new Set(sim.getActiveAlarms().map((a) => a.metric)),
      new Set(['latency', 'connections']),
    );

    sim.applyNodeUpdate('node-4', { latency: 200 });
    assert.equal(sim.getStats().activeAlarmsCount, 1);
    assert.equal(sim.getActiveAlarms()[0].metric, 'connections');

    sim.applyNodeUpdate('node-4', { activeConnections: 75 });
    assert.equal(sim.getStats().activeAlarmsCount, 0);

    // 5. Clamping checks on applyNodeUpdate
    sim.applyNodeUpdate('node-5', { latency: 999, activeConnections: -10 });
    const node5High = sim.getNodes().find((n) => n.id === 'node-5')!;
    assert.equal(node5High.latency, 500);
    assert.equal(node5High.activeConnections, 0);

    sim.applyNodeUpdate('node-5', { latency: 10 });
    const node5Low = sim.getNodes().find((n) => n.id === 'node-5')!;
    assert.equal(node5Low.latency, 50);
  });

  it('caps latencyHistory at 20 points and eventLog at 50 entries while preserving the newest records in chronological order', () => {
    const sim = createKafkaSimulator({
      random: createSeededRandom(31415),
      now: createSteppingClock(1_700_000_000_000, 1_000),
    });

    const allDelivered: NetworkEvent[] = [];
    sim.subscribe((evt) => {
      allDelivered.push(evt);
    });

    for (let i = 0; i < 80; i += 1) {
      sim.step();
    }

    const history = sim.getLatencyHistory();
    assert.equal(history.length, LATENCY_HISTORY_LIMIT);
    assert.equal(history.length, 20);

    for (let i = 0; i < history.length; i += 1) {
      const point = history[i];
      assert.match(point.timeLabel, /^\d{2}:\d{2}:\d{2}$/);
      for (const nodeId of ['node-1', 'node-2', 'node-3', 'node-4', 'node-5'] as const) {
        assert.ok(point[nodeId] >= 50 && point[nodeId] <= 500);
      }
      if (i > 0) {
        assert.ok(history[i].timestamp >= history[i - 1].timestamp);
      }
    }

    const eventLog = sim.getEventLog();
    assert.equal(eventLog.length, EVENT_LOG_LIMIT);
    assert.equal(eventLog.length, 50);

    assert.ok(allDelivered.length > 50, 'Expected more than 50 total events over 80 steps');
    const expectedTail = allDelivered.slice(-50);
    assert.deepEqual(
      eventLog.map((e) => e.id),
      expectedTail.map((e) => e.id),
      'eventLog must preserve the newest 50 events in chronological order',
    );
  });

  it('manages start/stop timer lifecycle idempotently and emits events on interval', async () => {
    const defaultSim = createKafkaSimulator({
      random: createSeededRandom(7),
      now: createSteppingClock(),
    });
    assert.equal(defaultSim.isRunning(), false);
    defaultSim.start();
    assert.equal(defaultSim.isRunning(), true);
    // Idempotent start
    defaultSim.start();
    assert.equal(defaultSim.isRunning(), true);
    defaultSim.stop();
    assert.equal(defaultSim.isRunning(), false);
    // Idempotent stop
    defaultSim.stop();
    assert.equal(defaultSim.isRunning(), false);

    // Fast custom interval to verify real async setTimeout scheduling & clean cancellation
    const fastSim = createKafkaSimulator({
      random: createSeededRandom(11),
      minIntervalMs: 20,
      maxIntervalMs: 40,
    });

    const timedEvents: NetworkEvent[] = [];
    const unsub = fastSim.subscribe((evt) => {
      timedEvents.push(evt);
    });

    fastSim.start();
    assert.equal(fastSim.isRunning(), true);

    await new Promise((resolve) => setTimeout(resolve, 180));
    fastSim.stop();
    assert.equal(fastSim.isRunning(), false);

    const countAtStop = timedEvents.length;
    assert.ok(countAtStop >= 2, `Expected >= 2 timed events, got ${countAtStop}`);

    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.equal(timedEvents.length, countAtStop, 'No events should emit after stop()');

    unsub();

    // Verify reset restores clean state
    fastSim.reset();
    assert.equal(fastSim.isRunning(), false);
    assert.equal(fastSim.getEventLog().length, 0);
    assert.equal(fastSim.getActiveAlarms().length, 0);
    assert.equal(fastSim.getLatencyHistory().length, 1);
    assert.equal(fastSim.getNodes().length, 5);
  });
});
