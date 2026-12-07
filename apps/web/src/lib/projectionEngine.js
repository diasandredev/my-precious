import { format, addMonths, parseISO, isValid } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { getFinancialsForMonth } from './financialPeriodUtils';

export const DEFAULT_CLASS_RATES = {
    Bank: 0.5,        // % a.m. (e.g., liquidez diária / conta remunerada)
    Investment: 1.0,  // % a.m.
    Crypto: 1.2,      // % a.m.
    Other: 0.5,       // % a.m.
};

function median(values) {
    if (!values.length) return 0;
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 0
        ? (sorted[mid - 1] + sorted[mid]) / 2
        : sorted[mid];
}

function getBucketKey(account) {
    if (!account) return 'Other';
    if (['BTC', 'ETH', 'BNB', 'XRP'].includes(account.currency) || account.type === 'Crypto') {
        return 'Crypto';
    }
    if (account.type === 'Investment') return 'Investment';
    if (account.type === 'Bank') return 'Bank';
    return 'Other';
}

export function getInitialBalancesByClass(latestSnapshot, accounts = []) {
    const buckets = { Bank: 0, Investment: 0, Crypto: 0, Other: 0 };
    if (!latestSnapshot) return buckets;

    const accMap = new Map(accounts.map((a) => [a.id, a]));
    for (const [accId, bal] of Object.entries(latestSnapshot.balances || {})) {
        const acc = accMap.get(accId);
        const currency = acc?.currency || 'BRL';
        const rate = currency !== 'BRL' ? (latestSnapshot.rates?.[currency] || 0) : 1;
        const val = (Number(bal) || 0) * rate;
        const bucket = getBucketKey(acc);
        buckets[bucket] += val;
    }
    return buckets;
}

export function calculateVariableExpensesStats(transactions = []) {
    // Group all historical variable (non-recurring) expenses by YYYY-MM
    const todayKey = format(new Date(), 'yyyy-MM');
    const byMonth = new Map();

    for (const t of transactions) {
        if (!t.date || t.type !== 'EXPENSE' || t.recurringTransactionId || t.fixedItemId) continue;
        const tDate = parseISO(t.date);
        if (!isValid(tDate)) continue;
        const key = format(tDate, 'yyyy-MM');
        // Exclude future months beyond today when building historical baseline
        if (key > todayKey) continue;
        byMonth.set(key, (byMonth.get(key) || 0) + (Number(t.amount) || 0));
    }

    // Take up to the 6 most recent active months (excluding partial current month if we have older months)
    const sortedKeys = [...byMonth.keys()].sort((a, b) => b.localeCompare(a));
    const closedKeys = sortedKeys.filter((k) => k < todayKey);
    const chosenKeys = (closedKeys.length >= 2 ? closedKeys : sortedKeys).slice(0, 6);
    const monthlyTotals = chosenKeys.map((k) => byMonth.get(k) || 0);

    const mean = monthlyTotals.length > 0
        ? monthlyTotals.reduce((a, b) => a + b, 0) / monthlyTotals.length
        : 0;
    const med = monthlyTotals.length >= 2 ? median(monthlyTotals) : mean;

    return {
        median: med,
        mean,
        monthlyTotals,
    };
}

