import { useState, useEffect, useRef } from 'react';
import { Helmet } from 'react-helmet-async';
import { toast } from 'sonner';
import { useData } from '../../contexts/DataContext';
import { api } from '../../lib/api';
import { Card, Button, Label, Input, Modal, IconPicker, ConfirmDialog } from '../ui';
import { Save, Plus, Trash2, Edit2, Download, Upload, Loader2 } from 'lucide-react';
import { getIcon } from '../../lib/icons';
import { PageHeader } from '../layout/PageHeader';
import { ApiKeysSection } from './ApiKeysSection';

const sanitizeHex6 = (color) => {
    const raw = String(color || '#3b82f6').trim();
    if (/^#[0-9a-fA-F]{6}$/.test(raw)) return raw;
    if (/^#[0-9a-fA-F]{8}$/.test(raw)) return raw.slice(0, 7);
    return '#3b82f6';
};

const CATEGORY_TYPE_LABELS = {
    EXPENSE: 'Despesa',
    INCOME: 'Receita',
    BOTH: 'Ambos',
};

export function SettingsTab() {
    const { data, updateSettings, addCategory, updateCategory, deleteCategory, refreshData } = useData();
    const [currency, setCurrency] = useState(data.settings?.mainCurrency || 'BRL');
    const [confirmDialog, setConfirmDialog] = useState(null);

    useEffect(() => {
        if (data.settings?.mainCurrency) {
            setCurrency(data.settings.mainCurrency);
        }
    }, [data.settings?.mainCurrency]);

    // Backup / Restore State
    const fileInputRef = useRef(null);
    const [isImporting, setIsImporting] = useState(false);
    const [importStatus, setImportStatus] = useState(null);

    // Category Management State
    const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
    const [editingCategory, setEditingCategory] = useState(null);
    const [categoryForm, setCategoryForm] = useState({
        name: '',
        color: '#3b82f6',
        type: 'EXPENSE',
        icon: 'Tag'
    });

    const handleSaveSettings = () => {
        updateSettings({ mainCurrency: currency });
        toast.success('Configurações salvas!');
    };

    const handleExportBackup = () => {
        const backup = {
            exportedAt: new Date().toISOString(),
            version: 1,
            accounts: data.accounts || [],
            snapshots: data.snapshots || [],
            fixedItems: data.recurringTransactions || [],
            transactions: data.transactions || [],
            categories: data.categories || [],
            settings: data.settings || { id: 'general', mainCurrency: 'BRL' },
        };

        const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `my-precious-backup-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        URL.revokeObjectURL(url);
        toast.success('Backup JSON exportado!');
    };

    const runBackupImport = async (parsed) => {
        setIsImporting(true);
        setImportStatus(null);
        try {
            const result = await api.importBackup({
                mode: 'merge',
                accounts: parsed.accounts || [],
                snapshots: parsed.snapshots || [],
                fixedItems: parsed.fixedItems || parsed.recurringTransactions || [],
                transactions: parsed.transactions || [],
                categories: parsed.categories || [],
                settings: parsed.settings,
            });

            await refreshData();
            const message = `Backup importado: ${result.counts.accounts} contas, ${result.counts.snapshots} snapshots, ${result.counts.fixedItems} recorrentes, ${result.counts.transactions} transações e ${result.counts.categories} categorias.`;
            setImportStatus({ type: 'success', message });
            toast.success('Backup importado com sucesso!');
        } catch (err) {
            console.error('Import backup failed:', err);
            const message = err?.message || 'Falha ao importar backup JSON. Verifique o formato do arquivo.';
            setImportStatus({ type: 'error', message });
            toast.error(message);
        } finally {
            setIsImporting(false);
        }
    };

    const handleImportFile = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;

        try {
            const text = await file.text();
            const parsed = JSON.parse(text);

            const hasValidShape =
                parsed &&
                typeof parsed === 'object' &&
                !Array.isArray(parsed) &&
                (
                    Array.isArray(parsed.accounts) ||
                    Array.isArray(parsed.snapshots) ||
                    Array.isArray(parsed.transactions) ||
                    Array.isArray(parsed.fixedItems) ||
                    Array.isArray(parsed.recurringTransactions) ||
                    Array.isArray(parsed.categories)
                );

            if (!hasValidShape) {
                const msg = 'Arquivo inválido: este JSON não parece ser um backup do Precious.';
                setImportStatus({ type: 'error', message: msg });
                toast.error(msg);
                return;
            }

            setConfirmDialog({
                title: 'Importar backup JSON',
                description: 'Os dados do backup serão mesclados com os dados atuais (registros com o mesmo ID serão atualizados). Deseja continuar?',
                confirmLabel: 'Importar e mesclar',
                variant: 'default',
                onConfirm: () => runBackupImport(parsed),
            });
        } catch (err) {
            console.error('Invalid JSON file:', err);
            const msg = 'Não foi possível ler o arquivo JSON.';
            setImportStatus({ type: 'error', message: msg });
            toast.error(msg);
        }
    };

    const handleEditCategory = (category) => {
        setEditingCategory(category);
        setCategoryForm({
            name: category.name,
            color: sanitizeHex6(category.color),
            type: category.type || 'EXPENSE',
            icon: category.icon || 'Tag'
        });
        setIsCategoryModalOpen(true);
    };

    const handleAddCategory = () => {
        setEditingCategory(null);
        setCategoryForm({
            name: '',
            color: '#3b82f6',
            type: 'EXPENSE',
            icon: 'Tag'
        });
        setIsCategoryModalOpen(true);
    };

    const handleCategorySubmit = (e) => {
        e.preventDefault();
        const payload = { ...categoryForm, color: sanitizeHex6(categoryForm.color) };
        if (editingCategory) {
            updateCategory(editingCategory.id, payload);
            toast.success('Categoria atualizada!');
        } else {
            addCategory(payload);
            toast.success('Categoria criada!');
        }
        setIsCategoryModalOpen(false);
    };

    const handleDeleteCategory = (cat) => {
        const linkedTx = (data.transactions || []).filter(t => t.categoryId === cat.id).length;
        const linkedRec = (data.recurringTransactions || []).filter(r => r.categoryId === cat.id).length;
        const totalLinked = linkedTx + linkedRec;

        const desc = totalLinked > 0
            ? `A categoria "${cat.name}" está vinculada a ${totalLinked} lançamento(s). Eles ficarão sem categoria se você continuar.`
            : `Tem certeza que deseja excluir a categoria "${cat.name}"?`;

        setConfirmDialog({
            title: 'Excluir categoria',
            description: desc,
            confirmLabel: 'Excluir',
            onConfirm: () => {
                deleteCategory(cat.id);
                toast.success('Categoria excluída.');
            },
        });
    };

    return (
        <div className="space-y-6 max-w-4xl mx-auto pb-12">
            <Helmet>
                <title>Configurações - Precious</title>
                <meta name="description" content="Gerencie preferências, moeda principal, backups e categorias." />
            </Helmet>

            <PageHeader
                title="Configurações"
                description="Personalize moeda principal, preferências, backup de dados e categorias de transações."
            />

            {/* General Preferences */}
            <SettingsSection title="Preferências Gerais" description="Defina a moeda base para consolidação de patrimônio.">
                <div className="space-y-4 max-w-md">
                    <div>
                        <Label htmlFor="main-currency" className="mb-2 block text-xs font-bold text-slate-500 uppercase tracking-wider">Moeda Principal</Label>
                        <select
                            id="main-currency"
                            value={currency}
                            onChange={(e) => setCurrency(e.target.value)}
                            className="flex h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-800 shadow-xs focus:outline-none focus:ring-2 focus:ring-slate-900/10 cursor-pointer"
                        >
                            <option value="BRL">BRL (R$) - Real Brasileiro</option>
                            <option value="USD">USD ($) - Dólar Americano</option>
                            <option value="EUR">EUR (€) - Euro</option>
                            <option value="GBP">GBP (£) - Libra Esterlina</option>
                        </select>
                        <p className="text-xs text-slate-500 mt-1.5">
                            Utilizada para converter todos os saldos e relatórios consolidados.
                        </p>
                    </div>

                    <div className="pt-2">
                        <Button onClick={handleSaveSettings} className="gap-2 bg-slate-900 text-white hover:bg-slate-800 rounded-xl text-xs font-semibold shadow-sm">
                            <Save size={15} />
                            Salvar Preferências
                        </Button>
                    </div>
                </div>
            </SettingsSection>

            {/* Backup & Restore */}
            <SettingsSection
                title="Backup & Restauração (JSON)"
                description="Exporte todos os seus dados financeiros ou importe um backup JSON."
            >
                <div className="space-y-4">
                    <div className="flex flex-wrap items-center gap-3">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={handleExportBackup}
                            className="gap-2 rounded-xl text-xs font-semibold border-slate-200 text-slate-700 hover:bg-slate-50"
                        >
                            <Download size={15} />
                            Exportar Backup JSON
                        </Button>

                        <input
                            ref={fileInputRef}
                            type="file"
                            accept="application/json,.json"
                            onChange={handleImportFile}
                            className="hidden"
                        />
                        <Button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            disabled={isImporting}
                            className="gap-2 bg-slate-900 text-white hover:bg-slate-800 rounded-xl text-xs font-semibold shadow-sm"
                        >
                            {isImporting ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />}
                            {isImporting ? 'Importando...' : 'Importar Backup JSON'}
                        </Button>
                    </div>

                    {importStatus && (
                        <div
                            role="status"
                            aria-live="polite"
                            className={`p-3.5 rounded-xl text-xs font-medium border ${
                                importStatus.type === 'success'
                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                    : 'bg-rose-50 border-rose-200 text-rose-700'
                            }`}
                        >
                            {importStatus.message}
                        </div>
                    )}
                </div>
            </SettingsSection>

            {/* API Keys & MCP */}
            <ApiKeysSection />

            {/* Categories Management */}
            <SettingsSection
                title="Categorias"
                description="Personalize categorias de receitas e despesas com cores e ícones para gráficos."
                action={
                    <Button onClick={handleAddCategory} size="sm" className="gap-1.5 bg-slate-900 text-white hover:bg-slate-800 rounded-xl text-xs font-semibold shadow-xs">
                        <Plus size={15} />
                        Nova Categoria
                    </Button>
                }
            >
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {data.categories?.map(cat => {
                        const safeColor = sanitizeHex6(cat.color);
                        const Icon = getIcon(cat.icon);
                        return (
                            <div key={cat.id} className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200/70 bg-white shadow-xs hover:shadow-md transition-all group">
                                <div className="flex items-center gap-3 min-w-0">
                                    <div
                                        className="w-10 h-10 rounded-xl flex items-center justify-center shadow-xs shrink-0"
                                        style={{ backgroundColor: `${safeColor}15` }}
                                    >
                                        <Icon size={18} style={{ color: safeColor }} />
                                    </div>
                                    <div className="min-w-0">
                                        <h4 className="text-xs font-bold text-slate-900 truncate">{cat.name}</h4>
                                        <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">
                                            {CATEGORY_TYPE_LABELS[cat.type] || cat.type}
                                        </span>
                                    </div>
                                </div>
                                <div className="flex items-center gap-1 opacity-100 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 transition-opacity shrink-0">
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        aria-label={`Editar categoria ${cat.name}`}
                                        className="h-7 w-7 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                                        onClick={() => handleEditCategory(cat)}
                                    >
                                        <Edit2 size={13} />
                                    </Button>
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        aria-label={`Excluir categoria ${cat.name}`}
                                        className="h-7 w-7 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
                                        onClick={() => handleDeleteCategory(cat)}
                                    >
                                        <Trash2 size={13} />
                                    </Button>
                                </div>
                            </div>
                        );
                    })}

                    {(!data.categories || data.categories.length === 0) && (
                        <p className="text-xs text-slate-500 col-span-2 text-center py-8">
                            Nenhuma categoria cadastrada. Crie uma para começar!
                        </p>
                    )}
                </div>
            </SettingsSection>

            {/* Category Modal */}
            <Modal
                isOpen={isCategoryModalOpen}
                onClose={() => setIsCategoryModalOpen(false)}
                title={editingCategory ? "Editar Categoria" : "Nova Categoria"}
            >
                <form onSubmit={handleCategorySubmit} className="space-y-4">
                    <div>
                        <Label htmlFor="cat-name" className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5 block">Nome da Categoria</Label>
                        <Input
                            id="cat-name"
                            value={categoryForm.name}
                            onChange={e => setCategoryForm({ ...categoryForm, name: e.target.value })}
                            placeholder="ex: Mercado, Moradia..."
                            className="rounded-xl border-slate-200 text-xs"
                            required
                        />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <Label htmlFor="cat-type" className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5 block">Tipo</Label>
                            <select
                                id="cat-type"
                                value={categoryForm.type}
                                onChange={e => setCategoryForm({ ...categoryForm, type: e.target.value })}
                                className="flex h-10 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-900/10 cursor-pointer"
                            >
                                <option value="EXPENSE">Despesa</option>
                                <option value="INCOME">Receita</option>
                                <option value="BOTH">Ambos</option>
                            </select>
                        </div>
                        <div>
                            <Label htmlFor="cat-color" className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5 block">Cor</Label>
                            <div className="flex items-center gap-2 h-10">
                                <input
                                    id="cat-color"
                                    type="color"
                                    value={sanitizeHex6(categoryForm.color)}
                                    onChange={e => setCategoryForm({ ...categoryForm, color: e.target.value })}
                                    className="h-10 w-12 p-0.5 rounded-xl border border-slate-200 cursor-pointer bg-white"
                                />
                                <span className="text-xs font-mono text-slate-600 uppercase font-semibold">{sanitizeHex6(categoryForm.color)}</span>
                            </div>
                        </div>
                    </div>

                    <div>
                        <Label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5 block">Ícone</Label>
                        <div className="p-3 border border-slate-200 rounded-xl bg-slate-50/50">
                            <IconPicker
                                value={categoryForm.icon}
                                onChange={icon => setCategoryForm({ ...categoryForm, icon })}
                            />
                        </div>
                    </div>

                    <div className="flex justify-end gap-2 pt-4 border-t border-slate-100">
                        <Button type="button" variant="ghost" onClick={() => setIsCategoryModalOpen(false)} className="rounded-xl text-xs">
                            Cancelar
                        </Button>
                        <Button type="submit" className="bg-slate-900 text-white hover:bg-slate-800 rounded-xl text-xs font-semibold shadow-sm">
                            {editingCategory ? "Salvar Alterações" : "Criar Categoria"}
                        </Button>
                    </div>
                </form>
            </Modal>

            <ConfirmDialog
                isOpen={Boolean(confirmDialog)}
                onClose={() => setConfirmDialog(null)}
                onConfirm={confirmDialog?.onConfirm}
                title={confirmDialog?.title}
                description={confirmDialog?.description}
                confirmLabel={confirmDialog?.confirmLabel}
                variant={confirmDialog?.variant}
            />
        </div>
    );
}

function SettingsSection({ title, description, children, action }) {
    return (
        <Card className="p-6 bg-white border-slate-200/80 shadow-xs hover:shadow-md transition-all rounded-2xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-6 border-b border-slate-100 pb-4">
                <div>
                    <h3 className="text-base font-bold text-slate-900">{title}</h3>
                    {description && (
                        <p className="text-xs text-slate-500 mt-0.5">{description}</p>
                    )}
                </div>
                {action && <div>{action}</div>}
            </div>
            {children}
        </Card>
    );
}
