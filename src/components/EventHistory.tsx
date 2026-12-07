import React from 'react';
import { Trash2 } from 'lucide-react';
import { DetectionEvent } from '../types';

interface EventHistoryProps {
  events: DetectionEvent[];
  onClearHistory: () => void;
}

export const EventHistory: React.FC<EventHistoryProps> = ({
  events,
  onClearHistory,
}) => {
  return (
    <section
      id="historico"
      aria-label="Histórico de alertas emitidos"
      className="border border-white/[0.08] bg-[#11151B] rounded-2xl overflow-hidden"
    >
      <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-white/[0.08]">
        <div className="flex items-baseline gap-3">
          <h2 className="font-display text-base sm:text-lg font-medium tracking-tight text-slate-100">
            Registro de Alertas
          </h2>
          <span className="text-xs font-mono tabular-nums text-slate-400">
            {events.length === 1 ? '1 evento' : `${events.length} eventos`}
          </span>
        </div>

        {events.length > 0 && (
          <button
            type="button"
            onClick={onClearHistory}
            className="min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium text-slate-400 hover:text-red-300 hover:bg-red-500/10 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Limpar registro
          </button>
        )}
      </div>

      {events.length === 0 ? (
        <div className="px-5 py-10 text-center space-y-1.5">
          <p className="text-sm font-medium text-slate-300">
            Nenhum alerta registrado ainda
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Quando a câmera detectar uma pessoa ou você executar uma simulação, o horário e a mensagem emitida aparecerão aqui.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/[0.06] text-xs text-slate-400 font-medium">
                <th className="py-3 pl-5 pr-4 whitespace-nowrap">Horário</th>
                <th className="py-3 px-4 whitespace-nowrap">Presença</th>
                <th className="py-3 px-4 whitespace-nowrap">Confiança</th>
                <th className="py-3 pl-4 pr-5">Mensagem emitida</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05] text-sm">
              {events.map((event) => {
                const timeStr = new Date(event.timestamp).toLocaleTimeString(
                  'pt-BR',
                  {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  }
                );
                return (
                  <tr
                    key={event.id}
                    className="hover:bg-white/[0.02] transition-colors"
                  >
                    <td className="py-3.5 pl-5 pr-4 font-mono text-xs tabular-nums text-slate-300 whitespace-nowrap">
                      {timeStr}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-200 whitespace-nowrap">
                      {event.peopleCount === 1
                        ? '1 pessoa'
                        : `${event.peopleCount} pessoas`}
                      {event.simulated && (
                        <span className="text-slate-500"> · teste</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs tabular-nums text-sky-400 whitespace-nowrap">
                      {Math.round(event.maxConfidence * 100)}%
                    </td>
                    <td className="py-3.5 pl-4 pr-5 text-xs sm:text-sm text-slate-300 max-w-xl truncate">
                      {event.spokenMessage}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
