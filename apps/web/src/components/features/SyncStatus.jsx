import { useState, useEffect } from 'react';
import { RefreshCw, Check as CheckIcon, AlertTriangle } from 'lucide-react';
import { cn } from '../../lib/utils';
import { syncPendingActions, subscribeSyncState, getSyncState } from '../../services/sync';

function formatLastSynced(ts) {
    if (!ts) return 'Sincronizado';
    const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (diffSec < 60) return 'Sincronizado agora';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `Sincronizado há ${diffMin} min`;
    return `Sincronizado há ${Math.floor(diffMin / 60)} h`;
}

export function SyncStatus() {
    const [state, setState] = useState(getSyncState);

    useEffect(() => {
        return subscribeSyncState(setState);
    }, []);

    const handleSync = async () => {
        if (state.isSyncing) return;
        await syncPendingActions();
    };

    const hasError = Boolean(state.lastError);
    const hasPending = state.pendingCount > 0;

    const label = state.isSyncing
        ? 'Sincronizando...'
        : hasError
            ? 'Erro ao sincronizar — clique para tentar novamente'
            : hasPending
                ? `${state.pendingCount} ${state.pendingCount === 1 ? 'alteração pendente' : 'alterações pendentes'}`
                : formatLastSynced(state.lastSyncedAt);

    return (
        <button
            type="button"
            onClick={handleSync}
            disabled={state.isSyncing}
            aria-label={label}
            className={cn(
                "group flex items-center justify-center gap-0 text-xs font-medium transition-all duration-300 ease-in-out px-2.5 py-2 rounded-full shadow-sm border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 disabled:opacity-70",
                hasError
                    ? "bg-rose-50 text-rose-600 border-rose-200 hover:bg-rose-100"
                    : hasPending
                        ? "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100"
                        : "bg-white text-emerald-600 border-slate-200 hover:bg-slate-50"
            )}
            title={label}
        >
            <div className="flex-shrink-0 flex items-center justify-center">
                {hasError ? (
                    <AlertTriangle size={16} />
                ) : hasPending || state.isSyncing ? (
                    <RefreshCw size={16} className={cn(state.isSyncing && "animate-spin")} />
                ) : (
                    <CheckIcon size={16} />
                )}
            </div>
            <span className="overflow-hidden whitespace-nowrap max-w-0 opacity-0 group-hover:max-w-[280px] group-hover:opacity-100 group-focus-visible:max-w-[280px] group-focus-visible:opacity-100 transition-all duration-300 ease-in-out">
                <span className="pl-2 block">{label}</span>
            </span>
        </button>
    );
}
