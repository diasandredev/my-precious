import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { toast } from 'sonner';
import {
    AreaChart,
    Area,
    BarChart,
    Bar,
    Cell,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ResponsiveContainer,
    ReferenceLine,
} from 'recharts';
import {
    ArrowLeft,
    Printer,
    Download,
    Copy,
    Check,
    Eye,
    EyeOff,
    TrendingUp,
    TrendingDown,
    Award,
    Target,
    Flame,
    ShieldCheck,
    Sparkles,
    Compass,
    Globe2,
    Layers,
    Calendar as CalendarIcon,
    ArrowUpRight,
    ArrowDownRight,
} from 'lucide-react';
import { useData } from '../../contexts/DataContext';
import { useAuth } from '../../contexts/AuthContext';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import logo from '../../assets/logo.png';
import {
    generateWealthReport,
    buildWealthReportCSV,
    buildWealthReportMarkdown,
} from '../../lib/wealthReport';

const PERIOD_OPTIONS = [
    { id: '6M', label: '6M' },
    { id: '12M', label: '12M' },
    { id: 'YTD', label: 'Ano Atual' },
    { id: 'ALL', label: 'Tudo' },
];

function formatCompactAxis(value) {
    const abs = Math.abs(value);
    if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
    if (abs >= 1_000) return `${(value / 1_000).toFixed(0)}k`;
    return `${value}`;
}

