import { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { KeyRound, Plus, Copy, Check, Trash2, Loader2, ShieldCheck } from 'lucide-react';
import { api } from '../../lib/api';
import { Card, Button, Label, Input, Modal, ConfirmDialog } from '../ui';

const EXPIRY_OPTIONS = [
    { label: '30 dias', value: '30' },
    { label: '90 dias', value: '90' },
    { label: '180 dias', value: '180' },
    { label: '1 ano', value: '365' },
    { label: 'Sem expiração', value: 'never' },
];

const formatDateTime = (ts) => {
    if (!ts) return 'Nunca';
    try {
        return new Date(ts).toLocaleString('pt-BR', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        });
    } catch {
        return '—';
    }
};

export function ApiKeysSection() {
    const [keys, setKeys] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isCreateOpen, setIsCreateOpen] = useState(false);
    const [isCreating, setIsCreating] = useState(false);
    const [newKeyName, setNewKeyName] = useState('');
    const [expiresInDays, setExpiresInDays] = useState('90');
    const [revealedKey, setRevealedKey] = useState(null);
    const [copiedField, setCopiedField] = useState(null);
    const [keyToRevoke, setKeyToRevoke] = useState(null);
    const [now] = useState(() => Date.now());

    const mcpUrl = `${window.location.origin}/api/mcp`;

    useEffect(() => {
        let active = true;
        api.listApiKeys()
            .then((res) => {
                if (active) setKeys(res.keys || []);
            })
            .catch((err) => {
                console.error('Failed to load API keys:', err);
                if (active) toast.error('Não foi possível carregar as API Keys.');
            })
            .finally(() => {
                if (active) setIsLoading(false);
            });
        return () => {
            active = false;
        };
    }, []);

    const handleCopy = async (text, field) => {
        try {
            await navigator.clipboard.writeText(text);
            setCopiedField(field);
            toast.success('Copiado para a área de transferência!');
            setTimeout(() => setCopiedField((prev) => (prev === field ? null : prev)), 2000);
        } catch {
            toast.error('Não foi possível copiar automaticamente.');
        }
    };

    const handleCreate = async (e) => {
        e.preventDefault();
        const trimmedName = newKeyName.trim();
        if (!trimmedName) return;

        setIsCreating(true);
        try {
            const result = await api.createApiKey({
                name: trimmedName,
                expiresInDays: expiresInDays === 'never' ? null : Number(expiresInDays),
            });
            setKeys((prev) => [result.apiKey, ...prev]);
            setIsCreateOpen(false);
            setNewKeyName('');
            setExpiresInDays('90');
            setRevealedKey({ key: result.key, name: result.apiKey.name });
            toast.success('API Key criada!');
        } catch (err) {
            console.error('Failed to create API key:', err);
            toast.error(err?.message || 'Erro ao criar API Key.');
        } finally {
            setIsCreating(false);
        }
    };

    const handleRevoke = async () => {
        if (!keyToRevoke) return;
        try {
            const res = await api.revokeApiKey(keyToRevoke.id);
            setKeys((prev) =>
                prev.map((k) => (k.id === keyToRevoke.id ? { ...k, revokedAt: res.revokedAt } : k)),
            );
            toast.success(`Chave "${keyToRevoke.name}" revogada.`);
        } catch (err) {
            console.error('Failed to revoke API key:', err);
            toast.error(err?.message || 'Erro ao revogar API Key.');
        }
    };

    const mcpSnippet = JSON.stringify(
        {
            mcpServers: {
                'my-precious': {
                    url: mcpUrl,
                    headers: {
                        Authorization: `Bearer ${revealedKey?.key || 'SEU_TOKEN_AQUI'}`,
                    },
                },
            },
        },
        null,
        2,
    );

    const activeKeys = keys.filter((k) => !k.revokedAt);
    const revokedKeys = keys.filter((k) => k.revokedAt);

    return (
        <Card className="p-6 bg-white border-slate-200/80 shadow-xs hover:shadow-md transition-all rounded-2xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-6 border-b border-slate-100 pb-4">
                <div>
                    <h3 className="text-base font-bold text-slate-900">API Keys &amp; MCP</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                        Conecte agentes de IA (somente leitura) para consultar patrimônio, contas e transações atualizadas.
                    </p>
                </div>
                <Button
                    type="button"
                    size="sm"
                    onClick={() => setIsCreateOpen(true)}
                    className="gap-1.5 bg-slate-900 text-white hover:bg-slate-800 rounded-xl text-xs font-semibold shadow-xs"
                >
                    <Plus size={15} />
                    Nova API Key
                </Button>
            </div>

            <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                    <div className="min-w-0">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                            Endpoint MCP (Streamable HTTP)
                        </span>
                        <code className="text-xs font-mono text-slate-800 break-all">{mcpUrl}</code>
                    </div>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleCopy(mcpUrl, 'url')}
                        className="gap-1.5 rounded-lg text-xs border-slate-200 text-slate-700 hover:bg-white shrink-0"
                    >
                        {copiedField === 'url' ? <Check size={13} /> : <Copy size={13} />}
                        {copiedField === 'url' ? 'Copiado' : 'Copiar URL'}
                    </Button>
                </div>

                {isLoading ? (
                    <div className="flex items-center justify-center py-8 text-xs text-slate-500 gap-2">
                        <Loader2 size={14} className="animate-spin" />
                        Carregando chaves...
                    </div>
                ) : activeKeys.length === 0 && revokedKeys.length === 0 ? (
                    <div className="text-center py-8 border border-dashed border-slate-200 rounded-xl">
                        <KeyRound size={20} className="mx-auto text-slate-400 mb-2" />
                        <p className="text-xs text-slate-500">
                            Nenhuma API Key criada ainda. Crie uma chave para conectar seu agente de IA via MCP.
                        </p>
                    </div>
                ) : (
                    <div className="space-y-2">
                        {activeKeys.map((k) => {
                            const isExpired = k.expiresAt && k.expiresAt <= now;
                            return (
                                <div
                                    key={k.id}
                                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200/70 bg-white"
                                >
                                    <div className="min-w-0 space-y-1">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span className="text-xs font-bold text-slate-900">{k.name}</span>
                                            <code className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                                                {k.keyPrefix}
                                            </code>
                                            <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700">
                                                <ShieldCheck size={11} />
                                                read
                                            </span>
                                            {isExpired && (
                                                <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-50 text-amber-700">
                                                    Expirada
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-[11px] text-slate-500">
                                            Último uso: {formatDateTime(k.lastUsedAt)} · Expira: {k.expiresAt ? formatDateTime(k.expiresAt) : 'Nunca'}
                                        </p>
                                    </div>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => setKeyToRevoke(k)}
                                        className="gap-1.5 rounded-lg text-xs text-rose-600 hover:bg-rose-50 hover:text-rose-700 shrink-0 self-start sm:self-center"
                                    >
                                        <Trash2 size={13} />
                                        Revogar
                                    </Button>
                                </div>
                            );
                        })}

                        {revokedKeys.length > 0 && (
                            <details className="pt-2">
                                <summary className="text-[11px] font-semibold text-slate-400 cursor-pointer hover:text-slate-600">
                                    Chaves revogadas ({revokedKeys.length})
                                </summary>
                                <div className="space-y-1.5 mt-2">
                                    {revokedKeys.map((k) => (
                                        <div
                                            key={k.id}
                                            className="flex items-center justify-between p-2.5 rounded-xl border border-slate-100 bg-slate-50/60 opacity-70"
                                        >
                                            <div className="min-w-0">
                                                <span className="text-xs font-semibold text-slate-600 line-through">{k.name}</span>
                                                <code className="ml-2 text-[10px] font-mono text-slate-500">{k.keyPrefix}</code>
                                            </div>
                                            <span className="text-[10px] font-semibold text-slate-400 shrink-0">
                                                Revogada em {formatDateTime(k.revokedAt)}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            </details>
                        )}
                    </div>
                )}
            </div>

            {/* Create Key Modal */}
            <Modal
                isOpen={isCreateOpen}
                onClose={() => setIsCreateOpen(false)}
                title="Nova API Key (MCP)"
            >
                <form onSubmit={handleCreate} className="space-y-4">
                    <div>
                        <Label htmlFor="api-key-name" className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5 block">
                            Nome da chave
                        </Label>
                        <Input
                            id="api-key-name"
                            value={newKeyName}
                            onChange={(e) => setNewKeyName(e.target.value)}
                            placeholder="ex: Agente Desktop, Claude, Cursor..."
                            maxLength={80}
                            className="rounded-xl border-slate-200 text-xs"
                            required
                        />
                    </div>

                    <div>
                        <Label htmlFor="api-key-expiry" className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5 block">
                            Expiração
                        </Label>
                        <select
                            id="api-key-expiry"
                            value={expiresInDays}
                            onChange={(e) => setExpiresInDays(e.target.value)}
                            className="flex h-10 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-900/10 cursor-pointer"
                        >
                            {EXPIRY_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                </option>
                            ))}
                        </select>
                        <p className="text-[11px] text-slate-500 mt-1.5">
                            Permissão: <strong>somente leitura</strong> (patrimônio, contas, snapshots, transações, recorrentes e categorias).
                        </p>
                    </div>

                    <div className="flex justify-end gap-2 pt-4 border-t border-slate-100">
                        <Button
                            type="button"
                            variant="ghost"
                            onClick={() => setIsCreateOpen(false)}
                            className="rounded-xl text-xs"
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="submit"
                            disabled={isCreating}
                            className="gap-1.5 bg-slate-900 text-white hover:bg-slate-800 rounded-xl text-xs font-semibold shadow-sm"
                        >
                            {isCreating && <Loader2 size={13} className="animate-spin" />}
                            Criar API Key
                        </Button>
                    </div>
                </form>
            </Modal>

            {/* Reveal Key Once Modal */}
            <Modal
                isOpen={Boolean(revealedKey)}
                onClose={() => setRevealedKey(null)}
                title="Copie sua nova API Key"
                className="max-w-2xl"
            >
                {revealedKey && (
                    <div className="space-y-4 min-w-0">
                        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
                            Por segurança, esta chave será exibida <strong>apenas uma vez</strong>. Salve-a em um local seguro agora.
                        </div>

                        <div className="min-w-0">
                            <Label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5 block">
                                API Key ({revealedKey.name})
                            </Label>
                            <div className="flex flex-col sm:flex-row sm:items-center gap-2 min-w-0">
                                <code className="flex-1 min-w-0 p-2.5 rounded-xl bg-slate-900 text-emerald-300 text-xs font-mono break-all">
                                    {revealedKey.key}
                                </code>
                                <Button
                                    type="button"
                                    size="sm"
                                    onClick={() => handleCopy(revealedKey.key, 'key')}
                                    className="gap-1.5 bg-slate-900 text-white hover:bg-slate-800 rounded-xl text-xs shrink-0 self-end sm:self-auto"
                                >
                                    {copiedField === 'key' ? <Check size={13} /> : <Copy size={13} />}
                                    {copiedField === 'key' ? 'Copiado' : 'Copiar'}
                                </Button>
                            </div>
                        </div>

                        <div className="min-w-0">
                            <div className="flex items-center justify-between mb-1.5">
                                <Label className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                                    Configuração MCP (JSON)
                                </Label>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => handleCopy(mcpSnippet, 'snippet')}
                                    className="gap-1 h-7 text-[11px] rounded-lg text-slate-600"
                                >
                                    {copiedField === 'snippet' ? <Check size={12} /> : <Copy size={12} />}
                                    {copiedField === 'snippet' ? 'Copiado' : 'Copiar JSON'}
                                </Button>
                            </div>
                            <pre className="w-full max-w-full p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] font-mono text-slate-800 overflow-x-auto whitespace-pre-wrap break-all">
                                {mcpSnippet}
                            </pre>
                        </div>

                        <div className="flex justify-end pt-2 border-t border-slate-100">
                            <Button
                                type="button"
                                onClick={() => setRevealedKey(null)}
                                className="bg-slate-900 text-white hover:bg-slate-800 rounded-xl text-xs font-semibold"
                            >
                                Entendi, já copiei
                            </Button>
                        </div>
                    </div>
                )}
            </Modal>

            <ConfirmDialog
                isOpen={Boolean(keyToRevoke)}
                onClose={() => setKeyToRevoke(null)}
                onConfirm={handleRevoke}
                title="Revogar API Key"
                description={`A chave "${keyToRevoke?.name}" deixará de funcionar imediatamente em qualquer agente conectado. Deseja continuar?`}
                confirmLabel="Revogar chave"
            />
        </Card>
    );
}
