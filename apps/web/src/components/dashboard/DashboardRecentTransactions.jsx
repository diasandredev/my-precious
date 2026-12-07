import { useMemo } from 'react';
import { format } from 'date-fns';
import { cn } from '../../lib/utils';
import { getIcon } from '../../lib/icons';

const MAX_RECENT_ITEMS = 40;

const parseLocalDate = (dateStr) => {
    if (!dateStr) return new Date();
    const [year, month, day] = dateStr.split('-').map(Number);
    return new Date(year, month - 1, day);
};

export function DashboardRecentTransactions({ transactions, categories, formatCurrency, className }) {
    return (
        <div className={cn("flex flex-col h-full bg-white/95 overflow-hidden", className)}>
            <div className="pt-6 px-6 pb-4 border-b border-slate-100/80 flex items-center justify-between shrink-0 bg-white/60 backdrop-blur-xs">
                <div>
                    <h3 className="text-base font-bold text-slate-900">Transações Recentes</h3>
                    <p className="text-xs text-slate-500">Fluxo recente &amp; projetado</p>
                </div>
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider bg-slate-100 px-2 py-0.5 rounded-md">
                    Recentes
                </span>
            </div>

            <div className="space-y-4 overflow-y-auto flex-1 px-6 py-4 custom-scrollbar">
                <TransactionList transactions={transactions} categories={categories} formatCurrency={formatCurrency} />
            </div>
        </div>
    );
}

function TransactionList({ transactions, categories, formatCurrency }) {
    const categoryMap = useMemo(
        () => new Map((categories || []).map(c => [c.id, c])),
        [categories]
    );

    const groupedEntries = useMemo(() => {
        if (!transactions || transactions.length === 0) return [];

        const today = new Date();
        const endOfNextMonth = new Date(today.getFullYear(), today.getMonth() + 2, 0);

        const todayDate = new Date();
        todayDate.setHours(0, 0, 0, 0);
        const yesterdayDate = new Date(todayDate);
        yesterdayDate.setDate(yesterdayDate.getDate() - 1);

        const todayTs = todayDate.getTime();
        const yesterdayTs = yesterdayDate.getTime();

        const sorted = transactions
            .filter(t => t.date && parseLocalDate(t.date) <= endOfNextMonth)
            .sort((a, b) => String(b.date).localeCompare(String(a.date)))
            .slice(0, MAX_RECENT_ITEMS);

        const grouped = {};
        for (const t of sorted) {
            const d = parseLocalDate(t.date);
            const ts = d.getTime();
            let key = format(d, 'dd/MM/yyyy');
            if (ts === todayTs) key = 'HOJE';
            else if (ts === yesterdayTs) key = 'ONTEM';

            if (!grouped[key]) grouped[key] = [];
            grouped[key].push(t);
        }

        return Object.entries(grouped);
    }, [transactions]);

    if (groupedEntries.length === 0) {
        return <p className="text-sm text-slate-500 text-center py-8">Nenhuma transação recente.</p>;
    }

    return groupedEntries.map(([label, items]) => (
        <div key={label}>
            <div className="text-xs font-semibold text-slate-500 uppercase mb-3">{label}</div>
            <div className="space-y-4">
                {items.map(t => {
                    const category = categoryMap.get(t.categoryId);
                    const Icon = category?.icon ? getIcon(category.icon) : null;
                    const color = category?.color || (t.type === 'INCOME' ? '#10b981' : '#3b82f6');
                    const tDate = parseLocalDate(t.date);

                    return (
                        <TransactionItem
                            key={t.id}
                            icon={
                                Icon ? (
                                    <div
                                        className="w-8 h-8 rounded-full flex items-center justify-center shrink-0"
                                        style={{ backgroundColor: `${color.slice(0, 7)}20`, color }}
                                    >
                                        <Icon size={16} />
                                    </div>
                                ) : (
                                    <div className={cn(
                                        "w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs shrink-0",
                                        t.type === 'INCOME' ? "bg-emerald-100 text-emerald-600" : "bg-blue-100 text-blue-600"
                                    )}>
                                        {(t.title || 'TR').substring(0, 2).toUpperCase()}
                                    </div>
                                )
                            }
                            title={t.title}
                            subtitle={format(tDate, 'dd/MM/yyyy')}
                            amountDisplay={formatCurrency ? (t.type === 'EXPENSE' ? '-' : '+') + formatCurrency(t.amount) : `${t.amount}`}
                            amountColor={t.type === 'INCOME' ? "text-emerald-600" : "text-slate-900"}
                            type={t.type}
                            status={t.status}
                        />
                    );
                })}
            </div>
        </div>
    ));
}

function TransactionItem({ icon, title, subtitle, amountDisplay, amountColor, type, status }) {
    const statusLabel = status === 'PROJECTED' ? 'Projetado' : status === 'PENDING' ? 'Pendente' : 'Confirmado';
    const typeLabel = type === 'INCOME' ? 'Receita' : 'Despesa';

    return (
        <div className="flex items-center justify-between gap-3 group">
            <div className="flex items-center gap-3 min-w-0 flex-1">
                {icon}
                <div className="min-w-0 flex-1">
                    <h4 className="text-sm font-bold text-slate-900 truncate" title={title}>{title}</h4>
                    <p className="text-xs text-slate-500">{subtitle}</p>
                </div>
            </div>
            <div className="text-right shrink-0">
                <p className={cn("text-sm font-bold font-mono", amountColor)}>{amountDisplay}</p>
                <div className="flex items-center justify-end gap-1">
                    <p className="text-[11px] text-slate-500">{typeLabel}</p>
                    <span className="text-[11px] text-slate-300">•</span>
                    <p className={cn(
                        "text-[11px] font-medium",
                        status === 'PROJECTED' || status === 'PENDING' ? "text-amber-600" : "text-emerald-600"
                    )}>
                        {statusLabel}
                    </p>
                </div>
            </div>
        </div>
    );
}
