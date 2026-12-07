import { useState, useMemo, useCallback } from 'react';
import { format, startOfMonth, endOfMonth, eachDayOfInterval, isValid, startOfWeek, endOfWeek } from 'date-fns';
import { toast } from 'sonner';
import { useData } from '../contexts/DataContext';
import { getFinancialsForMonth } from '../lib/financialPeriodUtils';
import { categorizeTransaction } from '../lib/categorizer';

export function useCalendarData() {
    const { data, addRecurringTransaction, updateRecurringTransaction, skipRecurringTransaction, addTransaction, updateTransaction, deleteTransaction, syncData } = useData();
    const [currentMonth, setCurrentMonth] = useState(new Date());
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [itemType, setItemType] = useState('one-time');
    const [editingItem, setEditingItem] = useState(null);
    const [isConfirming, setIsConfirming] = useState(false);
    const [confirmDialog, setConfirmDialog] = useState(null);

    const [formData, setFormData] = useState({
        title: '',
        amount: '',
        type: 'EXPENSE',
        date: format(new Date(), 'yyyy-MM-dd'),
        categoryId: '',
        // Recurring specific
        frequency: 'MONTHLY',
        startDate: format(new Date(), 'yyyy-MM-dd'),
        endDate: '',
        isVariable: false,
        status: 'CONFIRMED'
    });

    // ... (Memo hooks same as before)
    const daysInMonth = useMemo(() => {
        const start = startOfWeek(startOfMonth(currentMonth));
        const end = endOfWeek(endOfMonth(currentMonth));
        return eachDayOfInterval({ start, end });
    }, [currentMonth]);

    const financialsHistory = useMemo(() => {
        return getFinancialsForMonth(currentMonth, data.recurringTransactions, data.transactions);
    }, [currentMonth, data.recurringTransactions, data.transactions]);

    // Pre-group items by YYYY-MM-DD for O(1) calendar cell lookup
    const itemsByDayMap = useMemo(() => {
        const map = new Map();
        for (const item of financialsHistory) {
            if (!isValid(item.date)) continue;
            const key = format(item.date, 'yyyy-MM-dd');
            if (!map.has(key)) map.set(key, []);
            map.get(key).push(item);
        }
        return map;
    }, [financialsHistory]);

    const monthlyFinancials = useMemo(() => {
        const income = financialsHistory.filter(i => i.type === 'INCOME').reduce((acc, i) => acc + i.amount, 0);
        const expense = financialsHistory.filter(i => i.type === 'EXPENSE').reduce((acc, i) => acc + i.amount, 0);
        return {
            history: financialsHistory,
            income,
            expense,
            balance: income - expense
        };
    }, [financialsHistory]);

    const getItemsForDay = useCallback((day) => {
        return itemsByDayMap.get(format(day, 'yyyy-MM-dd')) || [];
    }, [itemsByDayMap]);

    // Handlers
    const handleDayClick = (day) => {
        setFormData({
            title: '',
            amount: '',
            type: 'EXPENSE',
            date: format(day, 'yyyy-MM-dd'),
            categoryId: '',
            frequency: 'MONTHLY',
            startDate: format(day, 'yyyy-MM-dd'),
            endDate: '',
            isVariable: false,
            status: 'CONFIRMED'
        });
        setEditingItem(null);
        setItemType('one-time');
        setIsConfirming(false);
        setIsModalOpen(true);
    };

    const handleEditItem = (item) => {
        setEditingItem(item);

        // Identify if it's a Child (Linked to Recurring)
        const isChild = !!(item.recurringTransactionId || item.fixedItemId);

        // If it's a Child, we force it to be treated as "one-time" (instance) mode, but restricted.
        // If it's a "Definition" (e.g. clicked from a list of definitions?), we handle that separately (but calendar only shows instances).

        setItemType(item.isRecurring && !isChild ? 'recurring' : 'one-time'); // Calendar items effectively one-time instances unless strictly a definition obj

        // User Rule: "Child transactions just have confirm action"
        // If it's a Child (Projected OR Realized), we treat it as "Confirming" logic usually?
        // Actually: 
        // - Projected: Needs Confirmation (isConfirming = true).
        // - Realized (PAID): Already confirmed. User can VIEW details. Can they edit? 
        //   User said: "nao deve ser possivel editar uma transacao filha... caso contrario só confirmar para mudar o status para pago."
        //   "Confirmar" implies changing status. If already PAID, maybe just View? 
        //   Let's treat Realized Children as "Confirming" mode too (Read Only fields), but maybe button says "Update" or "Save".
        //   Let's use `isConfirming` to trigger the Read-Only state in the modal.

        setIsConfirming(item.status === 'PROJECTED');

        // item.date comes from financialPeriodUtils which returns Date objects.
        // We must format it to yyyy-MM-dd for HTML date inputs.
        const dateStr = isValid(item.date) ? format(item.date, 'yyyy-MM-dd') : '';
        const startDateStr = item.startDate ? (item.startDate instanceof Date ? format(item.startDate, 'yyyy-MM-dd') : item.startDate) : dateStr;

        setFormData({
            title: item.title || item.name || '', // Inherited from Parent (or saved in transaction)
            amount: item.amount.toString(),
            type: item.type,
            date: dateStr,
            categoryId: item.categoryId || '',
            frequency: item.frequency || 'MONTHLY',
            startDate: startDateStr,
            endDate: item.endDate || '',
            isVariable: item.isVariable || false,
            status: item.status === 'PROJECTED' ? 'CONFIRMED' : (item.status || 'CONFIRMED')
        });
        setIsModalOpen(true);
    };

    const handleDelete = (item) => {
        setConfirmDialog({
            title: 'Excluir lançamento',
            description: item.status === 'PROJECTED'
                ? `Deseja pular a ocorrência projetada "${item.title || item.name}" nesta data?`
                : `Tem certeza que deseja excluir "${item.title || item.name}"?`,
            confirmLabel: item.status === 'PROJECTED' ? 'Pular ocorrência' : 'Excluir',
            onConfirm: async () => {
                if (item.status === 'PROJECTED' && item.recurringTransactionId) {
                    const dateStr = format(item.date, 'yyyy-MM-dd');
                    await skipRecurringTransaction(item.recurringTransactionId, dateStr);
                } else {
                    await deleteTransaction(item.id);
                }
                setIsModalOpen(false);
                toast.success('Lançamento removido.');
            },
        });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        const amount = parseFloat(formData.amount);
        if (!Number.isFinite(amount) || amount <= 0) {
            toast.error('Informe um valor maior que zero.');
            return;
        }

        const commonData = {
            title: formData.title,
            amount: amount,
            type: formData.type,
            categoryId: formData.categoryId,
            status: formData.status
        };

        try {
            if (editingItem) {
                if (editingItem.isRecurring || editingItem.recurringTransactionId || editingItem.fixedItemId) {
                    // Update Recurring Definition OR Transaction?
                    // If editing a PROJECTION, usually we want to "Edit this Instance" -> Create Real Transaction
                    // OR "Edit Series" -> Update Recurring Def.

                    // Current simplified flow: If specific instance edit, we likely convert to Transaction.
                    // But if the modal has "Frequency" fields, it implies editing the series.

                    // Let's assume if itemType === 'recurring', we are editing the series logic.
                    if (itemType === 'recurring') {
                        // We need the ID of the definition
                        const defId = editingItem.recurringTransactionId || editingItem.fixedItemId || editingItem.id;
                        await updateRecurringTransaction(defId, {
                            ...commonData,
                            frequency: formData.frequency,
                            startDate: formData.startDate,
                            endDate: formData.endDate || null,
                            isVariable: formData.isVariable
                        });
                    } else {
                        // Editing a specific instance (converting projection to transaction or updating transaction)
                        if (editingItem.status === 'PROJECTED') {
                            await addTransaction({
                                ...commonData,
                                date: formData.date,
                                recurringTransactionId: editingItem.recurringTransactionId,
                                status: formData.status // Use user selection (was hardcoded 'PAID'/'CONFIRMED' before)
                            });

                            // Important: Skip the original projection date to prevent duplication
                            // The new transaction replaces this specific occurrence.
                            // calculated date from editingItem might be Date object or string
                            const originalDateStr = isValid(editingItem.date)
                                ? format(editingItem.date, 'yyyy-MM-dd')
                                : editingItem.date;

                            if (editingItem.recurringTransactionId) {
                                await skipRecurringTransaction(editingItem.recurringTransactionId, originalDateStr);
                            }
                        } else {
                            await updateTransaction(editingItem.id, {
                                ...commonData,
                                date: formData.date
                            });
                        }
                    }
                } else {
                    // Update One-time (Transaction)
                    await updateTransaction(editingItem.id, {
                        ...commonData,
                        date: formData.date
                    });
                }
            } else {
                // Create New
                if (itemType === 'recurring') {
                    await addRecurringTransaction({
                        ...commonData,
                        isRecurring: true,
                        frequency: formData.frequency,
                        startDate: formData.startDate,
                        endDate: formData.endDate || null,
                        isVariable: formData.isVariable
                    });
                } else {
                    await addTransaction({
                        ...commonData,
                        date: formData.date,
                        status: formData.status // Use user selection
                    });
                }
            }
            setIsModalOpen(false);
            toast.success(editingItem ? 'Lançamento atualizado!' : 'Lançamento adicionado!');
        } catch (error) {
            console.error("Error saving item:", error);
            toast.error('Falha ao salvar lançamento.');
        }
    };

    // Deterministic hash ID including time & per-file occurrence index to avoid same-day collisions
    const generateTransactionHash = (t, occurrenceIndex = 0) => {
        const suffix = occurrenceIndex > 0 ? `|${occurrenceIndex}` : '';
        const rawString = `${t.date}|${t.time || ''}|${t.description.trim()}|${Math.abs(t.amount).toFixed(2)}|${t.cardLastDigits || ''}|${t.installment || ''}|${t.cardName || ''}${suffix}`;
        let hash = 0;
        for (let i = 0; i < rawString.length; i++) {
            const char = rawString.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash = hash & hash;
        }
        return `hash_${Math.abs(hash).toString(16)}`;
    };

    const handleImportTransactions = async (transactions) => {
        let importedCount = 0;
        let skippedCount = 0;

        try {
            const existingIds = new Set((data.transactions || []).map(t => t.id));
            const seenInFile = new Map();

            for (const t of transactions) {
                const tupleKey = `${t.date}|${t.time || ''}|${t.description.trim()}|${Math.abs(t.amount).toFixed(2)}`;
                const occurrence = seenInFile.get(tupleKey) || 0;
                seenInFile.set(tupleKey, occurrence + 1);

                const hashId = generateTransactionHash(t, occurrence);

                if (existingIds.has(hashId)) {
                    skippedCount++;
                    continue;
                }
                existingIds.add(hashId);

                const categoryId = categorizeTransaction(t.description, t.categoryOriginal || t.description, data.categories || []);

                await addTransaction({
                    id: hashId,
                    title: t.description,
                    amount: Math.abs(t.amount),
                    type: t.type || 'EXPENSE',
                    date: t.date,
                    categoryId: categoryId || 'cat_other',
                    status: 'CONFIRMED',
                    cardName: t.cardName || null,
                    cardLastDigits: t.cardLastDigits || null,
                    installment: t.installment || null
                }, { autoSync: false });
                importedCount++;
            }

            if (importedCount > 0 && syncData) {
                syncData();
            }

            const msg = skippedCount > 0
                ? `${importedCount} transações importadas (${skippedCount} duplicadas ignoradas).`
                : `${importedCount} transações importadas com sucesso!`;
            toast.success(msg);
        } catch (error) {
            console.error('Import logic error:', error);
            toast.error('Falha ao processar os dados importados.');
        }
    };

    return {
        currentMonth,
        setCurrentMonth,
        daysInMonth,
        getItemsForDay,
        monthlyFinancials,
        isModalOpen,
        setIsModalOpen,
        itemType,
        setItemType,
        formData,
        setFormData,
        handleDayClick,
        handleEditItem,
        handleDelete,
        handleSubmit,
        handleImportTransactions,
        isConfirming,
        editingItem,
        data,
        confirmDialog,
        setConfirmDialog
    };
}