function formatNativeAmount(amount, currency) {
    const isCrypto = ['BTC', 'ETH', 'BNB', 'XRP', 'SOL'].includes(currency);
    if (isCrypto) {
        return `${Number(amount).toLocaleString('pt-BR', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 6,
        })} ${currency}`;
    }
    const symbols = { BRL: 'R$', USD: 'US$', EUR: '€', GBP: '£' };
    const prefix = symbols[currency] || currency;
    return `${prefix} ${Number(amount).toLocaleString('pt-BR', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;
}

export function WealthReportTab() {
    const { data, formatCurrency } = useData();
    const { user } = useAuth();
    const navigate = useNavigate();

    const [period, setPeriod] = useState('12M');
    const [privacyMode, setPrivacyMode] = useState(false);
    const [copied, setCopied] = useState(false);

    const report = useMemo(
        () => generateWealthReport(data.snapshots || [], data.accounts || [], period),
        [data.snapshots, data.accounts, period]
    );

    const money = (val) => (privacyMode ? 'R$ •••••' : formatCurrency(val || 0));
    const signedMoney = (val) => {
        if (privacyMode) return val >= 0 ? '+R$ •••••' : '-R$ •••••';
        const prefix = val > 0 ? '+' : '';
        return `${prefix}${formatCurrency(val || 0)}`;
    };
    const signedPct = (val) => {
        if (val === null || val === undefined || !Number.isFinite(val)) return '—';
        return `${val > 0 ? '+' : ''}${val.toFixed(1)}%`;
    };

    const handlePrintPDF = () => {
        window.print();
    };

    const handleDownloadCSV = () => {
        const csv = buildWealthReportCSV(report);
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `precious-relatorio-patrimonial-${period.toLowerCase()}-${format(
            new Date(),
            'yyyy-MM-dd'
        )}.csv`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        toast.success('CSV exportado com sucesso!');
    };

    const handleCopyMarkdown = async () => {
        try {
            const md = buildWealthReportMarkdown(report, formatCurrency, privacyMode);
            await navigator.clipboard.writeText(md);
            setCopied(true);
            toast.success('Resumo executivo copiado em Markdown!');
            setTimeout(() => setCopied(false), 2000);
        } catch {
            toast.error('Não foi possível copiar para a área de transferência.');
        }
    };

    const { summary, monthlySeries, strategyBuckets, accountPerformance, currencyExposure, milestone, projection12M, diversification, highlights } = report;
    const isPositivePeriod = summary.netGrowthBRL >= 0;

    const generatedAtLabel = format(new Date(), "dd 'de' MMMM 'de' yyyy 'às' HH:mm", {
        locale: ptBR,
    });

    const dateRangeLabel =
        report.startDate && report.endDate
            ? `${format(parseISO(report.startDate), "MMM/yyyy", { locale: ptBR })} — ${format(
                  parseISO(report.endDate),
                  "MMM/yyyy",
                  { locale: ptBR }
              )}`
            : 'Sem snapshots no período';

    const velocitySeries = useMemo(
        () => monthlySeries.slice(1),
        [monthlySeries]
    );

    return (
        <div className="pb-12 print:pb-0">
            <Helmet>
                <title>Relatório Patrimonial - Precious</title>
                <meta
                    name="description"
                    content="Relatório executivo de evolução patrimonial, alocação estratégica, marcos e projeções."
                />
            </Helmet>

            {/* Top Action Toolbar (hidden when printing) */}
            <div className="print:hidden sticky top-0 z-20 px-4 sm:px-6 lg:px-8 py-3 bg-slate-50/90 backdrop-blur-md border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => navigate('/')}
                        className="rounded-xl bg-white border-slate-200 text-slate-700 hover:bg-slate-100 text-xs font-semibold"
                    >
                        <ArrowLeft size={15} className="mr-1.5" />
                        Voltar
                    </Button>

                    {/* Period Segmented Control */}
                    <div
                        role="group"
                        aria-label="Selecionar período do relatório"
                        className="inline-flex items-center bg-slate-200/70 p-1 rounded-xl"
                    >
                        {PERIOD_OPTIONS.map((opt) => (
                            <button
                                key={opt.id}
                                type="button"
                                onClick={() => setPeriod(opt.id)}
                                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                                    period === opt.id
                                        ? 'bg-slate-900 text-white shadow-xs'
                                        : 'text-slate-600 hover:text-slate-900'
                                }`}
                            >
                                {opt.label}
                            </button>
                        ))}
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setPrivacyMode((p) => !p)}
                        className="rounded-xl bg-white border-slate-200 text-slate-700 hover:bg-slate-100 text-xs font-semibold"
                        title="Ocultar valores absolutos (mantém percentuais)"
                    >
                        {privacyMode ? (
                            <EyeOff size={15} className="mr-1.5 text-amber-600" />
                        ) : (
                            <Eye size={15} className="mr-1.5 text-slate-500" />
                        )}
                        {privacyMode ? 'Valores Ocultos' : 'Privacidade'}
                    </Button>

                    <Button
                        variant="outline"
                        size="sm"
                        onClick={handleCopyMarkdown}
                        disabled={monthlySeries.length === 0}
                        className="rounded-xl bg-white border-slate-200 text-slate-700 hover:bg-slate-100 text-xs font-semibold"
                    >
                        {copied ? (
                            <Check size={15} className="mr-1.5 text-emerald-600" />
                        ) : (
                            <Copy size={15} className="mr-1.5 text-slate-500" />
                        )}
                        {copied ? 'Copiado' : 'Copiar Resumo'}
                    </Button>

                    <Button
                        variant="outline"
                        size="sm"
                        onClick={handleDownloadCSV}
                        disabled={monthlySeries.length === 0}
                        className="rounded-xl bg-white border-slate-200 text-slate-700 hover:bg-slate-100 text-xs font-semibold"
                    >
                        <Download size={15} className="mr-1.5 text-slate-500" />
                        CSV
                    </Button>

                    <Button
                        size="sm"
                        onClick={handlePrintPDF}
                        disabled={monthlySeries.length === 0}
                        className="rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shadow-sm"
                    >
                        <Printer size={15} className="mr-1.5" />
                        Salvar PDF
                    </Button>
                </div>
            </div>

            {/* Report Body */}
            <div className="p-4 sm:p-6 lg:p-8 print:p-0">
            {/* Empty State */}
            {monthlySeries.length === 0 ? (
                <Card className="p-12 text-center bg-white rounded-2xl border border-slate-200/80 max-w-2xl mx-auto">
                    <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto mb-4">
                        <Compass size={24} />
                    </div>
                    <h2 className="text-lg font-bold text-slate-900 mb-2">
                        Nenhum snapshot patrimonial encontrado
                    </h2>
                    <p className="text-sm text-slate-500 mb-6">
                        Registre o saldo das suas contas em <strong>Contas &amp; Patrimônio</strong> para
                        começar a gerar seu relatório de evolução patrimonial.
                    </p>
                    <Button
                        onClick={() => navigate('/accounts')}
                        className="bg-slate-900 hover:bg-slate-800 text-white rounded-xl"
                    >
                        Ir para Contas
                    </Button>
                </Card>
            ) : (
                /* Main Printable A4 Report Sheet */
                <article className="wealth-report-sheet bg-white rounded-3xl border border-slate-200/80 shadow-sm p-6 sm:p-8 lg:p-10 space-y-8 print:border-0 print:shadow-none print:rounded-none print:p-0">
                    {/* 1. Editorial Private Wealth Header */}
                    <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-slate-200">
                        <div className="space-y-2">
                            <div className="flex items-center gap-2.5">
                                <img src={logo} alt="Precious" className="h-7 w-auto object-contain" />
                                <span className="text-xs font-bold uppercase tracking-[0.18em] text-slate-400">
                                    Precious • Private Wealth Report
                                </span>
                            </div>
                            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
                                Evolução Patrimonial
                            </h1>
                            <p className="text-xs sm:text-sm text-slate-500 flex flex-wrap items-center gap-x-3 gap-y-1">
                                <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                                    <CalendarIcon size={14} className="text-slate-400" />
                                    {report.periodLabel} ({dateRangeLabel})
                                </span>
                                <span className="text-slate-300">•</span>
                                <span>{monthlySeries.length} fechamentos mensais</span>
                            </p>
                        </div>

                        <div className="text-left sm:text-right text-xs text-slate-500 space-y-0.5">
                            <p className="font-semibold text-slate-800">
                                {user?.displayName || user?.email || 'Investidor'}
                            </p>
                            <p>Emitido em {generatedAtLabel}</p>
                            {privacyMode && (
                                <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 font-semibold text-[10px] border border-amber-200">
                                    <EyeOff size={10} /> Modo Privacidade Ativo
                                </span>
                            )}
                        </div>
                    </header>

                    {/* 2. Hero Wealth Banner & Core KPIs */}
                    <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 print:break-inside-avoid">
                        {/* Primary Net Worth Card */}
                        <div className="lg:col-span-5 rounded-2xl bg-slate-900 text-white p-6 flex flex-col justify-between relative overflow-hidden">
                            <div className="absolute -right-10 -top-10 w-40 h-40 rounded-full bg-emerald-500/10 blur-2xl pointer-events-none" />
                            <div className="space-y-1 relative">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                        Patrimônio Consolidado
                                    </span>
                                    {summary.isAtAllTimeHigh && (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold border border-emerald-400/30">
                                            <Award size={11} /> Máxima Histórica
                                        </span>
                                    )}
                                </div>
                                <p className="text-3xl sm:text-4xl font-extrabold font-mono tracking-tight pt-1">
                                    {money(summary.currentTotal)}
                                </p>
                            </div>

                            <div className="mt-6 pt-4 border-t border-white/10 flex items-center justify-between gap-4 relative">
                                <div>
                                    <p className="text-[10px] uppercase tracking-wider text-slate-400">
                                        Início do período
                                    </p>
                                    <p className="text-sm font-mono font-semibold text-slate-200">
                                        {money(summary.initialTotal)}
                                    </p>
                                </div>
                                <div className="text-right">
                                    <p className="text-[10px] uppercase tracking-wider text-slate-400">
                                        Variação líquida
                                    </p>
                                    <p
                                        className={`text-sm font-mono font-bold inline-flex items-center gap-1 ${
                                            isPositivePeriod ? 'text-emerald-400' : 'text-rose-400'
                                        }`}
                                    >
                                        {isPositivePeriod ? (
                                            <ArrowUpRight size={15} />
                                        ) : (
                                            <ArrowDownRight size={15} />
                                        )}
                                        {signedMoney(summary.netGrowthBRL)} ({signedPct(summary.netGrowthPct)})
                                    </p>
                                </div>
                            </div>
                        </div>

                        {/* Secondary 4 KPI Tiles */}
                        <div className="lg:col-span-7 grid grid-cols-2 gap-3.5">
                            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 flex flex-col justify-between">
                                <div className="flex items-center justify-between text-slate-500">
                                    <span className="text-[11px] font-semibold uppercase tracking-wider">
                                        Ritmo Médio Mensal
                                    </span>
                                    <TrendingUp size={15} className="text-emerald-600" />
                                </div>
                                <div className="mt-2">
                                    <p
                                        className={`text-xl font-extrabold font-mono ${
                                            summary.avgMonthlyGrowthBRL >= 0
                                                ? 'text-slate-900'
                                                : 'text-rose-600'
                                        }`}
                                    >
                                        {signedMoney(summary.avgMonthlyGrowthBRL)}
                                    </p>
                                    <p className="text-[11px] text-slate-500 mt-0.5">
                                        Mediana: <span className="font-mono font-semibold">{signedMoney(summary.medianMonthlyGrowthBRL)}</span>/mês
                                    </p>
                                </div>
                            </div>

                            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 flex flex-col justify-between">
                                <div className="flex items-center justify-between text-slate-500">
                                    <span className="text-[11px] font-semibold uppercase tracking-wider">
                                        CAGR Anualizado
                                    </span>
                                    <Sparkles size={15} className="text-indigo-600" />
                                </div>
                                <div className="mt-2">
                                    <p className="text-xl font-extrabold font-mono text-slate-900">
                                        {summary.cagrAnnualizedPct !== null
                                            ? `${signedPct(summary.cagrAnnualizedPct)} a.a.`
                                            : '—'}
                                    </p>
                                    <p className="text-[11px] text-slate-500 mt-0.5">
                                        Taxa composta de expansão patrimonial
                                    </p>
                                </div>
                            </div>

                            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 flex flex-col justify-between">
                                <div className="flex items-center justify-between text-slate-500">
                                    <span className="text-[11px] font-semibold uppercase tracking-wider">
                                        Consistência
                                    </span>
                                    <Flame size={15} className="text-amber-500" />
                                </div>
                                <div className="mt-2">
                                    <p className="text-xl font-extrabold font-mono text-slate-900">
                                        {summary.consistencyPct.toFixed(0)}%
                                    </p>
                                    <p className="text-[11px] text-slate-500 mt-0.5">
                                        {summary.positiveMonths} altas / {summary.negativeMonths} quedas • máx. {summary.longestWinStreak}x seguidas
                                    </p>
                                </div>
                            </div>

                            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 flex flex-col justify-between">
                                <div className="flex items-center justify-between text-slate-500">
                                    <span className="text-[11px] font-semibold uppercase tracking-wider">
                                        Pico do Período
                                    </span>
                                    <ShieldCheck size={15} className="text-sky-600" />
                                </div>
                                <div className="mt-2">
                                    <p className="text-xl font-extrabold font-mono text-slate-900">
                                        {money(summary.allTimeHighBRL)}
                                    </p>
                                    <p className="text-[11px] text-slate-500 mt-0.5">
                                        {summary.isAtAllTimeHigh
                                            ? 'Patrimônio no topo histórico'
                                            : `${summary.drawdownFromHighPct.toFixed(1)}% abaixo do pico`}
                                    </p>
                                </div>
                            </div>
                        </div>
                    </section>

                    {/* 3. Auto-Generated Executive Highlights */}
                    {highlights.length > 0 && (
                        <section className="print:break-inside-avoid">
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                                {highlights.map((item) => {
                                    const toneStyles =
                                        item.tone === 'positive'
                                            ? 'border-emerald-200/80 bg-emerald-50/40'
                                            : item.tone === 'warning'
                                            ? 'border-amber-200/80 bg-amber-50/40'
                                            : 'border-slate-200/80 bg-slate-50/60';
                                    const dotStyles =
                                        item.tone === 'positive'
                                            ? 'bg-emerald-500'
                                            : item.tone === 'warning'
                                            ? 'bg-amber-500'
                                            : 'bg-sky-500';
                                    return (
                                        <div
                                            key={item.id}
                                            className={`rounded-2xl border p-3.5 space-y-1 ${toneStyles}`}
                                        >
                                            <div className="flex items-center gap-2">
                                                <span className={`w-2 h-2 rounded-full shrink-0 ${dotStyles}`} />
                                                <h3 className="text-xs font-bold text-slate-900 leading-snug">
                                                    {item.title}
                                                </h3>
                                            </div>
                                            <p className="text-[11px] text-slate-600 leading-relaxed">
                                                {item.description}
                                            </p>
                                        </div>
                                    );
                                })}
                            </div>
                        </section>
                    )}

                    {/* 4. Main Net Worth Curve Chart */}
                    <section className="rounded-2xl border border-slate-200/80 p-5 sm:p-6 print:break-inside-avoid">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
                            <div>
                                <h2 className="text-base font-bold text-slate-900">
                                    Curva de Evolução Patrimonial
                                </h2>
                                <p className="text-xs text-slate-500">
                                    Fechamento mensal consolidado em BRL vs. linha de base do período
                                </p>
                            </div>
                            <span className="text-xs font-mono font-semibold text-slate-500">
                                Base: {money(summary.initialTotal)}
                            </span>
                        </div>

                        <div className="h-[290px] w-full">
                            <ResponsiveContainer width="100%" height="100%">
                                <AreaChart
                                    data={monthlySeries}
                                    margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                                >
                                    <defs>
                                        <linearGradient id="wealthAreaGrad" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#0f172a" stopOpacity={0.22} />
                                            <stop offset="95%" stopColor="#0f172a" stopOpacity={0.01} />
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                                    <XAxis
                                        dataKey="shortLabel"
                                        axisLine={false}
                                        tickLine={false}
                                        tick={{ fill: '#64748b', fontSize: 11 }}
                                        dy={8}
                                    />
                                    <YAxis
                                        axisLine={false}
                                        tickLine={false}
                                        tick={{ fill: '#64748b', fontSize: 11 }}
                                        tickFormatter={(v) => (privacyMode ? '•••' : formatCompactAxis(v))}
                                        domain={['auto', 'auto']}
                                        width={52}
                                    />
                                    <ReferenceLine
                                        y={summary.initialTotal}
                                        stroke="#94a3b8"
                                        strokeDasharray="4 4"
                                    />
                                    <Tooltip
                                        content={({ active, payload }) => {
                                            if (!active || !payload?.length) return null;
                                            const pt = payload[0].payload;
                                            return (
                                                <div className="bg-white/95 backdrop-blur-md p-3.5 shadow-xl rounded-xl border border-slate-200/80 text-xs space-y-1.5">
                                                    <p className="font-bold text-slate-900 capitalize">
                                                        {pt.fullLabel}
                                                    </p>
                                                    <div className="flex justify-between gap-6">
                                                        <span className="text-slate-500">Patrimônio:</span>
                                                        <span className="font-mono font-bold text-slate-900">
                                                            {money(pt.totalBRL)}
                                                        </span>
                                                    </div>
                                                    <div className="flex justify-between gap-6">
                                                        <span className="text-slate-500">No mês:</span>
                                                        <span
                                                            className={`font-mono font-semibold ${
                                                                pt.deltaBRL >= 0
                                                                    ? 'text-emerald-600'
                                                                    : 'text-rose-600'
                                                            }`}
                                                        >
                                                            {signedMoney(pt.deltaBRL)} ({signedPct(pt.deltaPct)})
                                                        </span>
                                                    </div>
                                                    <div className="flex justify-between gap-6 pt-1 border-t border-slate-100">
                                                        <span className="text-slate-500">Acumulado:</span>
                                                        <span className="font-mono font-semibold text-slate-700">
                                                            {signedPct(pt.cumulativePct)}
                                                        </span>
                                                    </div>
                                                </div>
                                            );
                                        }}
                                    />
                                    <Area
                                        type="monotone"
                                        dataKey="totalBRL"
                                        stroke="#0f172a"
                                        strokeWidth={2.5}
                                        fill="url(#wealthAreaGrad)"
                                        dot={{ r: 3.5, fill: '#0f172a', strokeWidth: 2, stroke: '#ffffff' }}
                                        activeDot={{ r: 5.5, fill: '#10b981', stroke: '#ffffff', strokeWidth: 2 }}
                                        isAnimationActive={false}
                                    />
                                </AreaChart>
                            </ResponsiveContainer>
                        </div>
                    </section>

                    {/* 5. Monthly Velocity + Best/Worst Months */}
                    {velocitySeries.length > 0 && (
                        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 print:break-inside-avoid">
                            <div className="lg:col-span-8 rounded-2xl border border-slate-200/80 p-5 sm:p-6">
                                <div className="mb-4">
                                    <h2 className="text-base font-bold text-slate-900">
                                        Velocidade de Acumulação Mensal
                                    </h2>
                                    <p className="text-xs text-slate-500">
                                        Ganho ou recuo líquido de patrimônio a cada mês (aportes + valorização + câmbio)
                                    </p>
                                </div>
                                <div className="h-[230px] w-full">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <BarChart
                                            data={velocitySeries}
                                            margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                                        >
                                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                                            <XAxis
                                                dataKey="shortLabel"
                                                axisLine={false}
                                                tickLine={false}
                                                tick={{ fill: '#64748b', fontSize: 11 }}
                                            />
                                            <YAxis
                                                axisLine={false}
                                                tickLine={false}
                                                tick={{ fill: '#64748b', fontSize: 11 }}
                                                tickFormatter={(v) => (privacyMode ? '•••' : formatCompactAxis(v))}
                                                width={48}
                                            />
                                            <ReferenceLine y={0} stroke="#cbd5e1" />
                                            <Tooltip
                                                cursor={{ fill: 'rgba(15,23,42,0.03)' }}
                                                content={({ active, payload }) => {
                                                    if (!active || !payload?.length) return null;
                                                    const pt = payload[0].payload;
                                                    return (
                                                        <div className="bg-white/95 p-3 shadow-lg rounded-xl border border-slate-200 text-xs space-y-1">
                                                            <p className="font-bold text-slate-900 capitalize">
                                                                {pt.fullLabel}
                                                            </p>
                                                            <p
                                                                className={`font-mono font-bold ${
                                                                    pt.deltaBRL >= 0
                                                                        ? 'text-emerald-600'
                                                                        : 'text-rose-600'
                                                                }`}
                                                            >
                                                                {signedMoney(pt.deltaBRL)} ({signedPct(pt.deltaPct)})
                                                            </p>
                                                        </div>
                                                    );
                                                }}
                                            />
                                            <Bar dataKey="deltaBRL" radius={[6, 6, 6, 6]} isAnimationActive={false}>
                                                {velocitySeries.map((entry) => (
                                                    <Cell
                                                        key={entry.monthKey}
                                                        fill={entry.deltaBRL >= 0 ? '#10b981' : '#f43f5e'}
                                                    />
                                                ))}
                                            </Bar>
                                        </BarChart>
                                    </ResponsiveContainer>
                                </div>
                            </div>

                            <div className="lg:col-span-4 flex flex-col gap-4">
                                {summary.bestMonth && (
                                    <div className="flex-1 rounded-2xl border border-emerald-200/80 bg-emerald-50/40 p-5 flex flex-col justify-between">
                                        <div className="flex items-center justify-between">
                                            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                                                Melhor Mês
                                            </span>
                                            <TrendingUp size={16} className="text-emerald-600" />
                                        </div>
                                        <div className="mt-3">
                                            <p className="text-xs font-semibold text-slate-600 capitalize">
                                                {summary.bestMonth.fullLabel}
                                            </p>
                                            <p className="text-2xl font-extrabold font-mono text-emerald-700 mt-0.5">
                                                {signedMoney(summary.bestMonth.deltaBRL)}
                                            </p>
                                            <p className="text-xs font-mono font-semibold text-emerald-600">
                                                {signedPct(summary.bestMonth.deltaPct)} no mês
                                            </p>
                                        </div>
                                    </div>
                                )}

                                {summary.worstMonth && (
                                    <div className="flex-1 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-5 flex flex-col justify-between">
                                        <div className="flex items-center justify-between">
                                            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                                Mês Mais Desafiador
                                            </span>
                                            <TrendingDown
                                                size={16}
                                                className={
                                                    summary.worstMonth.deltaBRL < 0
                                                        ? 'text-rose-500'
                                                        : 'text-slate-400'
                                                }
                                            />
                                        </div>
                                        <div className="mt-3">
                                            <p className="text-xs font-semibold text-slate-600 capitalize">
                                                {summary.worstMonth.fullLabel}
                                            </p>
                                            <p
                                                className={`text-2xl font-extrabold font-mono mt-0.5 ${
                                                    summary.worstMonth.deltaBRL < 0
                                                        ? 'text-rose-600'
                                                        : 'text-slate-800'
                                                }`}
                                            >
                                                {signedMoney(summary.worstMonth.deltaBRL)}
                                            </p>
                                            <p className="text-xs font-mono font-semibold text-slate-500">
                                                {signedPct(summary.worstMonth.deltaPct)} no mês
                                            </p>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </section>
                    )}

                    {/* 6. Next Milestone + 12M Horizon Projection */}
                    <section className="grid grid-cols-1 lg:grid-cols-2 gap-5 print:break-inside-avoid">
                        {/* Next Wealth Milestone */}
                        <div className="rounded-2xl border border-slate-200/80 p-5 sm:p-6 flex flex-col justify-between space-y-4">
                            <div className="flex items-start justify-between gap-3">
                                <div>
                                    <div className="flex items-center gap-2 text-indigo-600 mb-1">
                                        <Target size={16} />
                                        <span className="text-[11px] font-bold uppercase tracking-wider">
                                            Próximo Marco Patrimonial
                                        </span>
                                    </div>
                                    <h3 className="text-2xl font-extrabold font-mono text-slate-900">
                                        {money(milestone.nextMilestone)}
                                    </h3>
                                </div>
                                <span className="px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 font-mono text-xs font-bold">
                                    {milestone.progressPct.toFixed(1)}%
                                </span>
                            </div>

                            <div className="space-y-2">
                                <div className="h-3 w-full rounded-full bg-slate-100 overflow-hidden">
                                    <div
                                        className="h-full rounded-full bg-gradient-to-r from-slate-900 to-indigo-600 transition-all"
                                        style={{ width: `${Math.max(3, milestone.progressPct)}%` }}
                                    />
                                </div>
                                <div className="flex justify-between text-[11px] font-mono text-slate-500">
                                    <span>{money(milestone.previousMilestone)}</span>
                                    <span>Faltam {money(milestone.remainingBRL)}</span>
                                </div>
                            </div>

                            <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                                <span className="text-slate-500">Previsão no ritmo atual:</span>
                                <span className="font-bold text-slate-900 capitalize">
                                    {milestone.estimatedDateLabel
                                        ? `${milestone.estimatedDateLabel} (~${milestone.estimatedMonths} ${
                                              milestone.estimatedMonths === 1 ? 'mês' : 'meses'
                                          })`
                                        : 'Aguardando ritmo positivo'}
                                </span>
                            </div>
                        </div>

                        {/* +12M Horizon Projection */}
                        <div className="rounded-2xl border border-slate-200/80 p-5 sm:p-6 flex flex-col justify-between space-y-4">
                            <div>
                                <div className="flex items-center gap-2 text-emerald-600 mb-1">
                                    <Compass size={16} />
                                    <span className="text-[11px] font-bold uppercase tracking-wider">
                                        Horizonte +12 Meses ({projection12M.targetDateLabel})
                                    </span>
                                </div>
                                <p className="text-xs text-slate-500">
                                    Estimativa de onde seu patrimônio chegará mantendo a cadência observada neste relatório.
                                </p>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3.5">
                                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                                        Ritmo Linear
                                    </p>
                                    <p className="text-lg font-extrabold font-mono text-slate-900 mt-1">
                                        {money(projection12M.linearTarget)}
                                    </p>
                                    <p className="text-[11px] text-slate-500 mt-0.5">
                                        +12× média mensal
                                    </p>
                                </div>

                                <div className="rounded-xl bg-emerald-50/60 border border-emerald-200/70 p-3.5">
                                    <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                                        Ritmo Composto
                                    </p>
                                    <p className="text-lg font-extrabold font-mono text-emerald-800 mt-1">
                                        {money(projection12M.compoundTarget)}
                                    </p>
                                    <p className="text-[11px] text-emerald-700/80 mt-0.5">
                                        Via CAGR do período
                                    </p>
                                </div>
                            </div>
                        </div>
                    </section>

                    {/* 7. Strategic Allocation (BRL vs Hard Currency vs Crypto) & Diversification */}
                    <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 print:break-inside-avoid">
                        <div className="lg:col-span-7 rounded-2xl border border-slate-200/80 p-5 sm:p-6 space-y-5">
                            <div className="flex items-center justify-between">
                                <div>
                                    <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                                        <Globe2 size={17} className="text-slate-700" />
                                        Alocação Estratégica &amp; Blindagem Cambial
                                    </h2>
                                    <p className="text-xs text-slate-500">
                                        Evolução da divisão entre Real, Moeda Forte e Criptoativos
                                    </p>
                                </div>
                            </div>

                            {/* Stacked Progress Bar */}
                            <div className="h-4 w-full rounded-full overflow-hidden flex bg-slate-100">
                                {strategyBuckets.map((bucket) => (
                                    <div
                                        key={bucket.key}
                                        style={{
                                            width: `${bucket.currentPct}%`,
                                            backgroundColor: bucket.color,
                                        }}
                                        title={`${bucket.label}: ${bucket.currentPct.toFixed(1)}%`}
                                    />
                                ))}
                            </div>

                            <div className="space-y-3">
                                {strategyBuckets.map((bucket) => (
                                    <div
                                        key={bucket.key}
                                        className="flex items-center justify-between gap-4 py-2 border-b border-slate-100 last:border-0"
                                    >
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <span
                                                className="w-3 h-3 rounded-full shrink-0"
                                                style={{ backgroundColor: bucket.color }}
                                            />
                                            <div className="min-w-0">
                                                <p className="text-sm font-semibold text-slate-800 truncate">
                                                    {bucket.label}
                                                </p>
                                                <p className="text-[11px] text-slate-500">
                                                    Antes: {bucket.initialPct.toFixed(1)}% (
                                                    {bucket.deltaPctPoints >= 0 ? '+' : ''}
                                                    {bucket.deltaPctPoints.toFixed(1)} p.p.)
                                                </p>
                                            </div>
                                        </div>
                                        <div className="text-right shrink-0">
                                            <p className="text-sm font-bold font-mono text-slate-900">
                                                {bucket.currentPct.toFixed(1)}%
                                            </p>
                                            <p className="text-xs font-mono text-slate-500">
                                                {money(bucket.currentBRL)}
                                            </p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Currency Breakdown & Diversification Score */}
                        <div className="lg:col-span-5 rounded-2xl border border-slate-200/80 p-5 sm:p-6 flex flex-col justify-between space-y-5">
                            <div className="space-y-3">
                                <div className="flex items-center justify-between">
                                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                                        <Layers size={16} className="text-slate-600" />
                                        Exposição por Moeda
                                    </h3>
                                </div>
                                <div className="space-y-2.5">
                                    {currencyExposure.map((c) => (
                                        <div
                                            key={c.currency}
                                            className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 last:border-0"
                                        >
                                            <div>
                                                <span className="font-bold text-slate-900 mr-2">
                                                    {c.currency}
                                                </span>
                                                <span className="font-mono text-slate-500">
                                                    {privacyMode
                                                        ? '•••••'
                                                        : formatNativeAmount(c.nativeBalance, c.currency)}
                                                </span>
                                                {c.rateDeltaPct !== null && (
                                                    <span className="block text-[10px] text-slate-400">
                                                        Câmbio: {formatCurrency(c.rateUsed)} ({signedPct(c.rateDeltaPct)})
                                                    </span>
                                                )}
                                            </div>
                                            <div className="text-right font-mono">
                                                <p className="font-bold text-slate-900">
                                                    {c.sharePct.toFixed(1)}%
                                                </p>
                                                <p className="text-[11px] text-slate-500">
                                                    {money(c.brlValue)}
                                                </p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* Diversification Meter */}
                            <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3.5 space-y-1.5">
                                <div className="flex items-center justify-between">
                                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                        Índice de Concentração
                                    </span>
                                    <span className="text-xs font-bold text-slate-900">
                                        {diversification.label}
                                    </span>
                                </div>
                                <p className="text-[11px] text-slate-600">
                                    Maior ativo representa{' '}
                                    <strong className="font-mono">{diversification.top1SharePct.toFixed(1)}%</strong> •
                                    Top 3 somam{' '}
                                    <strong className="font-mono">{diversification.top3SharePct.toFixed(1)}%</strong> em{' '}
                                    {diversification.activeAccountsCount} contas ativas.
                                </p>
                            </div>
                        </div>
                    </section>

                    {/* 8. Account Performance & Growth Drivers Table */}
                    <section className="rounded-2xl border border-slate-200/80 overflow-hidden print:break-inside-avoid">
                        <div className="p-5 sm:p-6 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div>
                                <h2 className="text-base font-bold text-slate-900">
                                    Desempenho &amp; Contribuição por Conta
                                </h2>
                                <p className="text-xs text-slate-500">
                                    Quais contas mais impulsionaram a expansão do seu patrimônio no período
                                </p>
                            </div>
                            {report.topContributor && report.topContributor.deltaBRL > 0 && (
                                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold border border-emerald-200/70 self-start sm:self-auto">
                                    <Award size={13} /> Destaque: {report.topContributor.name}
                                </span>
                            )}
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="border-y border-slate-200/80 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                        <th className="py-3 px-5">Conta / Ativo</th>
                                        <th className="py-3 px-4 text-right">Início</th>
                                        <th className="py-3 px-4 text-right">Atual</th>
                                        <th className="py-3 px-4 text-right">Variação</th>
                                        <th className="py-3 px-5 text-right">Peso Atual</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 text-sm">
                                    {accountPerformance.map((acc) => (
                                        <tr key={acc.id} className="hover:bg-slate-50/60 transition-colors">
                                            <td className="py-3 px-5">
                                                <div className="font-semibold text-slate-900">
                                                    {acc.name}
                                                </div>
                                                <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                                                    <span className="font-mono font-semibold text-slate-600">
                                                        {acc.currency}
                                                    </span>
                                                    <span>•</span>
                                                    <span>{acc.type}</span>
                                                </div>
                                            </td>
                                            <td className="py-3 px-4 text-right font-mono text-xs text-slate-500">
                                                {money(acc.initialBRL)}
                                            </td>
                                            <td className="py-3 px-4 text-right font-mono text-xs font-bold text-slate-900">
                                                {money(acc.currentBRL)}
                                            </td>
                                            <td className="py-3 px-4 text-right font-mono text-xs">
                                                <span
                                                    className={`font-semibold ${
                                                        acc.deltaBRL >= 0
                                                            ? 'text-emerald-600'
                                                            : 'text-rose-600'
                                                    }`}
                                                >
                                                    {signedMoney(acc.deltaBRL)}
                                                </span>
                                                {acc.deltaPct !== null && (
                                                    <span className="block text-[10px] text-slate-400">
                                                        {signedPct(acc.deltaPct)}
                                                    </span>
                                                )}
                                            </td>
                                            <td className="py-3 px-5 text-right">
                                                <div className="inline-flex items-center justify-end gap-2">
                                                    <div className="w-16 h-1.5 rounded-full bg-slate-100 overflow-hidden hidden sm:block">
                                                        <div
                                                            className="h-full rounded-full bg-slate-900"
                                                            style={{ width: `${Math.min(100, acc.sharePct)}%` }}
                                                        />
                                                    </div>
                                                    <span className="font-mono text-xs font-bold text-slate-800 w-11 text-right">
                                                        {acc.sharePct.toFixed(1)}%
                                                    </span>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </section>

                    {/* 9. Monthly Ledger Table */}
                    <section className="rounded-2xl border border-slate-200/80 overflow-hidden print:break-inside-avoid">
                        <div className="p-5 sm:p-6 pb-4">
                            <h2 className="text-base font-bold text-slate-900">
                                Fechamento Mensal Consolidado
                            </h2>
                            <p className="text-xs text-slate-500">
                                Série histórica mês a mês considerada neste relatório
                            </p>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="border-y border-slate-200/80 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                        <th className="py-3 px-5">Mês</th>
                                        <th className="py-3 px-4">Snapshot</th>
                                        <th className="py-3 px-4 text-right">Patrimônio (BRL)</th>
                                        <th className="py-3 px-4 text-right">Var. Mensal</th>
                                        <th className="py-3 px-5 text-right">Acumulado</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 text-xs">
                                    {[...monthlySeries].reverse().map((pt, idx, arr) => {
                                        const isFirstChronological = idx === arr.length - 1;
                                        return (
                                            <tr key={pt.monthKey} className="hover:bg-slate-50/60">
                                                <td className="py-2.5 px-5 font-semibold text-slate-800 capitalize">
                                                    {pt.fullLabel}
                                                </td>
                                                <td className="py-2.5 px-4 font-mono text-slate-500">
                                                    {format(parseISO(pt.date), 'dd/MM/yyyy')}
                                                </td>
                                                <td className="py-2.5 px-4 text-right font-mono font-bold text-slate-900">
                                                    {money(pt.totalBRL)}
                                                </td>
                                                <td className="py-2.5 px-4 text-right font-mono">
                                                    {isFirstChronological ? (
                                                        <span className="text-slate-400">Base</span>
                                                    ) : (
                                                        <span
                                                            className={`font-semibold ${
                                                                pt.deltaBRL >= 0
                                                                    ? 'text-emerald-600'
                                                                    : 'text-rose-600'
                                                            }`}
                                                        >
                                                            {signedMoney(pt.deltaBRL)} ({signedPct(pt.deltaPct)})
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="py-2.5 px-5 text-right font-mono font-semibold text-slate-700">
                                                    {isFirstChronological ? '0.0%' : signedPct(pt.cumulativePct)}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </section>

                    {/* Footer */}
                    <footer className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                        <span>Precious • Relatório Patrimonial Automatizado</span>
                        <span>Valores convertidos para BRL pelas cotações registradas em cada snapshot.</span>
                    </footer>
                </article>
            )}
            </div>
        </div>
    );
}
