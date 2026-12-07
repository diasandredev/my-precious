import { useState } from 'react';
import {
    ComposedChart,
    Area,
    Line,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ResponsiveContainer,
    ReferenceLine,
} from 'recharts';
import { Card } from '../ui';
import { cn } from '../../lib/utils';

const formatFallback = (val) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val);

const CustomTooltip = ({ active, payload, label, formatCurrency, chartMode }) => {
    const fmt = formatCurrency || formatFallback;
    if (!active || !payload || !payload.length) return null;

    const point = payload[0]?.payload;
    if (!point) return null;

    return (
        <div className="bg-white/95 backdrop-blur-md p-4 border border-slate-200/80 shadow-xl rounded-2xl z-50 min-w-[230px]">
            <p className="font-bold text-slate-900 mb-3 text-sm capitalize">{point.fullMonth || label}</p>

            {chartMode === 'scenarios' ? (
                <div className="space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-4">
                        <span className="flex items-center gap-2 text-emerald-700 font-medium">
                            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                            Otimista
                        </span>
                        <span className="font-mono font-bold text-emerald-700">{fmt(point.optimisticTotal)}</span>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                        <span className="flex items-center gap-2 text-slate-900 font-semibold">
                            <span className="w-2.5 h-2.5 rounded-full bg-slate-900" />
                            Base
                        </span>
                        <span className="font-mono font-extrabold text-slate-900">{fmt(point.total)}</span>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                        <span className="flex items-center gap-2 text-amber-700 font-medium">
                            <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                            Conservador
                        </span>
                        <span className="font-mono font-bold text-amber-700">{fmt(point.conservativeTotal)}</span>
                    </div>
                </div>
            ) : (
                <div className="space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-4">
                        <span className="flex items-center gap-2 text-slate-600 font-medium">
                            <span className="w-2.5 h-2.5 rounded-full bg-slate-400" />
                            Saldo Inicial
                        </span>
                        <span className="font-mono font-bold text-slate-900">{fmt(point.initialPrincipal)}</span>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                        <span className="flex items-center gap-2 text-slate-600 font-medium">
                            <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                            Aporte Acumulado
                        </span>
                        <span className="font-mono font-bold text-slate-900">{fmt(point.accumulatedSavings)}</span>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                        <span className="flex items-center gap-2 text-slate-600 font-medium">
                            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                            Rendimento Acumulado
                        </span>
                        <span className="font-mono font-bold text-emerald-700">{fmt(point.totalYield)}</span>
                    </div>
                    <div className="border-t border-slate-100 my-2 pt-2 flex items-center justify-between gap-4">
                        <span className="text-slate-900 font-bold">Total Projetado</span>
                        <span className="font-mono font-extrabold text-slate-900 text-sm">{fmt(point.total)}</span>
                    </div>
                </div>
            )}

            {point.monthIndex > 0 && (
                <div className="border-t border-slate-100 mt-2.5 pt-2 space-y-1 text-[11px] text-slate-500">
                    <div className="flex justify-between gap-4">
                        <span>Juros neste mês:</span>
                        <span className="font-mono font-semibold text-emerald-600">+{fmt(point.monthlyYield)}</span>
                    </div>
                    <div className="flex justify-between gap-4">
                        <span>Aporte líquido:</span>
                        <span className={cn('font-mono font-semibold', point.monthlyNetSavings >= 0 ? 'text-blue-600' : 'text-rose-600')}>
                            {point.monthlyNetSavings >= 0 ? '+' : ''}{fmt(point.monthlyNetSavings)}
                        </span>
                    </div>
                </div>
            )}

            {point.monthlyEvents && point.monthlyEvents.length > 0 && (
                <div className="border-t border-slate-100 mt-2 pt-2 space-y-1 text-[11px]">
                    <span className="font-bold text-slate-500 uppercase tracking-wider text-[10px]">Eventos simulados</span>
                    {point.monthlyEvents.map((ev) => (
                        <div key={ev.id} className="flex justify-between gap-3">
                            <span className="text-slate-700 truncate">{ev.title}</span>
                            <span className={cn('font-mono font-bold shrink-0', ev.type === 'INCOME' ? 'text-emerald-600' : 'text-rose-600')}>
                                {ev.type === 'INCOME' ? '+' : '-'}{fmt(ev.amount)}
                            </span>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

export function WealthProjectionChart({
    data,
    formatCurrency,
    horizonLabel = '1 Ano',
    goalAmount = 0,
    adjustForInflation = false,
    className,
}) {
    const [chartMode, setChartMode] = useState('composition'); // 'composition' | 'scenarios'

    if (!data || data.length === 0) {
        return (
            <Card className="h-[320px] flex items-center justify-center text-slate-500 text-sm rounded-2xl border border-slate-200/80 bg-white">
                Registre pelo menos um snapshot de contas para visualizar projeções.
            </Card>
        );
    }

    return (
        <Card className={cn('p-6 bg-white border-slate-200/80 shadow-xs hover:shadow-md transition-all rounded-2xl', className)}>
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
                <div>
                    <h3 className="text-base font-bold text-slate-900">
                        Evolução Patrimonial ({horizonLabel})
                    </h3>
                    <p className="text-xs text-slate-500">
                        {chartMode === 'composition'
                            ? 'Composição do crescimento por fonte'
                            : 'Faixa de cenários: Conservador (-0,25% a.m. / +10% gastos) a Otimista (+0,25% a.m. / -10% gastos)'}
                        {adjustForInflation ? ' • Valores reais (descontada inflação)' : ''}
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                    <div className="flex bg-slate-100 p-1 rounded-xl border border-slate-200/60">
                        <button
                            type="button"
                            onClick={() => setChartMode('composition')}
                            className={cn(
                                'px-3 py-1 text-xs font-semibold rounded-lg transition-all cursor-pointer',
                                chartMode === 'composition'
                                    ? 'bg-white text-slate-900 shadow-xs'
                                    : 'text-slate-500 hover:text-slate-900'
                            )}
                        >
                            Composição
                        </button>
                        <button
                            type="button"
                            onClick={() => setChartMode('scenarios')}
                            className={cn(
                                'px-3 py-1 text-xs font-semibold rounded-lg transition-all cursor-pointer',
                                chartMode === 'scenarios'
                                    ? 'bg-white text-slate-900 shadow-xs'
                                    : 'text-slate-500 hover:text-slate-900'
                            )}
                        >
                            Cenários
                        </button>
                    </div>
                </div>
            </div>

            {/* Compact Legend */}
            <div className="flex flex-wrap items-center gap-2.5 mb-4 text-xs font-medium">
                {chartMode === 'composition' ? (
                    <>
                        <div className="flex items-center gap-1.5 bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-200/60">
                            <div className="w-2 h-2 rounded-full bg-slate-400" />
                            <span className="text-slate-600">Saldo Inicial</span>
                        </div>
                        <div className="flex items-center gap-1.5 bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-200/60">
                            <div className="w-2 h-2 rounded-full bg-blue-500" />
                            <span className="text-blue-700">Aporte Acumulado</span>
                        </div>
                        <div className="flex items-center gap-1.5 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200/60">
                            <div className="w-2 h-2 rounded-full bg-emerald-500" />
                            <span className="text-emerald-700">Rendimento Acumulado</span>
                        </div>
                    </>
                ) : (
                    <>
                        <div className="flex items-center gap-1.5 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200/60">
                            <div className="w-2 h-2 rounded-full bg-emerald-500" />
                            <span className="text-emerald-700">Otimista</span>
                        </div>
                        <div className="flex items-center gap-1.5 bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200/80">
                            <div className="w-2 h-2 rounded-full bg-slate-900" />
                            <span className="text-slate-800">Cenário Base</span>
                        </div>
                        <div className="flex items-center gap-1.5 bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-200/60">
                            <div className="w-2 h-2 rounded-full bg-amber-500" />
                            <span className="text-amber-700">Conservador</span>
                        </div>
                    </>
                )}
                {goalAmount > 0 && (
                    <div className="flex items-center gap-1.5 bg-indigo-50 px-2.5 py-1 rounded-lg border border-indigo-200/60">
                        <div className="w-3 border-t-2 border-dashed border-indigo-500" />
                        <span className="text-indigo-700">Meta ({(formatCurrency || formatFallback)(goalAmount)})</span>
                    </div>
                )}
            </div>

            <div className="h-[380px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart
                        data={data}
                        stackOffset={chartMode === 'composition' ? 'sign' : 'none'}
                        margin={{ top: 12, right: 12, left: 0, bottom: 0 }}
                    >
                        <defs>
                            <linearGradient id="colorYield" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#10b981" stopOpacity={0.75} />
                                <stop offset="95%" stopColor="#10b981" stopOpacity={0.18} />
                            </linearGradient>
                            <linearGradient id="colorSavings" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.75} />
                                <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.18} />
                            </linearGradient>
                            <linearGradient id="colorPrincipal" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#94a3b8" stopOpacity={0.7} />
                                <stop offset="95%" stopColor="#94a3b8" stopOpacity={0.18} />
                            </linearGradient>
                            <linearGradient id="colorBand" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#10b981" stopOpacity={0.18} />
                                <stop offset="100%" stopColor="#f59e0b" stopOpacity={0.12} />
                            </linearGradient>
                        </defs>

                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                        <XAxis
                            dataKey="month"
                            axisLine={false}
                            tickLine={false}
                            tick={{ fill: '#64748b', fontSize: 11 }}
                            tickMargin={10}
                            minTickGap={24}
                        />
                        <YAxis
                            axisLine={false}
                            tickLine={false}
                            tick={{ fill: '#64748b', fontSize: 11 }}
                            tickFormatter={(value) => {
                                if (Math.abs(value) >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
                                if (Math.abs(value) >= 1_000) return `${(value / 1_000).toFixed(0)}k`;
                                return `${value}`;
                            }}
                        />
                        <Tooltip
                            content={<CustomTooltip formatCurrency={formatCurrency} chartMode={chartMode} />}
                            cursor={{ stroke: '#cbd5e1', strokeDasharray: '4 4' }}
                        />

                        {goalAmount > 0 && (
                            <ReferenceLine
                                y={goalAmount}
                                stroke="#6366f1"
                                strokeDasharray="6 4"
                                strokeWidth={1.8}
                                label={{
                                    position: 'insideTopRight',
                                    value: 'Meta',
                                    fill: '#4f46e5',
                                    fontSize: 11,
                                    fontWeight: 700,
                                }}
                            />
                        )}

                        {chartMode === 'composition' && (
                            <Area
                                type="monotone"
                                dataKey="initialPrincipal"
                                name="Saldo Inicial"
                                stackId="1"
                                stroke="#94a3b8"
                                fill="url(#colorPrincipal)"
                            />
                        )}
                        {chartMode === 'composition' && (
                            <Area
                                type="monotone"
                                dataKey="accumulatedSavings"
                                name="Aporte Acumulado"
                                stackId="1"
                                stroke="#3b82f6"
                                fill="url(#colorSavings)"
                            />
                        )}
                        {chartMode === 'composition' && (
                            <Area
                                type="monotone"
                                dataKey="totalYield"
                                name="Rendimento Acumulado"
                                stackId="1"
                                stroke="#10b981"
                                fill="url(#colorYield)"
                            />
                        )}

                        {chartMode === 'scenarios' && (
                            <Area
                                type="monotone"
                                dataKey="scenarioBand"
                                name="Faixa de Cenários"
                                stroke="none"
                                fill="url(#colorBand)"
                                isAnimationActive={false}
                            />
                        )}
                        {chartMode === 'scenarios' && (
                            <Line
                                type="monotone"
                                dataKey="optimisticTotal"
                                name="Otimista"
                                stroke="#10b981"
                                strokeWidth={1.8}
                                strokeDasharray="4 4"
                                dot={false}
                            />
                        )}
                        {chartMode === 'scenarios' && (
                            <Line
                                type="monotone"
                                dataKey="total"
                                name="Cenário Base"
                                stroke="#0f172a"
                                strokeWidth={2.6}
                                dot={false}
                            />
                        )}
                        {chartMode === 'scenarios' && (
                            <Line
                                type="monotone"
                                dataKey="conservativeTotal"
                                name="Conservador"
                                stroke="#f59e0b"
                                strokeWidth={1.8}
                                strokeDasharray="4 4"
                                dot={false}
                            />
                        )}
                    </ComposedChart>
                </ResponsiveContainer>
            </div>
        </Card>
    );
}
