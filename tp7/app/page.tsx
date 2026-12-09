'use client';

import { useEffect, useState } from 'react';
import { Radio } from 'lucide-react';
import { EventLog } from '@/components/event-log';
import { LatencyChart } from '@/components/latency-chart';
import { NodeCard } from '@/components/node-card';
import { StatsOverview } from '@/components/stats-overview';
import { createKafkaSimulator } from '@/lib/kafka-simulator';
import type { SimulatorSnapshot } from '@/lib/types';

// Página principal del dashboard NOC (Client Component)
export default function HomePage() {
  // Inicia en null para que SSR y el primer render del cliente coincidan (evita Hydration Mismatch)
  const [snapshot, setSnapshot] = useState<SimulatorSnapshot | null>(null);

  // Al montar en el navegador crea el simulador, se suscribe y lo inicia; al desmontar lo detiene
  useEffect(() => {
    const simulator = createKafkaSimulator();
    setSnapshot(simulator.getSnapshot());

    const unsubscribe = simulator.subscribeSnapshot((nextSnapshot) => {
      setSnapshot(nextSnapshot);
    });

    simulator.start();

    return () => {
      unsubscribe();
      simulator.stop();
    };
  }, []);

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100">
      <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8">
        <header className="flex flex-col justify-between gap-4 rounded-xl border border-slate-800/90 bg-slate-900/75 px-5 py-4 shadow-lg shadow-black/25 sm:flex-row sm:items-center">
          <div className="space-y-1">
            <h1 className="text-xl font-bold tracking-tight text-slate-50 sm:text-2xl">
              Monitor de Red en Tiempo Real
            </h1>
            <p className="text-sm text-slate-400">
              Simulador de Eventos Kafka en Memoria · Monitoreo Automático
            </p>
          </div>

          <div
            aria-label="Estado de transmisión en vivo"
            className="inline-flex w-fit items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold tracking-wider text-emerald-300"
          >
            <span className="relative flex size-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex size-2.5 rounded-full bg-emerald-400" />
            </span>
            <Radio className="size-3.5" aria-hidden="true" />
            <span>EN VIVO</span>
          </div>
        </header>

        {snapshot === null ? (
          <section
            aria-label="Cargando panel de monitoreo"
            className="flex min-h-[420px] flex-col items-center justify-center gap-3 rounded-xl border border-slate-800/80 bg-slate-900/60 p-8 text-center"
          >
            <span className="size-6 animate-spin rounded-full border-2 border-emerald-400 border-t-transparent" />
            <p className="text-sm font-medium text-slate-300">
              Inicializando monitor de red...
            </p>
          </section>
        ) : (
          <>
            <StatsOverview stats={snapshot.stats} />

            <section aria-label="Estado de los nodos de red" className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold tracking-wide text-slate-300 uppercase">
                  Nodos de la Red
                </h2>
                <span className="font-mono text-xs text-slate-500 tabular-nums">
                  {snapshot.nodes.length} nodos supervisados
                </span>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
                {snapshot.nodes.map((node) => (
                  <NodeCard key={node.id} node={node} />
                ))}
              </div>
            </section>

            <section
              aria-label="Telemetría de latencia y registro de eventos"
              className="grid grid-cols-1 gap-6 xl:grid-cols-12"
            >
              <div className="xl:col-span-7">
                <LatencyChart
                  data={snapshot.latencyHistory}
                  nodes={snapshot.nodes}
                />
              </div>
              <div className="xl:col-span-5">
                <EventLog events={snapshot.eventLog} />
              </div>
            </section>
          </>
        )}
      </div>
    </main>
  );
}
