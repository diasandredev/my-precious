import {
    format,
    parseISO,
    subMonths,
    startOfYear,
    differenceInCalendarDays,
    addMonths,
} from 'date-fns';
import { ptBR } from 'date-fns/locale';

export type ReportPeriod = '6M' | '12M' | 'YTD' | 'ALL';

export interface ReportAccount {
    id: string;
    name: string;
    type?: string;
    currency?: string;
}

export interface ReportSnapshot {
    id: string;
    date: string;
    balances?: Record<string, number>;
    rates?: Record<string, number>;
}

export interface MonthlyPoint {
    monthKey: string;
    date: string;
    shortLabel: string;
    fullLabel: string;
    totalBRL: number;
    deltaBRL: number;
    deltaPct: number;
    cumulativePct: number;
    brlTotal: number;
    hardCurrencyTotal: number;
    cryptoTotal: number;
    balancesByAccount: Record<string, number>;
}

export interface AccountPerformance {
    id: string;
    name: string;
    currency: string;
    type: string;
    isCrypto: boolean;
    initialBRL: number;
    currentBRL: number;
    currentNative: number;
    deltaBRL: number;
    deltaPct: number | null;
    sharePct: number;
    contributionPct: number;
}

export interface CurrencyExposure {
    currency: string;
    nativeBalance: number;
    brlValue: number;
    sharePct: number;
    initialBrlValue: number;
    initialSharePct: number;
    rateUsed: number;
    initialRate: number;
    rateDeltaPct: number | null;
}

export interface StrategyBucket {
    key: 'BRL' | 'HARD_CURRENCY' | 'CRYPTO';
    label: string;
    currentBRL: number;
    currentPct: number;
    initialBRL: number;
    initialPct: number;
    deltaPctPoints: number;
    color: string;
}

export interface MilestoneInfo {
    previousMilestone: number;
    nextMilestone: number;
    remainingBRL: number;
    progressPct: number;
    estimatedMonths: number | null;
    estimatedDateLabel: string | null;
}

export interface ExecutiveHighlight {
    id: string;
    tone: 'positive' | 'neutral' | 'warning';
    title: string;
    description: string;
}

export interface WealthReportData {
    period: ReportPeriod;
    periodLabel: string;
    hasEnoughData: boolean;
    snapshotCount: number;
    startDate: string | null;
    endDate: string | null;
    spanMonths: number;
    summary: {
        initialTotal: number;
        currentTotal: number;
        netGrowthBRL: number;
        netGrowthPct: number;
        cagrAnnualizedPct: number | null;
        avgMonthlyGrowthBRL: number;
        medianMonthlyGrowthBRL: number;
        allTimeHighBRL: number;
        allTimeHighDate: string | null;
        drawdownFromHighPct: number;
        isAtAllTimeHigh: boolean;
        positiveMonths: number;
        negativeMonths: number;
        consistencyPct: number;
        longestWinStreak: number;
        bestMonth: MonthlyPoint | null;
        worstMonth: MonthlyPoint | null;
    };
    monthlySeries: MonthlyPoint[];
    accountPerformance: AccountPerformance[];
    topContributor: AccountPerformance | null;
    fastestGrowingAccount: AccountPerformance | null;
    currencyExposure: CurrencyExposure[];
    strategyBuckets: StrategyBucket[];
    diversification: {
        top1SharePct: number;
        top3SharePct: number;
        activeAccountsCount: number;
        hhi: number;
        label: 'Bem Diversificado' | 'Moderadamente Concentrado' | 'Alta Concentração';
    };
    milestone: MilestoneInfo;
    projection12M: {
        linearTarget: number;
        compoundTarget: number;
        targetDateLabel: string;
    };
    highlights: ExecutiveHighlight[];
}

const CRYPTO_CURRENCIES = new Set(['BTC', 'ETH', 'BNB', 'XRP', 'SOL', 'USDT', 'USDC']);
const HARD_CURRENCIES = new Set(['USD', 'EUR', 'GBP', 'CHF']);

