import { createContext, useContext, useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { useAuth } from './AuthContext';
import { fetchUserData, queueAction, syncPendingActions } from '../services/sync';
import { dbService, DATA_KEY } from '../services/db';
import { DEFAULT_CATEGORY_ICONS } from '../lib/icons';

const DataContext = createContext();

const initialData = {
    accounts: [],
    snapshots: [],
    recurringTransactions: [],
    transactions: [],
    categories: [
        // Default Categories - Fallback if not loaded
        // Fixed/Essential
        { id: 'cat_housing', name: 'Casa', color: '#ef4444', type: 'EXPENSE', icon: 'Home' },
        { id: 'cat_internet', name: 'Internet', color: '#0ea5e9', type: 'EXPENSE', icon: 'Wifi' },
        { id: 'cat_condo', name: 'Condominio', color: '#64748b', type: 'EXPENSE', icon: 'Building2' },
        { id: 'cat_luz', name: 'Luz', color: '#f59e0b', type: 'EXPENSE', icon: 'Zap' },
        { id: 'cat_taxes', name: 'Impostos', color: '#78716c', type: 'EXPENSE', icon: 'FileText' },

        // Variable/Lifestyle
        { id: 'cat_supermarket', name: 'Supermercado', color: '#34d399', type: 'EXPENSE', icon: 'ShoppingCart' },
        { id: 'cat_restaurant', name: 'Restaurantes', color: '#fbbf24', type: 'EXPENSE', icon: 'Utensils' },
        { id: 'cat_transport', name: 'Transporte', color: '#3b82f6', type: 'EXPENSE', icon: 'Bus' },
        { id: 'cat_travel', name: 'Viagem', color: '#8b5cf6', type: 'EXPENSE', icon: 'Plane' },
        { id: 'cat_subscription', name: 'Assinaturas', color: '#ec4899', type: 'EXPENSE', icon: 'CreditCard' },
        { id: 'cat_shopping', name: 'Compras', color: '#f43f5e', type: 'EXPENSE', icon: 'ShoppingBag' },
        { id: 'cat_clothing', name: 'Vestuario', color: '#d946ef', type: 'EXPENSE', icon: 'Shirt' },
        { id: 'cat_pets', name: 'Yoda', color: '#a3a3a3', type: 'EXPENSE', icon: 'Dog' },
        { id: 'cat_personal_care', name: 'Cuidados pessoais', color: '#db2777', type: 'EXPENSE', icon: 'Smile' },
        { id: 'cat_pharmacy', name: 'Farmacia', color: '#ef4444', type: 'EXPENSE', icon: 'Pill' },
        { id: 'cat_car', name: 'Carro', color: '#28c5f5', type: 'EXPENSE', icon: 'Car' },

        // Income
        { id: 'cat_salary', name: 'Salario', color: '#22c55e', type: 'INCOME', icon: 'Banknote' },
        { id: 'cat_bonus', name: 'Bonus', color: '#84cc16', type: 'INCOME', icon: 'Gift' },
        { id: 'cat_investments', name: 'Investimentos', color: '#14b8a6', type: 'INCOME', icon: 'TrendingUp' },

        // Other
        { id: 'cat_other', name: 'Outros', color: '#6b7280', type: 'EXPENSE', icon: 'MoreHorizontal' }
    ],
    settings: { id: 'general', mainCurrency: 'BRL' }
};

export function DataProvider({ children }) {
    const { user, isLoading: authLoading } = useAuth();
    const [data, setData] = useState(initialData);
    const [loading, setLoading] = useState(true);

    const lastUidRef = useRef(null);
    const dataRef = useRef(data);
    dataRef.current = data;

    // 1. Load Local Data on Mount
    useEffect(() => {
        const loadLocal = async () => {
            try {
                const localData = await dbService.get(DATA_KEY);
                if (localData) {
                    setData(localData);
                }
            } catch (error) {
                console.error("Failed to load local data:", error);
            } finally {
                setLoading(false);
            }
        };
        loadLocal();
    }, []);

    // 2. Persist Data on Change
    useEffect(() => {
        if (data && !loading && user) {
            dbService.set(DATA_KEY, data).catch(err => console.error("Failed to save data:", err));
        }
    }, [data, loading, user]);

    // Load remote data from Cloudflare D1 API
    const refreshData = useCallback(async () => {
        if (!user) return;
        try {
            const remoteData = await fetchUserData();

            let finalCategories = remoteData.categories;

            if (!remoteData.categories || remoteData.categories.length === 0) {
                finalCategories = initialData.categories;

                await Promise.all(finalCategories.map(cat =>
                    queueAction({
                        type: 'create',
                        collection: 'categories',
                        data: cat
                    }, { autoSync: false })
                ));

                await syncPendingActions();
            } else if (finalCategories.some(c => !c.icon)) {
                const migratedCategories = finalCategories.map(cat => {
                    if (cat.icon) return cat;
                    const newIcon = DEFAULT_CATEGORY_ICONS[cat.id] || 'Tag';
                    return { ...cat, icon: newIcon };
                });

                finalCategories = migratedCategories;

                await Promise.all(finalCategories.map(cat => {
                    const original = remoteData.categories.find(c => c.id === cat.id);
                    if (!original || !original.icon) {
                        return queueAction({
                            type: 'update',
                            collection: 'categories',
                            id: cat.id,
                            data: { icon: cat.icon }
                        }, { autoSync: false });
                    }
                    return Promise.resolve();
                }));

                await syncPendingActions();
            }

            setData(prev => ({
                ...prev,
                accounts: remoteData.accounts || [],
                snapshots: remoteData.snapshots || [],
                recurringTransactions: remoteData.fixedItems || [],
                transactions: remoteData.transactions || [],
                categories: finalCategories,
                settings: { ...initialData.settings, ...(remoteData.settings || {}) }
            }));
        } catch (error) {
            console.error("Failed to fetch remote data (Offline?):", error);
        }
    }, [user]);

    // 3. Auth Listener & Remote Sync
    useEffect(() => {
        if (authLoading) return;

        if (user?.uid === lastUidRef.current) {
            return;
        }

        if (user) {
            lastUidRef.current = user.uid;
            refreshData();
        } else {
            lastUidRef.current = null;
            setData(initialData);
        }
    }, [user, authLoading, refreshData]);

    // Sync pending actions when the tab regains focus or goes online
    useEffect(() => {
        if (!user) return;
        const handleOnline = () => syncPendingActions();
        const handleVisibilityChange = () => {
            if (document.visibilityState === 'hidden') {
                syncPendingActions();
            }
        };
        window.addEventListener('online', handleOnline);
        document.addEventListener('visibilitychange', handleVisibilityChange);
        return () => {
            window.removeEventListener('online', handleOnline);
            document.removeEventListener('visibilitychange', handleVisibilityChange);
        };
    }, [user]);

    // Sync Helper
    const syncAction = useCallback((action, options = { autoSync: true }) => {
        if (!user) return;
        queueAction(action, options);
    }, [user]);

    // --- Actions (Optimistic + Sync) ---

    // Settings
    const updateSettings = useCallback((newSettings) => {
        setData(prev => ({ ...prev, settings: { ...prev.settings, ...newSettings } }));
        syncAction({
            type: 'update',
            collection: 'settings',
            id: 'general',
            data: newSettings
        });
    }, [syncAction]);

    // Helper to format currency based on settings
    const formatCurrency = useCallback((value) => {
        const currency = data.settings.mainCurrency || 'BRL';
        return new Intl.NumberFormat(
            currency === 'BRL' ? 'pt-BR' : 'en-US',
            { style: 'currency', currency: currency }
        ).format(value);
    }, [data.settings.mainCurrency]);

    // Accounts
    const addAccount = useCallback((account) => {
        const newAccount = { ...account, id: account.id || uuidv4(), createdAt: new Date().toISOString() };
        setData(prev => ({ ...prev, accounts: [...prev.accounts, newAccount] }));
        syncAction({ type: 'create', collection: 'accounts', data: newAccount });
    }, [syncAction]);

    const updateAccount = useCallback((id, updates) => {
        setData(prev => ({
            ...prev,
            accounts: prev.accounts.map(acc => acc.id === id ? { ...acc, ...updates } : acc)
        }));
        syncAction({ type: 'update', collection: 'accounts', id, data: updates });
    }, [syncAction]);

    const deleteAccount = useCallback((id) => {
        setData(prev => ({ ...prev, accounts: prev.accounts.filter(acc => acc.id !== id) }));
        syncAction({ type: 'delete', collection: 'accounts', id });
    }, [syncAction]);

    // Snapshots (Balance History) — fixed: side-effect outside state updater
    const addSnapshot = useCallback((snapshot) => {
        const existing = dataRef.current.snapshots.find(s => s.date === snapshot.date);
        if (existing) {
            setData(prev => ({
                ...prev,
                snapshots: prev.snapshots.map(s => s.id === existing.id ? { ...s, ...snapshot } : s)
            }));
            syncAction({ type: 'update', collection: 'snapshots', id: existing.id, data: snapshot });
        } else {
            const newSnapshot = { ...snapshot, id: snapshot.id || uuidv4() };
            setData(prev => ({
                ...prev,
                snapshots: [...prev.snapshots, newSnapshot]
            }));
            syncAction({ type: 'create', collection: 'snapshots', data: newSnapshot });
        }
    }, [syncAction]);

    const deleteSnapshot = useCallback((id) => {
        setData(prev => ({ ...prev, snapshots: prev.snapshots.filter(s => s.id !== id) }));
        syncAction({ type: 'delete', collection: 'snapshots', id });
    }, [syncAction]);

    // Legacy stubs
    const addFixedExpense = () => { console.warn("Legacy addFixedExpense called"); };
    const deleteFixedExpense = () => { console.warn("Legacy deleteFixedExpense called"); };

    // Transactions
    const addTransaction = useCallback((transaction, options = { autoSync: true }) => {
        const newTransaction = { ...transaction, id: transaction.id || uuidv4() };
        setData(prev => ({ ...prev, transactions: [...prev.transactions, newTransaction] }));
        syncAction({ type: 'create', collection: 'transactions', data: newTransaction }, options);
    }, [syncAction]);

    const updateTransaction = useCallback((id, updates) => {
        setData(prev => ({
            ...prev,
            transactions: prev.transactions.map(t => t.id === id ? { ...t, ...updates } : t)
        }));
        syncAction({ type: 'update', collection: 'transactions', id, data: updates });
    }, [syncAction]);

    const deleteTransaction = useCallback((id) => {
        setData(prev => ({ ...prev, transactions: prev.transactions.filter(t => t.id !== id) }));
        syncAction({ type: 'delete', collection: 'transactions', id });
    }, [syncAction]);

    // Recurring Transactions
    const addRecurringTransaction = useCallback((item) => {
        const newItem = {
            ...item,
            id: item.id || uuidv4(),
            skippedDates: []
        };
        setData(prev => ({ ...prev, recurringTransactions: [...prev.recurringTransactions, newItem] }));
        syncAction({ type: 'create', collection: 'fixedItems', data: newItem });
    }, [syncAction]);

    const updateRecurringTransaction = useCallback((id, updates) => {
        setData(prev => ({
            ...prev,
            recurringTransactions: prev.recurringTransactions.map(item => item.id === id ? { ...item, ...updates } : item)
        }));
        syncAction({ type: 'update', collection: 'fixedItems', id, data: updates });

        if (updates.title || updates.categoryId) {
            const childTransactions = dataRef.current.transactions.filter(t => t.recurringTransactionId === id || t.fixedItemId === id);
            childTransactions.forEach(child => {
                const childUpdates = {};
                if (updates.title) childUpdates.title = updates.title;
                if (updates.categoryId) childUpdates.categoryId = updates.categoryId;
                updateTransaction(child.id, childUpdates);
            });
        }
    }, [syncAction, updateTransaction]);

    const deleteRecurringTransaction = useCallback((id) => {
        setData(prev => ({ ...prev, recurringTransactions: prev.recurringTransactions.filter(item => item.id !== id) }));
        syncAction({ type: 'delete', collection: 'fixedItems', id });

        const childTransactions = dataRef.current.transactions.filter(t => t.recurringTransactionId === id || t.fixedItemId === id);
        childTransactions.forEach(child => {
            deleteTransaction(child.id);
        });
    }, [syncAction, deleteTransaction]);

    const skipRecurringTransaction = useCallback((id, dateStr) => {
        const item = dataRef.current.recurringTransactions.find(i => i.id === id);
        if (!item) return;

        const updatedSkippedDates = [...(item.skippedDates || []), dateStr];
        updateRecurringTransaction(id, { skippedDates: updatedSkippedDates });
    }, [updateRecurringTransaction]);

    // Categories
    const addCategory = useCallback((category) => {
        const newCategory = { ...category, id: category.id || uuidv4() };
        setData(prev => ({ ...prev, categories: [...(prev.categories || []), newCategory] }));
        syncAction({ type: 'create', collection: 'categories', data: newCategory });
    }, [syncAction]);

    const updateCategory = useCallback((id, updates) => {
        setData(prev => ({
            ...prev,
            categories: (prev.categories || []).map(c => c.id === id ? { ...c, ...updates } : c)
        }));
        syncAction({ type: 'update', collection: 'categories', id, data: updates });
    }, [syncAction]);

    const deleteCategory = useCallback((id) => {
        setData(prev => ({ ...prev, categories: (prev.categories || []).filter(c => c.id !== id) }));
        syncAction({ type: 'delete', collection: 'categories', id });
    }, [syncAction]);

    const migratedPaidRef = useRef(false);

    // Migration: PAID -> CONFIRMED (runs once per session)
    useEffect(() => {
        if (!loading && user && !migratedPaidRef.current && data.transactions && data.transactions.length > 0) {
            const legacyTransactions = data.transactions.filter(t => t.status === 'PAID');
            if (legacyTransactions.length > 0) {
                migratedPaidRef.current = true;
                legacyTransactions.forEach(t => {
                    updateTransaction(t.id, { status: 'CONFIRMED' });
                });
            }
        }
    }, [data.transactions, loading, user, updateTransaction]);

    const contextValue = useMemo(() => ({
        data,
        addAccount,
        updateAccount,
        deleteAccount,
        addSnapshot,
        deleteSnapshot,
        addFixedExpense,
        deleteFixedExpense,
        addRecurringTransaction,
        updateRecurringTransaction,
        deleteRecurringTransaction,
        skipRecurringTransaction,
        addTransaction,
        updateTransaction,
        deleteTransaction,
        addCategory,
        updateCategory,
        deleteCategory,
        updateSettings,
        formatCurrency,
        loading,
        syncData: syncPendingActions,
        refreshData
    }), [
        data,
        addAccount,
        updateAccount,
        deleteAccount,
        addSnapshot,
        deleteSnapshot,
        addRecurringTransaction,
        updateRecurringTransaction,
        deleteRecurringTransaction,
        skipRecurringTransaction,
        addTransaction,
        updateTransaction,
        deleteTransaction,
        addCategory,
        updateCategory,
        deleteCategory,
        updateSettings,
        formatCurrency,
        loading,
        refreshData
    ]);

    return (
        <DataContext.Provider value={contextValue}>
            {children}
        </DataContext.Provider>
    );
}

export function useData() {
    return useContext(DataContext);
}
