import { useState, useMemo } from 'react';
import { Helmet } from 'react-helmet-async';
import {
    SlidersHorizontal,
    Target,
    Sparkles,
    RotateCcw,
    Plus,
    X,
    ChevronDown,
    ChevronUp,
    Flame,
    TrendingUp,
    Wallet,
    ShieldCheck,
} from 'lucide-react';
import { useData } from '../../contexts/DataContext';
import { Input, Label, Button, Card } from '../ui';
import { cn } from '../../lib/utils';
import { buildFinancialProjection, DEFAULT_CLASS_RATES } from '../../lib/projectionEngine';
import { WealthProjectionChart } from './WealthProjectionChart';
import { PageHeader } from '../layout/PageHeader';

const HORIZONS = [
    { months: 12, label: '1A', fullLabel: '1 Ano' },
    { months: 24, label: '2A', fullLabel: '2 Anos' },
    { months: 60, label: '5A', fullLabel: '5 Anos' },
    { months: 120, label: '10A', fullLabel: '10 Anos' },
];

export function ProjectionsTab() {
    const { data, formatCurrency } = useData();

    // Horizon & Inflation
    const [horizonMonths, setHorizonMonths] = useState(12);
    const [adjustForInflation, setAdjustForInflation] = useState(false);
    const [annualInflationStr, setAnnualInflationStr] = useState('4.5');

    // Return rates (By Asset Class vs Flat Rate)
    const [rateMode, setRateMode] = useState('by-class'); // 'by-class' | 'flat'
    const [flatRateStr, setFlatRateStr] = useState('1.00');
    const [classRatesStr, setClassRatesStr] = useState({
        Bank: String(DEFAULT_CLASS_RATES.Bank),
        Investment: String(DEFAULT_CLASS_RATES.Investment),
        Crypto: String(DEFAULT_CLASS_RATES.Crypto),
        Other: String(DEFAULT_CLASS_RATES.Other),
    });

    // What-If Levers
    const [variableAdjustmentPct, setVariableAdjustmentPct] = useState(0);
    const [extraMonthlyContribution, setExtraMonthlyContribution] = useState(0);
    const [goalAmountStr, setGoalAmountStr] = useState('');

    // Simulated One-Off Events
    const [simulatedEvents, setSimulatedEvents] = useState([]);
    const [newEventTitle, setNewEventTitle] = useState('');
    const [newEventAmount, setNewEventAmount] = useState('');
    const [newEventMonth, setNewEventMonth] = useState('6');
    const [newEventType, setNewEventType] = useState('EXPENSE');

    // Collapsible Month-by-Month Table
    const [isTableOpen, setIsTableOpen] = useState(false);

    const parseRate = (raw) => Math.max(0, Math.min(50, parseFloat(String(raw).replace(',', '.')) || 0));

    const classRates = useMemo(
        () => ({
            Bank: parseRate(classRatesStr.Bank),
            Investment: parseRate(classRatesStr.Investment),
            Crypto: parseRate(classRatesStr.Crypto),
            Other: parseRate(classRatesStr.Other),
        }),
        [classRatesStr]
    );

    const flatRate = parseRate(flatRateStr);
    const annualInflation = parseRate(annualInflationStr);
    const goalAmount = Math.max(0, parseFloat(String(goalAmountStr).replace(/[^\d.,]/g, '').replace(',', '.')) || 0);

    const horizonMeta = HORIZONS.find((h) => h.months === horizonMonths) || HORIZONS[0];

    const projection = useMemo(() => {
        return buildFinancialProjection({
            snapshots: data.snapshots,
            accounts: data.accounts,
            recurringTransactions: data.recurringTransactions,
            transactions: data.transactions,
            horizonMonths,
            rateMode,
            flatRate,
            classRates,
            variableAdjustmentPct,
            extraMonthlyContribution,
            adjustForInflation,
            annualInflation,
            simulatedEvents,
            goalAmount,
        });
    }, [
        data.snapshots,
        data.accounts,
        data.recurringTransactions,
        data.transactions,
        horizonMonths,
        rateMode,
        flatRate,
        classRates,
        variableAdjustmentPct,
        extraMonthlyContribution,
        adjustForInflation,
        annualInflation,
        simulatedEvents,
        goalAmount,
    ]);

    const isDirty =
        variableAdjustmentPct !== 0 ||
        extraMonthlyContribution !== 0 ||
        simulatedEvents.length > 0 ||
        adjustForInflation;

    const handleResetSimulation = () => {
        setVariableAdjustmentPct(0);
        setExtraMonthlyContribution(0);
        setSimulatedEvents([]);
        setAdjustForInflation(false);
        setAnnualInflationStr('4.5');
        setRateMode('by-class');
        setFlatRateStr('1.00');
        setClassRatesStr({
            Bank: String(DEFAULT_CLASS_RATES.Bank),
            Investment: String(DEFAULT_CLASS_RATES.Investment),
            Crypto: String(DEFAULT_CLASS_RATES.Crypto),
            Other: String(DEFAULT_CLASS_RATES.Other),
        });
    };

    const handleAddEvent = (e) => {
        e.preventDefault();
        const amount = parseFloat(String(newEventAmount).replace(',', '.'));
        const monthOffset = parseInt(newEventMonth, 10);
        if (!newEventTitle.trim() || !Number.isFinite(amount) || amount <= 0) return;
        if (!Number.isFinite(monthOffset) || monthOffset < 1 || monthOffset > horizonMonths) return;

        setSimulatedEvents((prev) => [
            ...prev,
            {
                id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                title: newEventTitle.trim(),
                amount,
                monthOffset,
                type: newEventType,
            },
        ]);
        setNewEventTitle('');
        setNewEventAmount('');
    };

    const handleRemoveEvent = (id) => {
        setSimulatedEvents((prev) => prev.filter((ev) => ev.id !== id));
    };

    const growthPct =
        projection && projection.initialTotal > 0
            ? ((projection.endTotal - projection.initialTotal) / projection.initialTotal) * 100
            : 0;

    return (
        <div className="space-y-6 pb-12">
            <Helmet>
                <title>Projeções Financeiras - Precious</title>
                <meta name="description" content="Simule cenários de crescimento patrimonial, juros compostos, inflação e metas financeiras." />
            </Helmet>

            <PageHeader
                title="Projeções Financeiras"
                description="Simulador inteligente com rendimento por classe de ativo, cenários, inflação e metas."
            >
                {/* Horizon Selector */}
                <div className="flex bg-white p-1 rounded-xl border border-slate-200/80 shadow-xs">
                    {HORIZONS.map((h) => (
                        <button
                            key={h.months}
                            type="button"
                            onClick={() => setHorizonMonths(h.months)}
                            className={cn(
                                'px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer',
                                horizonMonths === h.months
                                    ? 'bg-slate-900 text-white shadow-xs'
                                    : 'text-slate-500 hover:text-slate-900'
                            )}
                        >
                            {h.label}
                        </button>
                    ))}
                </div>

                {/* Nominal vs Real (Inflation) Toggle */}
                <button
                    type="button"
                    onClick={() => setAdjustForInflation((v) => !v)}
                    className={cn(
                        'flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer shadow-xs',
                        adjustForInflation
                            ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    )}
                    title="Descontar inflação anual para visualizar em poder de compra de hoje"
                >
                    <ShieldCheck size={14} />
                    <span>{adjustForInflation ? `Real (-${annualInflation}% IPCA)` : 'Nominal'}</span>
                </button>
            </PageHeader>

            {/* Empty State when no snapshots exist */}
            {!projection ? (
                <Card className="p-10 text-center rounded-2xl border border-slate-200/80 bg-white">
                    <p className="text-sm font-semibold text-slate-800">Nenhum snapshot de patrimônio encontrado</p>
                    <p className="text-xs text-slate-500 mt-1">
                        Vá na aba <strong>Contas</strong> e clique em <strong>Atualizar Saldos</strong> para criar seu ponto de partida.
                    </p>
                </Card>
            ) : (
                <>
                    {/* 4 Strategic KPI Cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        {/* 1. Projected Net Worth */}
                        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs hover:shadow-md transition-all">
                            <div className="flex items-center justify-between mb-1">
                                <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                                    Patrimônio em {horizonMeta.fullLabel}
                                </p>
                                <TrendingUp size={15} className="text-slate-400" />
                            </div>
                            <p className="text-2xl font-extrabold font-mono text-slate-900 tracking-tight">
                                {formatCurrency(projection.endTotal)}
                            </p>
                            <div className="flex items-center justify-between text-xs mt-1.5">
                                <span className="text-slate-500 font-mono">
                                    Atual: {formatCurrency(projection.initialTotal)}
                                </span>
                                <span className={cn('font-bold', growthPct >= 0 ? 'text-emerald-600' : 'text-rose-600')}>
                                    {growthPct >= 0 ? '+' : ''}{growthPct.toFixed(1)}%
                                </span>
                            </div>
                        </div>

                        {/* 2. Passive Income & Cost of Living Coverage */}
                        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs hover:shadow-md transition-all">
                            <div className="flex items-center justify-between mb-1">
                                <p className="text-[11px] font-bold text-emerald-600 uppercase tracking-wider">
                                    Renda Passiva Final
                                </p>
                                <Flame size={15} className="text-emerald-500" />
                            </div>
                            <p className="text-2xl font-extrabold font-mono text-emerald-600 tracking-tight">
                                {formatCurrency(projection.endPassiveIncome)}
                                <span className="text-xs font-sans font-semibold text-slate-400">/mês</span>
                            </p>
                            <p className="text-xs text-slate-500 mt-1.5">
                                Cobre <strong className="text-emerald-700">{Math.min(999, projection.passiveCoveragePct).toFixed(0)}%</strong> do custo de vida mensal
                            </p>
                        </div>

                        {/* 3. Active Savings */}
                        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs hover:shadow-md transition-all">
                            <div className="flex items-center justify-between mb-1">
                                <p className="text-[11px] font-bold text-blue-600 uppercase tracking-wider">
                                    Poupança Ativa
                                </p>
                                <Wallet size={15} className="text-blue-500" />
                            </div>
                            <p className={cn(
                                'text-2xl font-extrabold font-mono tracking-tight',
                                projection.endAccumulatedSavings >= 0 ? 'text-blue-600' : 'text-rose-600'
                            )}>
                                {projection.endAccumulatedSavings >= 0 ? '+' : ''}{formatCurrency(projection.endAccumulatedSavings)}
                            </p>
                            <p className="text-xs text-slate-500 mt-1.5 font-mono">
                                Média {formatCurrency(projection.endAccumulatedSavings / horizonMonths)} / mês
                            </p>
                        </div>

                        {/* 4. Goal Tracker OR Total Compound Yield */}
                        {projection.goalInfo ? (
                            <div className="bg-white p-5 rounded-2xl border border-indigo-200/80 shadow-xs hover:shadow-md transition-all">
                                <div className="flex items-center justify-between mb-1">
                                    <p className="text-[11px] font-bold text-indigo-600 uppercase tracking-wider">
                                        Meta Patrimonial
                                    </p>
                                    <Target size={15} className="text-indigo-500" />
                                </div>
                                {projection.goalInfo.alreadyReached ? (
                                    <p className="text-lg font-extrabold text-emerald-600">Meta já atingida!</p>
                                ) : projection.goalInfo.baseHit ? (
                                    <p className="text-xl font-extrabold text-indigo-700 capitalize">
                                        {projection.goalInfo.baseHit.month}{' '}
                                        <span className="text-xs font-semibold text-slate-500 normal-case">
                                            ({projection.goalInfo.baseHit.monthIndex} meses)
                                        </span>
                                    </p>
                                ) : (
                                    <p className="text-sm font-bold text-slate-700">
                                        Acima de {horizonMeta.fullLabel}
                                    </p>
                                )}
                                <div className="mt-2 space-y-1">
                                    <div className="h-1.5 w-full rounded-full bg-indigo-100 overflow-hidden">
                                        <div
                                            className="h-full rounded-full bg-indigo-600 transition-all"
                                            style={{ width: `${projection.goalInfo.progressPct}%` }}
                                        />
                                    </div>
                                    <p className="text-[11px] text-slate-500 font-mono">
                                        {projection.goalInfo.progressPct.toFixed(0)}% de {formatCurrency(projection.goalInfo.target)}
                                    </p>
                                </div>
                            </div>
                        ) : (
                            <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs hover:shadow-md transition-all">
                                <div className="flex items-center justify-between mb-1">
                                    <p className="text-[11px] font-bold text-amber-600 uppercase tracking-wider">
                                        Juros Acumulados
                                    </p>
                                    <Sparkles size={15} className="text-amber-500" />
                                </div>
                                <p className="text-2xl font-extrabold font-mono text-amber-600 tracking-tight">
                                    +{formatCurrency(projection.endTotalYield)}
                                </p>
                                <p className="text-xs text-slate-500 mt-1.5">
                                    Ganho composto em {horizonMeta.fullLabel}
                                </p>
                            </div>
                        )}
                    </div>

                    {/* Main Chart */}
                    <WealthProjectionChart
                        data={projection.dataPoints}
                        formatCurrency={formatCurrency}
                        horizonLabel={horizonMeta.fullLabel}
                        goalAmount={goalAmount}
                        adjustForInflation={adjustForInflation}
                    />

                    {/* Interactive What-If Simulator */}
                    <Card className="p-6 bg-white border-slate-200/80 shadow-xs rounded-2xl space-y-6">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
                            <div className="flex items-center gap-2.5">
                                <div className="w-8 h-8 rounded-xl bg-slate-900 text-white flex items-center justify-center">
                                    <SlidersHorizontal size={15} />
                                </div>
                                <div>
                                    <h3 className="text-base font-bold text-slate-900">Simulador &ldquo;E se?&rdquo;</h3>
                                    <p className="text-xs text-slate-500">
                                        Ajuste rendimentos, gastos, aportes e eventos pontuais sem alterar seus dados reais.
                                    </p>
                                </div>
                            </div>
                            {isDirty && (
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={handleResetSimulation}
                                    className="gap-1.5 rounded-xl text-xs font-semibold"
                                >
                                    <RotateCcw size={13} />
                                    Resetar
                                </Button>
                            )}
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                            {/* Left: Return Rates & Inflation */}
                            <div className="space-y-4">
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                                        Rendimento Mensal (% a.m.)
                                    </span>
                                    <div className="flex bg-slate-100 p-0.5 rounded-lg border border-slate-200/60">
                                        <button
                                            type="button"
                                            onClick={() => setRateMode('by-class')}
                                            className={cn(
                                                'px-2.5 py-1 text-[11px] font-semibold rounded-md transition-all cursor-pointer',
                                                rateMode === 'by-class' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                                            )}
                                        >
                                            Por Classe
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setRateMode('flat')}
                                            className={cn(
                                                'px-2.5 py-1 text-[11px] font-semibold rounded-md transition-all cursor-pointer',
                                                rateMode === 'flat' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                                            )}
                                        >
                                            Taxa Única
                                        </button>
                                    </div>
                                </div>

                                {rateMode === 'by-class' ? (
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                        {[
                                            { key: 'Bank', label: 'Contas / Caixa', bal: projection.initialBuckets.Bank },
                                            { key: 'Investment', label: 'Investimentos', bal: projection.initialBuckets.Investment },
                                            { key: 'Crypto', label: 'Cripto', bal: projection.initialBuckets.Crypto },
                                        ].map((item) => (
                                            <div key={item.key} className="p-3 rounded-xl bg-slate-50/80 border border-slate-200/70 space-y-1.5">
                                                <div className="flex items-center justify-between">
                                                    <Label htmlFor={`rate-${item.key}`} className="text-[11px] font-bold text-slate-600 mb-0">
                                                        {item.label}
                                                    </Label>
                                                </div>
                                                <div className="relative">
                                                    <Input
                                                        id={`rate-${item.key}`}
                                                        type="number"
                                                        min="0"
                                                        max="50"
                                                        step="0.05"
                                                        value={classRatesStr[item.key]}
                                                        onChange={(e) =>
                                                            setClassRatesStr((prev) => ({ ...prev, [item.key]: e.target.value }))
                                                        }
                                                        className="h-9 pr-6 text-right font-mono font-bold text-emerald-700 bg-white rounded-lg text-xs"
                                                    />
                                                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-bold text-slate-400">%</span>
                                                </div>
                                                <p className="text-[10px] text-slate-500 font-mono truncate">
                                                    Atual: {formatCurrency(item.bal)}
                                                </p>
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/70 flex items-center justify-between gap-4">
                                        <div>
                                            <Label htmlFor="flat-rate" className="text-xs font-bold text-slate-700 mb-0">
                                                Taxa única sobre todo o patrimônio
                                            </Label>
                                            <p className="text-[11px] text-slate-500">Aplicada uniformemente ao saldo total</p>
                                        </div>
                                        <div className="relative w-28">
                                            <Input
                                                id="flat-rate"
                                                type="number"
                                                min="0"
                                                max="50"
                                                step="0.05"
                                                value={flatRateStr}
                                                onChange={(e) => setFlatRateStr(e.target.value)}
                                                className="h-9 pr-6 text-right font-mono font-bold text-emerald-700 bg-white rounded-lg text-xs"
                                            />
                                            <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-bold text-slate-400">%</span>
                                        </div>
                                    </div>
                                )}

                                {/* Goal + Inflation Row */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                                    <div className="space-y-1.5">
                                        <Label htmlFor="goal-amount" className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-0">
                                            Meta Patrimonial (Opcional)
                                        </Label>
                                        <Input
                                            id="goal-amount"
                                            type="number"
                                            min="0"
                                            step="10000"
                                            placeholder="ex: 500000"
                                            value={goalAmountStr}
                                            onChange={(e) => setGoalAmountStr(e.target.value)}
                                            className="h-10 font-mono text-xs rounded-xl border-slate-200"
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label htmlFor="inflation-rate" className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-0">
                                            Inflação Anual IPCA (% a.a.)
                                        </Label>
                                        <div className="relative">
                                            <Input
                                                id="inflation-rate"
                                                type="number"
                                                min="0"
                                                max="50"
                                                step="0.1"
                                                value={annualInflationStr}
                                                onChange={(e) => setAnnualInflationStr(e.target.value)}
                                                className="h-10 pr-7 font-mono text-xs rounded-xl border-slate-200"
                                            />
                                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">%</span>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Right: What-If Sliders */}
                            <div className="space-y-5">
                                {/* Variable Spending Lever */}
                                <div className="p-4 rounded-xl bg-slate-50/80 border border-slate-200/70 space-y-2.5">
                                    <div className="flex items-center justify-between gap-2">
                                        <Label htmlFor="var-slider" className="text-xs font-bold text-slate-700 mb-0">
                                            Ajuste de Gastos Variáveis
                                        </Label>
                                        <span className={cn(
                                            'text-xs font-mono font-bold px-2 py-0.5 rounded-md',
                                            variableAdjustmentPct < 0
                                                ? 'bg-emerald-100 text-emerald-700'
                                                : variableAdjustmentPct > 0
                                                    ? 'bg-rose-100 text-rose-700'
                                                    : 'bg-slate-200/70 text-slate-700'
                                        )}>
                                            {variableAdjustmentPct > 0 ? '+' : ''}{variableAdjustmentPct}% ({formatCurrency(projection.adjustedVariableBaseline)}/mês)
                                        </span>
                                    </div>
                                    <input
                                        id="var-slider"
                                        type="range"
                                        min="-30"
                                        max="30"
                                        step="5"
                                        value={variableAdjustmentPct}
                                        onChange={(e) => setVariableAdjustmentPct(Number(e.target.value))}
                                        className="w-full accent-slate-900 cursor-pointer"
                                    />
                                    <div className="flex justify-between text-[11px] text-slate-500">
                                        <span>-30% (enxuto)</span>
                                        <span>Mediana 6m: {formatCurrency(projection.variableStats.median)}</span>
                                        <span>+30%</span>
                                    </div>
                                </div>

                                {/* Extra Monthly Contribution Lever */}
                                <div className="p-4 rounded-xl bg-slate-50/80 border border-slate-200/70 space-y-2.5">
                                    <div className="flex items-center justify-between gap-2">
                                        <Label htmlFor="extra-slider" className="text-xs font-bold text-slate-700 mb-0">
                                            Aporte / Receita Extra Mensal
                                        </Label>
                                        <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-md bg-blue-100 text-blue-700">
                                            +{formatCurrency(extraMonthlyContribution)}/mês
                                        </span>
                                    </div>
                                    <input
                                        id="extra-slider"
                                        type="range"
                                        min="0"
                                        max="10000"
                                        step="250"
                                        value={extraMonthlyContribution}
                                        onChange={(e) => setExtraMonthlyContribution(Number(e.target.value))}
                                        className="w-full accent-blue-600 cursor-pointer"
                                    />
                                    <div className="flex justify-between text-[11px] text-slate-500">
                                        <span>R$ 0</span>
                                        <span>+R$ 5.000</span>
                                        <span>+R$ 10.000</span>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Simulated One-Off Events */}
                        <div className="border-t border-slate-100 pt-5 space-y-3">
                            <div>
                                <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                                    Eventos Pontuais Simulados
                                </h4>
                                <p className="text-[11px] text-slate-500">
                                    Simule entradas ou despesas grandes (ex.: viagem, 13º, troca de carro, bônus) sem alterar o calendário real.
                                </p>
                            </div>

                            <form onSubmit={handleAddEvent} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                                <Input
                                    placeholder="Descrição (ex: Viagem Europa)"
                                    aria-label="Descrição do evento simulado"
                                    value={newEventTitle}
                                    onChange={(e) => setNewEventTitle(e.target.value)}
                                    className="sm:col-span-4 h-9 text-xs rounded-xl"
                                    required
                                />
                                <Input
                                    type="number"
                                    min="1"
                                    step="any"
                                    placeholder="Valor (R$)"
                                    aria-label="Valor do evento simulado"
                                    value={newEventAmount}
                                    onChange={(e) => setNewEventAmount(e.target.value)}
                                    className="sm:col-span-2 h-9 text-xs font-mono rounded-xl"
                                    required
                                />
                                <select
                                    aria-label="Tipo do evento simulado"
                                    value={newEventType}
                                    onChange={(e) => setNewEventType(e.target.value)}
                                    className="sm:col-span-2 h-9 px-2.5 text-xs font-medium bg-white border border-slate-200 rounded-xl"
                                >
                                    <option value="EXPENSE">Saída (-)</option>
                                    <option value="INCOME">Entrada (+)</option>
                                </select>
                                <div className="sm:col-span-2 flex items-center gap-1.5">
                                    <Input
                                        type="number"
                                        min="1"
                                        max={horizonMonths}
                                        aria-label="Mês da simulação"
                                        value={newEventMonth}
                                        onChange={(e) => setNewEventMonth(e.target.value)}
                                        className="h-9 text-xs font-mono rounded-xl"
                                        required
                                    />
                                    <span className="text-[11px] text-slate-500 shrink-0">mês</span>
                                </div>
                                <Button
                                    type="submit"
                                    size="sm"
                                    className="sm:col-span-2 h-9 bg-slate-900 text-white hover:bg-slate-800 rounded-xl text-xs font-semibold gap-1"
                                >
                                    <Plus size={14} />
                                    Adicionar
                                </Button>
                            </form>

                            {simulatedEvents.length > 0 && (
                                <div className="flex flex-wrap gap-2 pt-1">
                                    {simulatedEvents.map((ev) => (
                                        <span
                                            key={ev.id}
                                            className={cn(
                                                'inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold border',
                                                ev.type === 'INCOME'
                                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                                    : 'bg-rose-50 border-rose-200 text-rose-800'
                                            )}
                                        >
                                            <span>{ev.title}</span>
                                            <span className="font-mono">
                                                {ev.type === 'INCOME' ? '+' : '-'}{formatCurrency(ev.amount)}
                                            </span>
                                            <span className="text-[10px] opacity-75">(mês {ev.monthOffset})</span>
                                            <button
                                                type="button"
                                                onClick={() => handleRemoveEvent(ev.id)}
                                                aria-label={`Remover evento ${ev.title}`}
                                                className="hover:opacity-70"
                                            >
                                                <X size={13} />
                                            </button>
                                        </span>
                                    ))}
                                </div>
                            )}
                        </div>
                    </Card>

                    {/* Collapsible Month-by-Month Breakdown Table */}
                    <Card className="bg-white border-slate-200/80 shadow-xs rounded-2xl overflow-hidden">
                        <button
                            type="button"
                            onClick={() => setIsTableOpen((v) => !v)}
                            className="w-full px-6 py-4 flex items-center justify-between text-left hover:bg-slate-50/70 transition-colors cursor-pointer"
                            aria-expanded={isTableOpen}
                        >
                            <div>
                                <h4 className="text-sm font-bold text-slate-900">Detalhamento Mês a Mês</h4>
                                <p className="text-xs text-slate-500">
                                    Auditoria completa de receitas, fixas, variáveis (sem dupla contagem), juros e patrimônio final.
                                </p>
                            </div>
                            <span className="text-slate-500">
                                {isTableOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                            </span>
                        </button>

                        {isTableOpen && (
                            <div className="border-t border-slate-100 overflow-x-auto max-h-[420px] custom-scrollbar">
                                <table className="w-full text-left text-xs min-w-[700px]">
                                    <thead className="bg-slate-50 text-slate-500 uppercase font-bold tracking-wider sticky top-0 z-10">
                                        <tr>
                                            <th className="py-3 px-4">Mês</th>
                                            <th className="py-3 px-4 text-right">Receitas</th>
                                            <th className="py-3 px-4 text-right">Fixas</th>
                                            <th className="py-3 px-4 text-right">Variáveis</th>
                                            <th className="py-3 px-4 text-right">Aporte Líq.</th>
                                            <th className="py-3 px-4 text-right">Juros</th>
                                            <th className="py-3 px-4 text-right">Patrimônio</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 font-mono">
                                        {projection.dataPoints.slice(1).map((pt) => (
                                            <tr key={pt.monthIndex} className="hover:bg-slate-50/60">
                                                <td className="py-2.5 px-4 font-sans font-semibold text-slate-800 capitalize">
                                                    {pt.month}
                                                    {pt.monthlyEvents.length > 0 && (
                                                        <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 font-bold">
                                                            {pt.monthlyEvents.length} evento{pt.monthlyEvents.length > 1 ? 's' : ''}
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="py-2.5 px-4 text-right text-emerald-700">
                                                    {formatCurrency(pt.monthlyIncome)}
                                                </td>
                                                <td className="py-2.5 px-4 text-right text-slate-600">
                                                    {formatCurrency(pt.monthlyFixedExpenses)}
                                                </td>
                                                <td className="py-2.5 px-4 text-right text-amber-700">
                                                    {formatCurrency(pt.monthlyVariableExpenses)}
                                                </td>
                                                <td className={cn('py-2.5 px-4 text-right font-semibold', pt.monthlyNetSavings >= 0 ? 'text-blue-700' : 'text-rose-600')}>
                                                    {pt.monthlyNetSavings >= 0 ? '+' : ''}{formatCurrency(pt.monthlyNetSavings)}
                                                </td>
                                                <td className="py-2.5 px-4 text-right text-emerald-600 font-semibold">
                                                    +{formatCurrency(pt.monthlyYield)}
                                                </td>
                                                <td className="py-2.5 px-4 text-right font-bold text-slate-900">
                                                    {formatCurrency(pt.total)}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </Card>

                    {/* Methodology Summary */}
                    <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs space-y-2 text-xs text-slate-600">
                        <h4 className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Metodologia Aplicada</h4>
                        <p>
                            • <strong>Gastos variáveis sem outliers e sem dupla contagem:</strong> usamos a <strong>mediana</strong> dos últimos 6 meses ({formatCurrency(projection.variableStats.median)} vs. média simples de {formatCurrency(projection.variableStats.mean)}). Nos meses futuros que já têm parcelas lançadas, consideramos o maior valor entre as parcelas já lançadas e a mediana ajustada.
                        </p>
                        <p>
                            • <strong>Juros compostos por classe:</strong> cada classe de ativo rende à sua própria taxa mensal, com novos aportes líquidos direcionados para Investimentos.
                        </p>
                    </div>
                </>
            )}
        </div>
    );
}