export function isCryptoAccount(account?: ReportAccount): boolean {
    if (!account) return false;
    const currency = (account.currency || 'BRL').toUpperCase();
    return CRYPTO_CURRENCIES.has(currency) || account.type?.toLowerCase() === 'crypto';
}

export function isHardCurrencyAccount(account?: ReportAccount): boolean {
    if (!account) return false;
    const currency = (account.currency || 'BRL').toUpperCase();
    return HARD_CURRENCIES.has(currency) && !isCryptoAccount(account);
}

function getAccountValueBRL(
    snapshot: ReportSnapshot,
    account: ReportAccount
): number {
    const raw = Number(snapshot.balances?.[account.id] ?? 0);
    if (!Number.isFinite(raw) || raw === 0) return 0;
    const currency = (account.currency || 'BRL').toUpperCase();
    if (currency === 'BRL') return raw;
    const rate = Number(snapshot.rates?.[currency] ?? 0);
    if (!Number.isFinite(rate) || rate <= 0) return 0;
    return raw * rate;
}

function computeSnapshotBreakdown(
    snapshot: ReportSnapshot,
    accounts: ReportAccount[]
) {
    let totalBRL = 0;
    let brlTotal = 0;
    let hardCurrencyTotal = 0;
    let cryptoTotal = 0;
    const balancesByAccount: Record<string, number> = {};

    for (const acc of accounts) {
        const val = getAccountValueBRL(snapshot, acc);
        balancesByAccount[acc.id] = val;
        totalBRL += val;

        if (isCryptoAccount(acc)) {
            cryptoTotal += val;
        } else if (isHardCurrencyAccount(acc)) {
            hardCurrencyTotal += val;
        } else {
            brlTotal += val;
        }
    }

    return {
        totalBRL,
        brlTotal,
        hardCurrencyTotal,
        cryptoTotal,
        balancesByAccount,
    };
}

function getNextMilestone(currentTotal: number): { prev: number; next: number } {
    const milestones = [
        10_000,
        25_000,
        50_000,
        100_000,
        150_000,
        200_000,
        250_000,
        300_000,
        400_000,
        500_000,
        750_000,
        1_000_000,
        1_500_000,
        2_000_000,
        3_000_000,
        5_000_000,
        10_000_000,
        25_000_000,
        50_000_000,
    ];

    if (currentTotal <= 0) {
        return { prev: 0, next: 10_000 };
    }

    for (let i = 0; i < milestones.length; i++) {
        if (currentTotal < milestones[i]) {
            return {
                prev: i === 0 ? 0 : milestones[i - 1],
                next: milestones[i],
            };
        }
    }

    const step = 10_000_000;
    const prev = Math.floor(currentTotal / step) * step;
    return { prev, next: prev + step };
}