function runScenario({
    startDate,
    initialBuckets,
    gapNet,
    horizonMonths,
    recurringTransactions,
    transactions,
    variableBaseline,
    extraMonthlyContribution,
    simulatedEvents,
    rateMode,
    flatRate,
    classRates,
    rateDelta = 0,
    variableMultiplier = 1,
    adjustForInflation = false,
    annualInflation = 4.5,
}) {
    const initialPrincipal =
        initialBuckets.Bank +
        initialBuckets.Investment +
        initialBuckets.Crypto +
        initialBuckets.Other;

    const buckets = { ...initialBuckets };
    // Apply remaining gap of current month to Bank (or Investment if Bank is 0)
    if (gapNet >= 0) {
        buckets.Investment += gapNet;
    } else {
        buckets.Bank += gapNet;
    }

    let runningBalance = initialPrincipal + gapNet;
    let accumulatedSavings = gapNet;
    let accumulatedYield = 0;

    const monthlyInflationRate = adjustForInflation
        ? Math.pow(1 + Math.max(0, annualInflation) / 100, 1 / 12) - 1
        : 0;

    const eventsByOffset = new Map();
    for (const ev of simulatedEvents || []) {
        const offset = Number(ev.monthOffset);
        if (!Number.isFinite(offset) || offset < 1 || offset > horizonMonths) continue;
        if (!eventsByOffset.has(offset)) eventsByOffset.set(offset, []);
        eventsByOffset.get(offset).push(ev);
    }

    const points = [
        {
            monthIndex: 0,
            month: format(startDate, 'MMM yy', { locale: ptBR }),
            fullMonth: format(startDate, "MMMM 'de' yyyy", { locale: ptBR }),
            initialPrincipal,
            accumulatedSavings,
            totalYield: 0,
            total: runningBalance,
            monthlyIncome: 0,
            monthlyFixedExpenses: 0,
            monthlyVariableExpenses: 0,
            monthlyEventsNet: 0,
            monthlyEvents: [],
            monthlyNetSavings: gapNet,
            monthlyYield: 0,
        },
    ];

    let currentDate = startDate;

    for (let i = 1; i <= horizonMonths; i++) {
        currentDate = addMonths(currentDate, 1);
        const financials = getFinancialsForMonth(currentDate, recurringTransactions, transactions);

        let income = 0;
        let fixedExpense = 0;
        let scheduledVariableExpense = 0;

        for (const f of financials) {
            const amt = Number(f.amount) || 0;
            if (f.type === 'INCOME') {
                income += amt;
            } else if (f.type === 'EXPENSE') {
                if (f.recurringTransactionId || f.fixedItemId || f.status === 'PROJECTED') {
                    fixedExpense += amt;
                } else {
                    scheduledVariableExpense += amt;
                }
            }
        }

        // Prevent double-counting: use max(already scheduled installments, adjusted variable baseline)
        const targetVariable = Math.max(0, variableBaseline * variableMultiplier);
        const projectedVariable = Math.max(scheduledVariableExpense, targetVariable);

        // Simulated one-off events for this month
        const monthEvents = eventsByOffset.get(i) || [];
        const eventsNet = monthEvents.reduce((sum, ev) => {
            const amt = Math.abs(Number(ev.amount) || 0);
            return sum + (ev.type === 'INCOME' ? amt : -amt);
        }, 0);

        const totalIncome = income + Math.max(0, extraMonthlyContribution);
        const totalExpense = fixedExpense + projectedVariable;
        const netSavings = totalIncome - totalExpense + eventsNet;

        // Yield calculation
        let yieldAmount = 0;
        if (rateMode === 'by-class') {
            for (const key of ['Bank', 'Investment', 'Crypto', 'Other']) {
                const bal = Math.max(0, buckets[key]);
                const effectiveRate = Math.max(0, (Number(classRates[key]) || 0) + rateDelta);
                const bucketYield = bal * (effectiveRate / 100);
                buckets[key] += bucketYield;
                yieldAmount += bucketYield;
            }
            // Route net savings to Investment if positive, or draw down Bank -> Investment -> Other -> Crypto
            if (netSavings >= 0) {
                buckets.Investment += netSavings;
            } else {
                let deficit = Math.abs(netSavings);
                for (const key of ['Bank', 'Investment', 'Other', 'Crypto']) {
                    if (deficit <= 0) break;
                    const take = Math.min(Math.max(0, buckets[key]), deficit);
                    buckets[key] -= take;
                    deficit -= take;
                }
                if (deficit > 0) {
                    buckets.Bank -= deficit;
                }
            }
            runningBalance = buckets.Bank + buckets.Investment + buckets.Crypto + buckets.Other;
        } else {
            const effectiveRate = Math.max(0, (Number(flatRate) || 0) + rateDelta);
            yieldAmount = Math.max(0, runningBalance) * (effectiveRate / 100);
            runningBalance += netSavings + yieldAmount;
        }

        accumulatedSavings += netSavings;
        accumulatedYield += yieldAmount;

        // Deflate to today's purchasing power if Real mode is active
        const deflator = adjustForInflation ? Math.pow(1 + monthlyInflationRate, i) : 1;

        points.push({
            monthIndex: i,
            month: format(currentDate, 'MMM yy', { locale: ptBR }),
            fullMonth: format(currentDate, "MMMM 'de' yyyy", { locale: ptBR }),
            initialPrincipal: initialPrincipal / deflator,
            accumulatedSavings: accumulatedSavings / deflator,
            totalYield: accumulatedYield / deflator,
            total: runningBalance / deflator,
            monthlyIncome: totalIncome / deflator,
            monthlyFixedExpenses: fixedExpense / deflator,
            monthlyVariableExpenses: projectedVariable / deflator,
            monthlyEventsNet: eventsNet / deflator,
            monthlyEvents: monthEvents,
            monthlyNetSavings: netSavings / deflator,
            monthlyYield: yieldAmount / deflator,
        });
    }

    return points;
}

