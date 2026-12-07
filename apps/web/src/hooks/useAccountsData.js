import { useState, useMemo } from 'react';
import { useData } from '../contexts/DataContext';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { fetchExchangeRates } from '../lib/currency';

export function useAccountsData() {
    const { data, addAccount, updateAccount, deleteAccount, addSnapshot, deleteSnapshot, formatCurrency } = useData();
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingAccount, setEditingAccount] = useState(null);
    const [isLoadingRates, setIsLoadingRates] = useState(false);
    const [confirmDialog, setConfirmDialog] = useState(null);

    // Balance update state (store raw strings so decimals like "0.05" and "0" can be typed cleanly)
    const [isUpdateMode, setIsUpdateMode] = useState(false);
    const [selectedDate, setSelectedDate] = useState(format(new Date(), 'yyyy-MM-dd'));
    const [newBalances, setNewBalances] = useState({});

    // History Pagination
    const [historyPage, setHistoryPage] = useState(1);
    const ITEMS_PER_PAGE = 10;

    const [formData, setFormData] = useState({
        name: '',
        type: 'Bank',
        currency: 'BRL'
    });

    const sortedSnapshots = useMemo(() => {
        return [...data.snapshots].sort((a, b) => String(b.date).localeCompare(String(a.date)));
    }, [data.snapshots]);

    const latestRates = useMemo(() => {
        return sortedSnapshots[0] ? sortedSnapshots[0].rates || {} : {};
    }, [sortedSnapshots]);

    const latestBalances = useMemo(() => {
        return sortedSnapshots[0] ? sortedSnapshots[0].balances || {} : {};
    }, [sortedSnapshots]);

    const totalNetWorth = useMemo(() => {
        return Object.entries(latestBalances).reduce((total, [accountId, balance]) => {
            const account = data.accounts.find(a => a.id === accountId);
            if (!account) return total;

            const currency = account.currency || 'BRL';
            let rate = 1;
            if (currency !== 'BRL') {
                rate = latestRates[currency] || 0;
            }
            return total + (balance * rate);
        }, 0);
    }, [latestBalances, data.accounts, latestRates]);

    const totalPages = Math.max(1, Math.ceil(sortedSnapshots.length / ITEMS_PER_PAGE));
    const safeHistoryPage = Math.min(historyPage, totalPages);

    const visibleSnapshots = useMemo(() => {
        const start = (safeHistoryPage - 1) * ITEMS_PER_PAGE;
        return sortedSnapshots.slice(start, start + ITEMS_PER_PAGE);
    }, [sortedSnapshots, safeHistoryPage]);

    const toStringBalances = (balancesObj = {}) => {
        const out = {};
        for (const [k, v] of Object.entries(balancesObj)) {
            out[k] = v === null || v === undefined ? '' : String(v);
        }
        return out;
    };

    const handleOpenModal = (account = null) => {
        if (account) {
            setEditingAccount(account);
            setFormData({ name: account.name, type: account.type, currency: account.currency });
        } else {
            setEditingAccount(null);
            setFormData({ name: '', type: 'Bank', currency: 'BRL' });
        }
        setIsModalOpen(true);
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        if (editingAccount) {
            updateAccount(editingAccount.id, formData);
            toast.success('Conta atualizada!');
        } else {
            addAccount(formData);
            toast.success('Conta criada!');
        }
        setIsModalOpen(false);
    };

    const handleDelete = (id) => {
        const account = data.accounts.find(a => a.id === id);
        setConfirmDialog({
            title: 'Excluir conta',
            description: `Tem certeza que deseja excluir a conta "${account?.name || ''}"?`,
            confirmLabel: 'Excluir',
            onConfirm: () => {
                deleteAccount(id);
                toast.success('Conta excluída.');
            },
        });
    };

    const handleDeleteSnapshot = (e, id) => {
        e.stopPropagation();
        setConfirmDialog({
            title: 'Excluir snapshot',
            description: 'Tem certeza que deseja excluir este registro de saldo histórico?',
            confirmLabel: 'Excluir',
            onConfirm: () => {
                deleteSnapshot(id);
                toast.success('Snapshot excluído.');
            },
        });
    };

    const handleUpdateBalances = () => {
        setNewBalances(toStringBalances(latestBalances));
        setIsUpdateMode(true);
        setSelectedDate(format(new Date(), 'yyyy-MM-dd'));
    };

    const handleEditSnapshot = (snapshot) => {
        setNewBalances(toStringBalances(snapshot.balances));
        setSelectedDate(snapshot.date);
        setIsUpdateMode(true);
    };

    const saveBalances = async () => {
        setIsLoadingRates(true);
        try {
            const activeCurrencies = data.accounts
                .map(acc => acc.currency)
                .filter(c => c && c !== 'BRL');

            const existingSnapshot = data.snapshots.find(s => s.date === selectedDate);
            let rates = {};

            if (activeCurrencies.length === 0) {
                rates = existingSnapshot?.rates || {};
            } else {
                const hasAllRates = existingSnapshot && activeCurrencies.every(c => existingSnapshot.rates?.[c]);
                if (hasAllRates) {
                    rates = existingSnapshot.rates;
                } else {
                    rates = await fetchExchangeRates(selectedDate, activeCurrencies);
                }
            }

            const numericBalances = {};
            for (const [accId, rawVal] of Object.entries(newBalances)) {
                const parsed = parseFloat(String(rawVal).replace(',', '.'));
                numericBalances[accId] = Number.isFinite(parsed) ? parsed : 0;
            }

            addSnapshot({
                date: selectedDate,
                balances: numericBalances,
                rates
            });
            setIsUpdateMode(false);
            toast.success('Saldos atualizados com sucesso!');
        } catch (error) {
            console.error("Error saving snapshot:", error);
            toast.error('Falha ao atualizar saldos (erro ao buscar cotações).');
        } finally {
            setIsLoadingRates(false);
        }
    };

    return {
        data,
        isModalOpen,
        setIsModalOpen,
        editingAccount,
        isLoadingRates,
        isUpdateMode,
        setIsUpdateMode,
        selectedDate,
        setSelectedDate,
        newBalances,
        setNewBalances,
        historyPage: safeHistoryPage,
        setHistoryPage,
        ITEMS_PER_PAGE,
        formData,
        setFormData,
        sortedSnapshots,
        latestRates,
        latestBalances,
        totalNetWorth,
        totalPages,
        visibleSnapshots,
        handleOpenModal,
        handleSubmit,
        handleDelete,
        handleDeleteSnapshot,
        handleUpdateBalances,
        handleEditSnapshot,
        saveBalances,
        formatCurrency,
        confirmDialog,
        setConfirmDialog,
    };
}
