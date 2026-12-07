import { useMemo } from 'react';
import { useData } from '../../contexts/DataContext';
import { Card } from '../ui/Card';
import { Edit2, Trash2, Repeat, ArrowUp, ArrowDown } from 'lucide-react';
import { getIcon } from '../../lib/icons';

export function RecurringTransactionsList({ onEdit, onDelete }) {
    const { data, formatCurrency } = useData();
    const recurringItems = data.recurringTransactions || [];

    const categoryMap = useMemo(
        () => new Map((data.categories || []).map(c => [c.id, c])),
        [data.categories]
    );

    const stats = useMemo(() => {
        let income = 0;
        let expenses = 0;

        recurringItems.forEach(item => {
            const amount = Number(item.amount) || 0;
            let monthlyAmount = amount;
            if (item.frequency === 'WEEKLY') monthlyAmount = amount * 4;
            if (item.frequency === 'BIWEEKLY') monthlyAmount = amount * 2;
            if (item.frequency === 'YEARLY') monthlyAmount = amount / 12;

            if (item.type === 'INCOME') {
                income += monthlyAmount;
            } else {
                expenses += monthlyAmount;
            }
        });

        return { income, expenses, total: income - expenses };
    }, [recurringItems]);

    return (
        <div className="space-y-6">
            {/* Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Card className="p-4 flex items-center justify-between border-l-4 border-l-emerald-500 rounded-2xl">
                    <div>
                        <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Receitas Mensais</p>
                        <p className="text-xl font-bold font-mono text-emerald-600 mt-1">+{formatCurrency(stats.income)}</p>
                    </div>
                    <div className="bg-emerald-50 p-2 rounded-full">
                        <ArrowUp size={20} className="text-emerald-600" />
                    </div>
                </Card>
                <Card className="p-4 flex items-center justify-between border-l-4 border-l-rose-500 rounded-2xl">
                    <div>
                        <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Despesas Mensais</p>
                        <p className="text-xl font-bold font-mono text-rose-600 mt-1">-{formatCurrency(stats.expenses)}</p>
                    </div>
                    <div className="bg-rose-50 p-2 rounded-full">
                        <ArrowDown size={20} className="text-rose-600" />
                    </div>
                </Card>
                <Card className="p-4 flex items-center justify-between border-l-4 border-l-slate-700 rounded-2xl">
                    <div>
                        <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Saldo Recorrente</p>
                        <p className={`text-xl font-bold font-mono mt-1 ${stats.total >= 0 ? 'text-slate-900' : 'text-rose-600'}`}>
                            {formatCurrency(stats.total)}
                        </p>
                    </div>
                    <div className="bg-slate-100 p-2 rounded-full">
                        <Repeat size={20} className="text-slate-600" />
                    </div>
                </Card>
            </div>

            {/* Recurring Rules Table */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-x-auto">
                <table className="w-full text-sm text-left min-w-[600px]">
                    <thead className="bg-slate-50 text-slate-600 font-semibold text-xs uppercase tracking-wider border-b border-slate-100">
                        <tr>
                            <th className="px-6 py-3 w-12"></th>
                            <th className="px-6 py-3">Descrição</th>
                            <th className="px-6 py-3">Frequência</th>
                            <th className="px-6 py-3">Início</th>
                            <th className="px-6 py-3 text-right">Valor</th>
                            <th className="px-6 py-3 w-24 text-right">Ações</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {recurringItems.length === 0 ? (
                            <tr>
                                <td colSpan="6" className="px-6 py-8 text-center text-slate-500">
                                    Nenhuma regra recorrente cadastrada. Clique em &ldquo;Nova Regra&rdquo; para começar.
                                </td>
                            </tr>
                        ) : (
                            recurringItems.map(item => {
                                const category = categoryMap.get(item.categoryId);
                                const Icon = getIcon(category?.icon || 'Tag');
                                const baseColor = (category?.color || '#64748b').slice(0, 7);

                                return (
                                    <tr key={item.id} className="hover:bg-slate-50/60 group transition-colors">
                                        <td className="px-6 py-4">
                                            <div
                                                className="w-8 h-8 rounded-full flex items-center justify-center shrink-0"
                                                style={{ backgroundColor: `${baseColor}20` }}
                                            >
                                                <Icon size={14} style={{ color: baseColor }} />
                                            </div>
                                        </td>
                                        <td className="px-6 py-4">
                                            <div className="font-semibold text-slate-900">{item.title}</div>
                                            <div className="text-xs text-slate-500">{category?.name || 'Sem categoria'}</div>
                                        </td>
                                        <td className="px-6 py-4">
                                            <span className="inline-flex items-center px-2 py-1 rounded-md bg-slate-100 text-xs font-medium text-slate-700">
                                                {{
                                                    'MONTHLY': 'Mensal',
                                                    'YEARLY': 'Anual',
                                                    'WEEKLY': 'Semanal',
                                                    'BIWEEKLY': 'Quinzenal',
                                                    'LAST_BUSINESS_DAY_OF_MONTH': 'Último dia útil'
                                                }[item.frequency] || item.frequency}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4 text-slate-600 font-mono text-xs">
                                            {item.startDate ? item.startDate.split('-').reverse().join('/') : '-'}
                                        </td>
                                        <td className="px-6 py-4 text-right font-mono font-semibold">
                                            <div className={item.type === 'INCOME' ? 'text-emerald-600' : 'text-rose-600'}>
                                                {item.type === 'INCOME' ? '+' : '-'}{formatCurrency(item.amount)}
                                            </div>
                                            {item.isVariable && (
                                                <span className="text-[10px] text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded uppercase tracking-wide font-sans">Variável</span>
                                            )}
                                        </td>
                                        <td className="px-6 py-4 text-right">
                                            <div className="flex items-center justify-end gap-1 opacity-100 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 transition-opacity">
                                                <button
                                                    type="button"
                                                    onClick={() => onEdit(item)}
                                                    className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                                                    title="Editar regra"
                                                    aria-label={`Editar ${item.title}`}
                                                >
                                                    <Edit2 size={14} />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => onDelete(item.id)}
                                                    className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors"
                                                    title="Excluir regra"
                                                    aria-label={`Excluir ${item.title}`}
                                                >
                                                    <Trash2 size={14} />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