function getMedian(values: number[]): number {
    if (values.length === 0) return 0;
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 !== 0
        ? sorted[mid]
        : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function getPeriodLabel(period: ReportPeriod): string {
    switch (period) {
        case '6M':
            return 'Últimos 6 meses';
        case '12M':
            return 'Últimos 12 meses';
        case 'YTD':
            return `Ano atual (${new Date().getFullYear()})`;
        case 'ALL':
            return 'Todo o histórico';
    }
}

export function generateWealthReport(
    snapshots: ReportSnapshot[],
    accounts: ReportAccount[],
    period: ReportPeriod = '12M'
): WealthReportData {
    const sortedSnapshots = [...(snapshots || [])]
        .filter((s) => Boolean(s?.date))
        .sort((a, b) => String(a.date).localeCompare(String(b.date)));

    const periodLabel = getPeriodLabel(period);

    if (sortedSnapshots.length === 0) {
        return {
            period,
            periodLabel,
            hasEnoughData: false,
            snapshotCount: 0,
            startDate: null,
            endDate: null,
            spanMonths: 0,
            summary: {
                initialTotal: 0,
                currentTotal: 0,
                netGrowthBRL: 0,
                netGrowthPct: 0,
                cagrAnnualizedPct: null,
                avgMonthlyGrowthBRL: 0,
                medianMonthlyGrowthBRL: 0,
                allTimeHighBRL: 0,
                allTimeHighDate: null,
                drawdownFromHighPct: 0,
                isAtAllTimeHigh: false,
                positiveMonths: 0,
                negativeMonths: 0,
                consistencyPct: 0,
                longestWinStreak: 0,
                bestMonth: null,
                worstMonth: null,
            },
            monthlySeries: [],
            accountPerformance: [],
            topContributor: null,
            fastestGrowingAccount: null,
            currencyExposure: [],
            strategyBuckets: [],
            diversification: {
                top1SharePct: 0,
                top3SharePct: 0,
                activeAccountsCount: 0,
                hhi: 0,
                label: 'Bem Diversificado',
            },
            milestone: {
                previousMilestone: 0,
                nextMilestone: 10_000,
                remainingBRL: 10_000,
                progressPct: 0,
                estimatedMonths: null,
                estimatedDateLabel: null,
            },
            projection12M: {
                linearTarget: 0,
                compoundTarget: 0,
                targetDateLabel: format(addMonths(new Date(), 12), "MMM 'de' yyyy", { locale: ptBR }),
            },
            highlights: [],
        };
    }

    const latestSnapshot = sortedSnapshots[sortedSnapshots.length - 1];
    const latestDate = parseISO(latestSnapshot.date);

    let cutoffDate: Date | null = null;
    if (period === '6M') {
        cutoffDate = subMonths(latestDate, 6);
    } else if (period === '12M') {
        cutoffDate = subMonths(latestDate, 12);
    } else if (period === 'YTD') {
        cutoffDate = startOfYear(latestDate);
    }

    let windowSnapshots = sortedSnapshots;
    if (cutoffDate) {
        const cutoffIso = format(cutoffDate, 'yyyy-MM-dd');
        const inWindow = sortedSnapshots.filter((s) => s.date >= cutoffIso);
        // Include the closest baseline snapshot right before the cutoff for accurate period growth
        const beforeWindow = sortedSnapshots.filter((s) => s.date < cutoffIso);
        if (beforeWindow.length > 0 && inWindow.length > 0) {
            const baseline = beforeWindow[beforeWindow.length - 1];
            const baselineMonth = baseline.date.slice(0, 7);
            const firstInWindowMonth = inWindow[0].date.slice(0, 7);
            windowSnapshots =
                baselineMonth !== firstInWindowMonth
                    ? [baseline, ...inWindow]
                    : inWindow;
        } else if (inWindow.length > 0) {
            windowSnapshots = inWindow;
        }
    }

    // Deduplicate to latest snapshot per YYYY-MM so monthly metrics are clean and fair
    const byMonthMap = new Map<string, ReportSnapshot>();
    for (const snap of windowSnapshots) {
        const monthKey = snap.date.slice(0, 7);
        byMonthMap.set(monthKey, snap);
    }

    const monthlySnapshots = Array.from(byMonthMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([, snap]) => snap);

    const firstSnap = monthlySnapshots[0];
    const lastSnap = monthlySnapshots[monthlySnapshots.length - 1];

    const firstBreakdown = computeSnapshotBreakdown(firstSnap, accounts);
    const initialTotal = firstBreakdown.totalBRL;

    const monthlySeries: MonthlyPoint[] = monthlySnapshots.map((snap, idx) => {
        const breakdown = computeSnapshotBreakdown(snap, accounts);
        const prevTotal =
            idx === 0
                ? breakdown.totalBRL
                : computeSnapshotBreakdown(monthlySnapshots[idx - 1], accounts).totalBRL;
        const deltaBRL = idx === 0 ? 0 : breakdown.totalBRL - prevTotal;
        const deltaPct = idx === 0 || prevTotal === 0 ? 0 : (deltaBRL / prevTotal) * 100;
        const cumulativePct =
            initialTotal === 0 ? 0 : ((breakdown.totalBRL - initialTotal) / initialTotal) * 100;

        const parsedDate = parseISO(snap.date);
        return {
            monthKey: snap.date.slice(0, 7),
            date: snap.date,
            shortLabel: format(parsedDate, 'MMM/yy', { locale: ptBR }),
            fullLabel: format(parsedDate, "MMMM 'de' yyyy", { locale: ptBR }),
            totalBRL: breakdown.totalBRL,
            deltaBRL,
            deltaPct,
            cumulativePct,
            brlTotal: breakdown.brlTotal,
            hardCurrencyTotal: breakdown.hardCurrencyTotal,
            cryptoTotal: breakdown.cryptoTotal,
            balancesByAccount: breakdown.balancesByAccount,
        };
    });

    const lastPoint = monthlySeries[monthlySeries.length - 1];
    const currentTotal = lastPoint.totalBRL;
    const netGrowthBRL = currentTotal - initialTotal;
    const netGrowthPct = initialTotal > 0 ? (netGrowthBRL / initialTotal) * 100 : 0;

    const transitions = monthlySeries.slice(1);
    const transitionDeltas = transitions.map((m) => m.deltaBRL);
    const avgMonthlyGrowthBRL =
        transitions.length > 0
            ? transitionDeltas.reduce((acc, v) => acc + v, 0) / transitions.length
            : 0;
    const medianMonthlyGrowthBRL = getMedian(transitionDeltas);

    const spanDays = Math.max(
        1,
        differenceInCalendarDays(parseISO(lastSnap.date), parseISO(firstSnap.date))
    );
    const spanYears = spanDays / 365.25;
    const spanMonths = Math.max(1, monthlySeries.length - 1);

    let cagrAnnualizedPct: number | null = null;
    if (initialTotal > 0 && currentTotal > 0 && spanDays >= 45) {
        cagrAnnualizedPct = (Math.pow(currentTotal / initialTotal, 1 / spanYears) - 1) * 100;
    }

    // All-time high within period
    let peakPoint = monthlySeries[0];
    for (const pt of monthlySeries) {
        if (pt.totalBRL >= peakPoint.totalBRL) {
            peakPoint = pt;
        }
    }
    const drawdownFromHighPct =
        peakPoint.totalBRL > 0
            ? ((currentTotal - peakPoint.totalBRL) / peakPoint.totalBRL) * 100
            : 0;
    const isAtAllTimeHigh =
        monthlySeries.length > 1 && Math.abs(currentTotal - peakPoint.totalBRL) < 0.01;

    // Consistency & Win Streak
    let positiveMonths = 0;
    let negativeMonths = 0;
    let currentStreak = 0;
    let longestWinStreak = 0;

    for (const pt of transitions) {
        if (pt.deltaBRL > 0) {
            positiveMonths++;
            currentStreak++;
            if (currentStreak > longestWinStreak) longestWinStreak = currentStreak;
        } else if (pt.deltaBRL < 0) {
            negativeMonths++;
            currentStreak = 0;
        }
    }

    const consistencyPct =
        transitions.length > 0 ? (positiveMonths / transitions.length) * 100 : 0;

    let bestMonth: MonthlyPoint | null = null;
    let worstMonth: MonthlyPoint | null = null;
    for (const pt of transitions) {
        if (!bestMonth || pt.deltaBRL > bestMonth.deltaBRL) bestMonth = pt;
        if (!worstMonth || pt.deltaBRL < worstMonth.deltaBRL) worstMonth = pt;
    }

    // Account performance & contribution
    const accountPerformance: AccountPerformance[] = accounts
        .map((acc) => {
            const initialBRL = firstBreakdown.balancesByAccount[acc.id] || 0;
            const currentBRL = lastPoint.balancesByAccount[acc.id] || 0;
            const currentNative = Number(lastSnap.balances?.[acc.id] ?? 0);
            const deltaBRL = currentBRL - initialBRL;
            const deltaPct = initialBRL > 0 ? (deltaBRL / initialBRL) * 100 : null;
            const sharePct = currentTotal > 0 ? (currentBRL / currentTotal) * 100 : 0;
            const contributionPct =
                netGrowthBRL !== 0 ? (deltaBRL / Math.abs(netGrowthBRL)) * 100 : 0;

            return {
                id: acc.id,
                name: acc.name,
                currency: (acc.currency || 'BRL').toUpperCase(),
                type: acc.type || 'Conta',
                isCrypto: isCryptoAccount(acc),
                initialBRL,
                currentBRL,
                currentNative,
                deltaBRL,
                deltaPct,
                sharePct,
                contributionPct,
            };
        })
        .filter((a) => a.currentBRL > 0 || a.initialBRL > 0)
        .sort((a, b) => b.currentBRL - a.currentBRL);

    const topContributor =
        accountPerformance.length > 0
            ? [...accountPerformance].sort((a, b) => b.deltaBRL - a.deltaBRL)[0]
            : null;

    const fastestGrowingAccount =
        accountPerformance
            .filter((a) => a.deltaPct !== null && a.initialBRL >= Math.max(500, initialTotal * 0.01))
            .sort((a, b) => (b.deltaPct ?? -Infinity) - (a.deltaPct ?? -Infinity))[0] || null;

    // Currency Exposure
    const currencyMap = new Map<
        string,
        { nativeBalance: number; brlValue: number; initialBrlValue: number }
    >();

    for (const acc of accounts) {
        const curr = (acc.currency || 'BRL').toUpperCase();
        const entry = currencyMap.get(curr) || {
            nativeBalance: 0,
            brlValue: 0,
            initialBrlValue: 0,
        };
        entry.nativeBalance += Number(lastSnap.balances?.[acc.id] ?? 0);
        entry.brlValue += lastPoint.balancesByAccount[acc.id] || 0;
        entry.initialBrlValue += firstBreakdown.balancesByAccount[acc.id] || 0;
        currencyMap.set(curr, entry);
    }

    const currencyExposure: CurrencyExposure[] = Array.from(currencyMap.entries())
        .map(([currency, stats]) => {
            const rateUsed =
                currency === 'BRL' ? 1 : Number(lastSnap.rates?.[currency] ?? 0);
            const initialRate =
                currency === 'BRL' ? 1 : Number(firstSnap.rates?.[currency] ?? 0);
            const rateDeltaPct =
                currency !== 'BRL' && initialRate > 0 && rateUsed > 0
                    ? ((rateUsed - initialRate) / initialRate) * 100
                    : null;

            return {
                currency,
                nativeBalance: stats.nativeBalance,
                brlValue: stats.brlValue,
                sharePct: currentTotal > 0 ? (stats.brlValue / currentTotal) * 100 : 0,
                initialBrlValue: stats.initialBrlValue,
                initialSharePct:
                    initialTotal > 0 ? (stats.initialBrlValue / initialTotal) * 100 : 0,
                rateUsed,
                initialRate,
                rateDeltaPct,
            };
        })
        .filter((c) => c.brlValue > 0 || c.initialBrlValue > 0)
        .sort((a, b) => b.brlValue - a.brlValue);

    // Strategy Buckets (BRL vs Hard Currency vs Crypto)
    const makeBucket = (
        key: StrategyBucket['key'],
        label: string,
        currentBRL: number,
        initialBRL: number,
        color: string
    ): StrategyBucket => {
        const currentPct = currentTotal > 0 ? (currentBRL / currentTotal) * 100 : 0;
        const initialPct = initialTotal > 0 ? (initialBRL / initialTotal) * 100 : 0;
        return {
            key,
            label,
            currentBRL,
            currentPct,
            initialBRL,
            initialPct,
            deltaPctPoints: currentPct - initialPct,
            color,
        };
    };

    const strategyBuckets: StrategyBucket[] = [
        makeBucket('BRL', 'Real Brasileiro (BRL)', lastPoint.brlTotal, firstBreakdown.brlTotal, '#0f172a'),
        makeBucket('HARD_CURRENCY', 'Moeda Forte (USD / EUR)', lastPoint.hardCurrencyTotal, firstBreakdown.hardCurrencyTotal, '#0ea5e9'),
        makeBucket('CRYPTO', 'Criptoativos', lastPoint.cryptoTotal, firstBreakdown.cryptoTotal, '#8b5cf6'),
    ].filter((b) => b.currentBRL > 0 || b.initialBRL > 0);

    // Diversification (HHI)
    const activeAccounts = accountPerformance.filter((a) => a.currentBRL > 0);
    const shares = activeAccounts.map((a) => a.sharePct / 100);
    const hhi = Math.round(shares.reduce((sum, s) => sum + s * s, 0) * 10_000);
    const top1SharePct = activeAccounts[0]?.sharePct || 0;
    const top3SharePct = activeAccounts
        .slice(0, 3)
        .reduce((sum, a) => sum + a.sharePct, 0);

    let diversificationLabel: WealthReportData['diversification']['label'] =
        'Bem Diversificado';
    if (hhi >= 4000 || top1SharePct >= 60) {
        diversificationLabel = 'Alta Concentração';
    } else if (hhi >= 2200 || top1SharePct >= 40) {
        diversificationLabel = 'Moderadamente Concentrado';
    }

    // Milestone & ETA
    const { prev: previousMilestone, next: nextMilestone } = getNextMilestone(currentTotal);
    const remainingBRL = Math.max(0, nextMilestone - currentTotal);
    const progressPct =
        nextMilestone > previousMilestone
            ? Math.min(
                  100,
                  Math.max(
                      0,
                      ((currentTotal - previousMilestone) /
                          (nextMilestone - previousMilestone)) *
                          100
                  )
              )
            : 0;

    const estimatedMonths =
        avgMonthlyGrowthBRL > 0 ? Math.ceil(remainingBRL / avgMonthlyGrowthBRL) : null;
    const estimatedDateLabel =
        estimatedMonths !== null && estimatedMonths <= 240
            ? format(addMonths(latestDate, estimatedMonths), "MMM 'de' yyyy", {
                  locale: ptBR,
              })
            : null;

    // 12M Projections
    const linearTarget = Math.max(0, currentTotal + avgMonthlyGrowthBRL * 12);
    const cappedCagr =
        cagrAnnualizedPct !== null
            ? Math.max(-50, Math.min(120, cagrAnnualizedPct))
            : 0;
    const compoundTarget =
        cagrAnnualizedPct !== null && currentTotal > 0
            ? currentTotal * (1 + cappedCagr / 100)
            : linearTarget;
    const targetDateLabel = format(addMonths(latestDate, 12), "MMM 'de' yyyy", {
        locale: ptBR,
    });

    // Executive Highlights (auto-generated creative narrative)
    const highlights: ExecutiveHighlight[] = [];

    if (isAtAllTimeHigh) {
        highlights.push({
            id: 'ath',
            tone: 'positive',
            title: 'Máxima Histórica no Período',
            description: `Seu patrimônio atingiu o pico máximo do período em ${format(
                latestDate,
                "dd 'de' MMMM",
                { locale: ptBR }
            )}, fechando ${netGrowthPct >= 0 ? '+' : ''}${netGrowthPct.toFixed(1)}% acima do início.`,
        });
    } else if (drawdownFromHighPct < -1) {
        highlights.push({
            id: 'drawdown',
            tone: 'warning',
            title: `${Math.abs(drawdownFromHighPct).toFixed(1)}% abaixo do topo`,
            description: `O pico do período foi em ${peakPoint.fullLabel}. Recuperar a máxima representa um ganho adicional de ${Math.abs(
                ((peakPoint.totalBRL - currentTotal) / Math.max(1, currentTotal)) * 100
            ).toFixed(1)}%.`,
        });
    }

    if (transitions.length >= 2) {
        highlights.push({
            id: 'consistency',
            tone: consistencyPct >= 65 ? 'positive' : 'neutral',
            title: `${positiveMonths} de ${transitions.length} meses no azul`,
            description:
                longestWinStreak >= 2
                    ? `Consistência de ${consistencyPct.toFixed(0)}%, com sequência máxima de ${longestWinStreak} meses consecutivos de alta.`
                    : `Taxa de meses positivos em ${consistencyPct.toFixed(0)}% ao longo do período analisado.`,
        });
    }

    if (topContributor && topContributor.deltaBRL > 0) {
        highlights.push({
            id: 'top_driver',
            tone: 'positive',
            title: `Motor de crescimento: ${topContributor.name}`,
            description: `A conta liderou a expansão patrimonial no período, respondendo por ${Math.min(
                100,
                Math.max(0, topContributor.contributionPct)
            ).toFixed(0)}% do crescimento líquido total.`,
        });
    }

    const intlBucket = strategyBuckets.find((b) => b.key === 'HARD_CURRENCY');
    const cryptoBucket = strategyBuckets.find((b) => b.key === 'CRYPTO');
    const nonBrlCurrentPct =
        (intlBucket?.currentPct || 0) + (cryptoBucket?.currentPct || 0);
    const nonBrlInitialPct =
        (intlBucket?.initialPct || 0) + (cryptoBucket?.initialPct || 0);
    if (nonBrlCurrentPct > 0) {
        const diffPts = nonBrlCurrentPct - nonBrlInitialPct;
        highlights.push({
            id: 'global_exposure',
            tone: 'neutral',
            title: `${nonBrlCurrentPct.toFixed(1)}% fora do Real`,
            description:
                Math.abs(diffPts) >= 0.5
                    ? `Sua exposição a moeda forte + cripto ${
                          diffPts > 0 ? 'cresceu' : 'recuou'
                      } ${Math.abs(diffPts).toFixed(1)} p.p. no período (antes ${nonBrlInitialPct.toFixed(1)}%).`
                    : `Sua proteção em moeda forte e criptoativos manteve-se estável em torno de ${nonBrlCurrentPct.toFixed(1)}%.`,
        });
    }

    return {
        period,
        periodLabel,
        hasEnoughData: monthlySeries.length >= 2,
        snapshotCount: windowSnapshots.length,
        startDate: firstSnap.date,
        endDate: lastSnap.date,
        spanMonths,
        summary: {
            initialTotal,
            currentTotal,
            netGrowthBRL,
            netGrowthPct,
            cagrAnnualizedPct,
            avgMonthlyGrowthBRL,
            medianMonthlyGrowthBRL,
            allTimeHighBRL: peakPoint.totalBRL,
            allTimeHighDate: peakPoint.date,
            drawdownFromHighPct,
            isAtAllTimeHigh,
            positiveMonths,
            negativeMonths,
            consistencyPct,
            longestWinStreak,
            bestMonth,
            worstMonth,
        },
        monthlySeries,
        accountPerformance,
        topContributor,
        fastestGrowingAccount,
        currencyExposure,
        strategyBuckets,
        diversification: {
            top1SharePct,
            top3SharePct,
            activeAccountsCount: activeAccounts.length,
            hhi,
            label: diversificationLabel,
        },
        milestone: {
            previousMilestone,
            nextMilestone,
            remainingBRL,
            progressPct,
            estimatedMonths,
            estimatedDateLabel,
        },
        projection12M: {
            linearTarget,
            compoundTarget,
            targetDateLabel,
        },
        highlights: highlights.slice(0, 4),
    };
}

export function buildWealthReportCSV(report: WealthReportData): string {
    const lines: string[] = [];
    lines.push('EVOLUCAO PATRIMONIAL MENSAL');
    lines.push('Mes,Data Snapshot,Patrimonio Total (BRL),Variacao Mensal (BRL),Variacao Mensal (%),Acumulado Periodo (%),BRL,Moeda Forte (BRL),Cripto (BRL)');

    for (const pt of report.monthlySeries) {
        lines.push(
            [
                `"${pt.fullLabel}"`,
                pt.date,
                pt.totalBRL.toFixed(2),
                pt.deltaBRL.toFixed(2),
                pt.deltaPct.toFixed(2),
                pt.cumulativePct.toFixed(2),
                pt.brlTotal.toFixed(2),
                pt.hardCurrencyTotal.toFixed(2),
                pt.cryptoTotal.toFixed(2),
            ].join(',')
        );
    }

    lines.push('');
    lines.push('DESEMPENHO POR CONTA');
    lines.push('Conta,Moeda,Saldo Inicial (BRL),Saldo Atual (BRL),Variacao (BRL),Variacao (%),Participacao Atual (%)');

    for (const acc of report.accountPerformance) {
        lines.push(
            [
                `"${acc.name.replace(/"/g, '""')}"`,
                acc.currency,
                acc.initialBRL.toFixed(2),
                acc.currentBRL.toFixed(2),
                acc.deltaBRL.toFixed(2),
                acc.deltaPct !== null ? acc.deltaPct.toFixed(2) : '',
                acc.sharePct.toFixed(2),
            ].join(',')
        );
    }

    return '\uFEFF' + lines.join('\n');
}

export function buildWealthReportMarkdown(
    report: WealthReportData,
    formatCurrency: (val: number) => string,
    privacyMode = false
): string {
    const money = (val: number) => (privacyMode ? '•••••' : formatCurrency(val));
    const sign = (val: number) => (val > 0 ? '+' : '');

    const lines: string[] = [
        `# Relatório de Evolução Patrimonial — ${report.periodLabel}`,
        `> Gerado em ${format(new Date(), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}`,
        '',
        '## Resumo Executivo',
        `- **Patrimônio Atual:** ${money(report.summary.currentTotal)}`,
        `- **Patrimônio Inicial:** ${money(report.summary.initialTotal)}`,
        `- **Evolução no Período:** ${sign(report.summary.netGrowthBRL)}${money(report.summary.netGrowthBRL)} (${sign(report.summary.netGrowthPct)}${report.summary.netGrowthPct.toFixed(2)}%)`,
        `- **Ritmo Médio Mensal:** ${sign(report.summary.avgMonthlyGrowthBRL)}${money(report.summary.avgMonthlyGrowthBRL)}/mês`,
        report.summary.cagrAnnualizedPct !== null
            ? `- **CAGR Anualizado:** ${sign(report.summary.cagrAnnualizedPct)}${report.summary.cagrAnnualizedPct.toFixed(1)}% a.a.`
            : null,
        `- **Consistência:** ${report.summary.positiveMonths}/${report.summary.positiveMonths + report.summary.negativeMonths} meses positivos (${report.summary.consistencyPct.toFixed(0)}%)`,
        '',
        '## Composição Estratégica',
        ...report.strategyBuckets.map(
            (b) =>
                `- **${b.label}:** ${b.currentPct.toFixed(1)}% (${money(b.currentBRL)}) | ${sign(b.deltaPctPoints)}${b.deltaPctPoints.toFixed(1)} p.p.`
        ),
        '',
        '## Próximo Marco & Projeção (+12M)',
        `- **Próximo Marco:** ${money(report.milestone.nextMilestone)} (${report.milestone.progressPct.toFixed(1)}% concluído${report.milestone.estimatedDateLabel ? `, ETA: ${report.milestone.estimatedDateLabel}` : ''})`,
        `- **Projeção Linear (+12M):** ${money(report.projection12M.linearTarget)}`,
        `- **Projeção Composta (+12M):** ${money(report.projection12M.compoundTarget)}`,
    ].filter((l): l is string => l !== null);

    return lines.join('\n');
}