export function buildFinancialProjection({
    snapshots = [],
    accounts = [],
    recurringTransactions = [],
    transactions = [],
    horizonMonths = 12,
    rateMode = 'by-class',
    flatRate = 1.0,
    classRates = DEFAULT_CLASS_RATES,
    variableAdjustmentPct = 0,
    extraMonthlyContribution = 0,
    adjustForInflation = false,
    annualInflation = 4.5,
    simulatedEvents = [],
    goalAmount = 0,
}) {
    const sortedSnapshots = [...snapshots].sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const latestSnapshot = sortedSnapshots[0];

    if (!latestSnapshot || !latestSnapshot.date) {
        return null;
    }

    const startDate = parseISO(latestSnapshot.date);
    if (!isValid(startDate)) return null;

    const initialBuckets = getInitialBalancesByClass(latestSnapshot, accounts);
    const initialTotal =
        initialBuckets.Bank + initialBuckets.Investment + initialBuckets.Crypto + initialBuckets.Other;

    const variableStats = calculateVariableExpensesStats(transactions);
    const adjustedVariableBaseline = variableStats.median * (1 + variableAdjustmentPct / 100);

    // Remaining gap in the snapshot's month
    const gapFinancials = getFinancialsForMonth(startDate, recurringTransactions, transactions);
    let gapIncome = 0;
    let gapExpense = 0;
    for (const item of gapFinancials) {
        const itemDate = item.date instanceof Date ? item.date : parseISO(item.date);
        if (isValid(itemDate) && itemDate > startDate) {
            if (item.type === 'INCOME') gapIncome += Number(item.amount) || 0;
            else if (item.type === 'EXPENSE') gapExpense += Number(item.amount) || 0;
        }
    }
    const gapNet = gapIncome - gapExpense;

    const sharedParams = {
        startDate,
        initialBuckets,
        gapNet,
        horizonMonths,
        recurringTransactions,
        transactions,
        variableBaseline: adjustedVariableBaseline,
        extraMonthlyContribution,
        simulatedEvents,
        rateMode,
        flatRate,
        classRates,
        adjustForInflation,
        annualInflation,
    };

    const basePoints = runScenario({ ...sharedParams, rateDelta: 0, variableMultiplier: 1 });
    const conservativePoints = runScenario({ ...sharedParams, rateDelta: -0.25, variableMultiplier: 1.1 });
    const optimisticPoints = runScenario({ ...sharedParams, rateDelta: 0.25, variableMultiplier: 0.9 });

    const dataPoints = basePoints.map((pt, idx) => ({
        ...pt,
        conservativeTotal: conservativePoints[idx].total,
        optimisticTotal: optimisticPoints[idx].total,
        scenarioBand: [conservativePoints[idx].total, optimisticPoints[idx].total],
    }));

    const futurePoints = dataPoints.slice(1);
    const lastPoint = dataPoints[dataPoints.length - 1];

    const avgMonthlyIncome =
        futurePoints.length > 0
            ? futurePoints.reduce((s, p) => s + p.monthlyIncome, 0) / futurePoints.length
            : 0;
    const avgMonthlyFixed =
        futurePoints.length > 0
            ? futurePoints.reduce((s, p) => s + p.monthlyFixedExpenses, 0) / futurePoints.length
            : 0;
    const avgMonthlyVariable =
        futurePoints.length > 0
            ? futurePoints.reduce((s, p) => s + p.monthlyVariableExpenses, 0) / futurePoints.length
            : 0;
    const avgMonthlyExpense = avgMonthlyFixed + avgMonthlyVariable;

    const endPassiveIncome = lastPoint?.monthlyYield || 0;
    const passiveCoveragePct = avgMonthlyExpense > 0 ? (endPassiveIncome / avgMonthlyExpense) * 100 : 0;

    // Goal tracking across scenarios
    let goalInfo = null;
    if (goalAmount > 0) {
        const findHit = (pts, key = 'total') => pts.find((p) => p[key] >= goalAmount) || null;
        const baseHit = findHit(dataPoints, 'total');
        const optimisticHit = findHit(dataPoints, 'optimisticTotal');
        const conservativeHit = findHit(dataPoints, 'conservativeTotal');
        goalInfo = {
            target: goalAmount,
            progressPct: Math.min(100, (initialTotal / goalAmount) * 100),
            alreadyReached: initialTotal >= goalAmount,
            baseHit,
            optimisticHit,
            conservativeHit,
        };
    }

    return {
        dataPoints,
        initialBuckets,
        initialTotal,
        latestSnapshotDate: latestSnapshot.date,
        variableStats,
        adjustedVariableBaseline,
        avgMonthlyIncome,
        avgMonthlyFixed,
        avgMonthlyVariable,
        avgMonthlyExpense,
        endTotal: lastPoint?.total || initialTotal,
        endConservative: lastPoint?.conservativeTotal || initialTotal,
        endOptimistic: lastPoint?.optimisticTotal || initialTotal,
        endTotalYield: lastPoint?.totalYield || 0,
        endAccumulatedSavings: lastPoint?.accumulatedSavings || 0,
        endPassiveIncome,
        passiveCoveragePct,
        goalInfo,
    };
}
