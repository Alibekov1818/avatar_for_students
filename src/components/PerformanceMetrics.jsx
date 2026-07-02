// ============================================================================
// PerformanceMetrics.jsx — ПРАВАЯ ПАНЕЛЬ: МЕТРИКИ ПРОИЗВОДИТЕЛЬНОСТИ
// ----------------------------------------------------------------------------
// Показывает, сколько секунд занял каждый шаг обработки последнего вопроса:
//   - MangiSoz STT   — распознавание речи (если вопрос был голосом)
//   - Oylan API      — генерация ответа языковой моделью
//   - MangiSoz TTS   — синтез речи из текста ответа
//   - Total Time     — всё вместе
// Плюс диаграмма: какой шаг занял какую долю общего времени.
//
// Метрики замеряются в useChat.jsx (объект metrics) и приходят сюда
// через контекст (performanceMetrics).
// ============================================================================
import React from 'react';
import { useChat } from '../hooks/useChat';

export const PerformanceMetrics = () => {
  const { performanceMetrics } = useChat();

  // Пока не было ни одного запроса — показываем заглушку
  if (!performanceMetrics) {
    return (
      <div className="bg-gray-800 rounded-lg p-4 shadow-lg">
        <h3 className="text-lg font-semibold text-white mb-4">Performance Metrics</h3>
        <p className="text-gray-400 text-sm">No data yet. Send a message to see metrics.</p>
      </div>
    );
  }

  // Список метрик для отображения: название, значение, цвет
  const metrics = [
    {
      label: 'MangiSoz STT',
      value: `${performanceMetrics.sttTime || '0.00'}s`,
      color: 'text-purple-400'
    },
    {
      label: 'Oylan API Response',
      value: `${performanceMetrics.oylanTime}s`,
      color: 'text-blue-400'
    },
    {
      label: 'MangiSoz TTS',
      value: `${performanceMetrics.mangiSozTime}s`,
      color: 'text-green-400'
    },
    {
      label: 'Total Time',
      value: `${performanceMetrics.totalTime}s`,
      color: 'text-orange-400'
    }
  ];

  return (
    <div className="bg-gray-800 rounded-lg p-4 shadow-lg">
      <h3 className="text-lg font-semibold text-white mb-4">Performance Metrics</h3>

      {/* Числовые значения */}
      <div className="space-y-3">
        {metrics.map((metric, index) => (
          <div key={index} className="border-b border-gray-700 pb-3 last:border-0">
            <div className="flex justify-between items-center">
              <span className="text-sm font-medium text-gray-300">{metric.label}</span>
              <span className={`text-lg font-bold ${metric.color}`}>{metric.value}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Диаграмма: ширина полосы = доля шага в общем времени */}
      <div className="mt-4 pt-4 border-t border-gray-700">
        <p className="text-base font-semibold text-gray-300 mb-2">Processing Breakdown</p>
        <div className="space-y-2">
          {/* Полоса STT показывается только если вопрос был голосом */}
          {performanceMetrics.sttTime > 0 && (
            <div className="flex items-center gap-2">
              <div className="text-sm font-medium text-gray-300 w-24">STT</div>
              <div className="flex-1 h-4 bg-gray-700 rounded overflow-hidden">
                <div
                  className="h-full bg-purple-500"
                  style={{
                    width: `${(parseFloat(performanceMetrics.sttTime) / parseFloat(performanceMetrics.totalTime)) * 100}%`
                  }}
                ></div>
              </div>
              <div className="text-sm font-semibold text-gray-300 w-12 text-right">
                {((parseFloat(performanceMetrics.sttTime) / parseFloat(performanceMetrics.totalTime)) * 100).toFixed(0)}%
              </div>
            </div>
          )}

          {/* Доля времени Oylan LLM */}
          <div className="flex items-center gap-2">
            <div className="text-sm font-medium text-gray-300 w-24">Oylan</div>
            <div className="flex-1 h-4 bg-gray-700 rounded overflow-hidden">
              <div
                className="h-full bg-blue-500"
                style={{
                  width: `${(parseFloat(performanceMetrics.oylanTime) / parseFloat(performanceMetrics.totalTime)) * 100}%`
                }}
              ></div>
            </div>
            <div className="text-sm font-semibold text-gray-300 w-12 text-right">
              {((parseFloat(performanceMetrics.oylanTime) / parseFloat(performanceMetrics.totalTime)) * 100).toFixed(0)}%
            </div>
          </div>

          {/* Доля времени TTS */}
          <div className="flex items-center gap-2">
            <div className="text-sm font-medium text-gray-300 w-24">TTS</div>
            <div className="flex-1 h-4 bg-gray-700 rounded overflow-hidden">
              <div
                className="h-full bg-green-500"
                style={{
                  width: `${(parseFloat(performanceMetrics.mangiSozTime) / parseFloat(performanceMetrics.totalTime)) * 100}%`
                }}
              ></div>
            </div>
            <div className="text-sm font-semibold text-gray-300 w-12 text-right">
              {((parseFloat(performanceMetrics.mangiSozTime) / parseFloat(performanceMetrics.totalTime)) * 100).toFixed(0)}%
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
