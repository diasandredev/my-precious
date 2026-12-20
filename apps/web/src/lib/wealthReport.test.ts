import { describe, it, expect } from 'vitest';
import {
    generateWealthReport,
    buildWealthReportCSV,
    buildWealthReportMarkdown,
    type ReportAccount,
    type ReportSnapshot,
} from './wealthReport';

const accounts: ReportAccount[] = [
    { id: 'acc_brl', name: 'Nubank', type: 'Investment', currency: 'BRL' },
    { id: 'acc_usd', name: 'Nomad', type: 'Checking', currency: 'USD' },
    { id: 'acc_btc', name: 'Cold Wallet', type: 'Crypto', currency: 'BTC' },
];

const snapshots: ReportSnapshot[] = [
    {
        id: 's1',
        date: '2025-11-30',
        balances: { acc_brl: 50_000, acc_usd: 2_000, acc_btc: 0.1 },
        rates: { USD: 5.0, BTC: 300_000 },
    },
    {
        id: 's2',
        date: '2026-03-31',
        balances: { acc_brl: 60_000, acc_usd: 3_000, acc_btc: 0.1 },
        rates: { USD: 5.2, BTC: 350_000 },
    },
    {
        id: 's3',
        date: '2026-07-31',
        balances: { acc_brl: 70_000, acc_usd: 3_500, acc_btc: 0.12 },
        rates: { USD: 5.4, BTC: 320_000 },
    },
    {
        id: 's4',
        date: '2026-11-30',
        balances: { acc_brl: 85_000, acc_usd: 4_000, acc_btc: 0.15 },
        rates: { USD: 5.5, BTC: 400_000 },
    },
];

describe('generateWealthReport', () => {
    it('computes 12M net worth evolution, CAGR, strategy buckets, and milestones', () => {
        const report = generateWealthReport(snapshots, accounts, '12M');

        expect(report.hasEnoughData).toBe(true);
        expect(report.monthlySeries).toHaveLength(4);

        // Initial: 50k + 2k*5 (10k) + 0.1*300k (30k) = 90k
        expect(report.summary.initialTotal).toBe(90_000);
        // Current: 85k + 4k*5.5 (22k) + 0.15*400k (60k) = 167k
        expect(report.summary.currentTotal).toBe(167_000);
        expect(report.summary.netGrowthBRL).toBe(77_000);
        expect(report.summary.isAtAllTimeHigh).toBe(true);
        expect(report.summary.positiveMonths).toBe(3);
        expect(report.summary.longestWinStreak).toBe(3);
        expect(report.summary.cagrAnnualizedPct).not.toBeNull();

        // Next milestone after 167k is 200k
        expect(report.milestone.previousMilestone).toBe(150_000);
        expect(report.milestone.nextMilestone).toBe(200_000);
        expect(report.milestone.remainingBRL).toBe(33_000);
        expect(report.milestone.estimatedMonths).toBeGreaterThan(0);

        // Strategy buckets: BRL, HARD_CURRENCY, CRYPTO
        expect(report.strategyBuckets.map((b) => b.key)).toEqual([
            'BRL',
            'HARD_CURRENCY',
            'CRYPTO',
        ]);

        // Top contributor should be Nubank (+35k)
        expect(report.topContributor?.id).toBe('acc_brl');
        expect(report.highlights.length).toBeGreaterThan(0);
    });

    it('handles empty snapshots gracefully', () => {
        const report = generateWealthReport([], accounts, '12M');
        expect(report.hasEnoughData).toBe(false);
        expect(report.monthlySeries).toHaveLength(0);
        expect(report.summary.currentTotal).toBe(0);
    });

    it('generates CSV and Privacy-aware Markdown exports', () => {
        const report = generateWealthReport(snapshots, accounts, '12M');
        const csv = buildWealthReportCSV(report);
        expect(csv).toContain('EVOLUCAO PATRIMONIAL MENSAL');
        expect(csv).toContain('Nubank');

        const mdPrivate = buildWealthReportMarkdown(report, (v) => `R$ ${v}`, true);
        expect(mdPrivate).toContain('•••••');
        expect(mdPrivate).not.toContain('167000');
    });
});
