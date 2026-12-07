import { useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { useData } from '../../contexts/DataContext';
import { useCalendarData } from '../../hooks/useCalendarData';
import { CalendarHeader } from '../calendar/CalendarHeader';
import { CalendarGrid } from '../calendar/CalendarGrid';
import { CalendarMonthSummary } from '../calendar/CalendarMonthSummary';
import { FinancialItemModal } from '../calendar/FinancialItemModal';
import { RecurringTransactionsList } from './RecurringTransactionsList';
import { ImportDialog } from '../calendar/ImportDialog';
import { ConfirmDialog } from '../ui';
import { parseTransactionsCSV, parseXpCSV } from '../../lib/csvParser';

export function CalendarTab() {
    const {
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
        handleSubmit,
        handleImportTransactions,
        handleDelete,
        isConfirming,
        editingItem,
        data,
        confirmDialog,
        setConfirmDialog
    } = useCalendarData();

    const [view, setView] = useState('calendar');
    const [isImportDialogOpen, setIsImportDialogOpen] = useState(false);

    const [isRecurringModalOpen, setIsRecurringModalOpen] = useState(false);
    const [editingRule, setEditingRule] = useState(null);
    const [ruleFormData, setRuleFormData] = useState({
        title: '',
        amount: '',
        type: 'EXPENSE',
        categoryId: '',
        frequency: 'MONTHLY',
        startDate: format(new Date(), 'yyyy-MM-dd'),
        endDate: '',
        isVariable: false
    });

    const { addRecurringTransaction, updateRecurringTransaction, deleteRecurringTransaction } = useData();

    const handleAddClick = () => {
        if (view === 'calendar') {
            handleDayClick(new Date());
        } else {
            setEditingRule(null);
            setRuleFormData({
                title: '',
                amount: '',
                type: 'EXPENSE',
                categoryId: '',
                frequency: 'MONTHLY',
                startDate: format(new Date(), 'yyyy-MM-dd'),
                endDate: '',
                isVariable: false
            });
            setIsRecurringModalOpen(true);
        }
    };

    const handleEditRule = (rule) => {
        setEditingRule(rule);
        setRuleFormData({
            title: rule.title,
            amount: rule.amount,
            type: rule.type,
            categoryId: rule.categoryId || '',
            frequency: rule.frequency || 'MONTHLY',
            startDate: rule.startDate,
            endDate: rule.endDate || '',
            isVariable: rule.isVariable || false
        });
        setIsRecurringModalOpen(true);
    };

    const handleDeleteRule = (id) => {
        setConfirmDialog({
            title: 'Excluir regra recorrente',
            description: 'Tem certeza? TODOS os lançamentos passados e futuros vinculados a esta regra também serão excluídos.',
            confirmLabel: 'Excluir tudo',
            onConfirm: async () => {
                await deleteRecurringTransaction(id);
                toast.success('Regra recorrente excluída.');
            },
        });
    };

    const handleRuleSubmit = async (e) => {
        e.preventDefault();
        const amount = parseFloat(ruleFormData.amount);
        if (!Number.isFinite(amount) || amount <= 0) {
            toast.error('Informe um valor maior que zero.');
            return;
        }

        const commonData = {
            title: ruleFormData.title,
            amount,
            type: ruleFormData.type,
            categoryId: ruleFormData.categoryId,
            frequency: ruleFormData.frequency,
            startDate: ruleFormData.startDate,
            endDate: ruleFormData.endDate || null,
            isVariable: ruleFormData.isVariable,
            isRecurring: true
        };

        if (editingRule) {
            await updateRecurringTransaction(editingRule.id, commonData);
            toast.success('Regra atualizada!');
        } else {
            await addRecurringTransaction(commonData);
            toast.success('Regra recorrente criada!');
        }
        setIsRecurringModalOpen(false);
    };

    const onImport = async (file, source) => {
        let result = { transactions: [], errors: [] };

        if (source === 'c6') {
            const text = await file.text();
            result = parseTransactionsCSV(text);
        } else if (source === 'xp') {
            const text = await file.text();
            result = parseXpCSV(text);
        } else if (source === 'picpay') {
            // Lazy-load pdfjs-dist (~2.3 MB) only when user imports a PDF
            const { parsePicPayPDF } = await import('../../lib/picpayParser');
            result = await parsePicPayPDF(file);
        } else if (source === 'itau') {
            const { parseItauPDF } = await import('../../lib/itauParser');
            result = await parseItauPDF(file);
        }

        if (result.transactions.length > 0) {
            await handleImportTransactions(result.transactions);
        } else if (result.errors.length === 0) {
            toast.warning('Nenhuma transação encontrada neste arquivo. Verifique se o banco selecionado está correto.');
        }

        if (result.errors.length > 0) {
            console.error("Import Errors:", result.errors);
            toast.warning(`Importação concluída com ${result.errors.length} aviso(s).`);
        }
    };

    return (
        <div className="space-y-6">
            <Helmet>
                <title>Calendário - Precious</title>
                <meta name="description" content="Visualize e gerencie seus lançamentos financeiros mensais." />
            </Helmet>
            <CalendarHeader
                currentMonth={currentMonth}
                setCurrentMonth={setCurrentMonth}
                handleFileUpload={() => setIsImportDialogOpen(true)}
                onAdd={handleAddClick}
                view={view}
                setView={setView}
            />

            {view === 'calendar' ? (
                <>
                    <CalendarGrid
                        daysInMonth={daysInMonth}
                        currentMonth={currentMonth}
                        getItemsForDay={getItemsForDay}
                        onDayClick={handleDayClick}
                    />

                    <CalendarMonthSummary
                        monthlyFinancials={monthlyFinancials}
                        categories={data.categories}
                        onEdit={handleEditItem}
                        onDelete={handleDelete}
                    />

                    <FinancialItemModal
                        isOpen={isModalOpen}
                        onClose={() => setIsModalOpen(false)}
                        itemType={itemType}
                        setItemType={setItemType}
                        formData={formData}
                        setFormData={setFormData}
                        handleSubmit={handleSubmit}
                        isConfirming={isConfirming}
                        categories={data.categories}
                        editingItem={editingItem}
                    />
                </>
            ) : (
                <>
                    <RecurringTransactionsList
                        onEdit={handleEditRule}
                        onDelete={handleDeleteRule}
                    />

                    <FinancialItemModal
                        isOpen={isRecurringModalOpen}
                        onClose={() => setIsRecurringModalOpen(false)}
                        itemType="recurring"
                        setItemType={() => {}}
                        formData={ruleFormData}
                        setFormData={setRuleFormData}
                        handleSubmit={handleRuleSubmit}
                        categories={data.categories}
                        editingItem={editingRule}
                    />
                </>
            )}

            <ImportDialog
                isOpen={isImportDialogOpen}
                onClose={() => setIsImportDialogOpen(false)}
                onImport={onImport}
            />

            <ConfirmDialog
                isOpen={Boolean(confirmDialog)}
                onClose={() => setConfirmDialog(null)}
                onConfirm={confirmDialog?.onConfirm}
                title={confirmDialog?.title}
                description={confirmDialog?.description}
                confirmLabel={confirmDialog?.confirmLabel}
            />
        </div>
    );
}
