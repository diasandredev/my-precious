import * as AlertDialog from '@radix-ui/react-alert-dialog';
import { cn } from '../../lib/utils';
import { Button } from './Button';

export function ConfirmDialog({
    isOpen,
    onClose,
    onConfirm,
    title = 'Confirmar ação',
    description,
    confirmLabel = 'Confirmar',
    cancelLabel = 'Cancelar',
    variant = 'destructive',
}) {
    return (
        <AlertDialog.Root open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <AlertDialog.Portal>
                <AlertDialog.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
                <AlertDialog.Content
                    className={cn(
                        'fixed left-[50%] top-[50%] z-50 grid w-[calc(100vw-2rem)] max-w-md translate-x-[-50%] translate-y-[-50%] gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xl duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95'
                    )}
                >
                    <div className="space-y-2">
                        <AlertDialog.Title className="text-base font-bold text-slate-900">
                            {title}
                        </AlertDialog.Title>
                        {description && (
                            <AlertDialog.Description className="text-sm text-slate-600 leading-relaxed whitespace-pre-line">
                                {description}
                            </AlertDialog.Description>
                        )}
                    </div>

                    <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
                        <AlertDialog.Cancel asChild>
                            <Button type="button" variant="outline" className="rounded-xl text-xs font-semibold">
                                {cancelLabel}
                            </Button>
                        </AlertDialog.Cancel>
                        <AlertDialog.Action asChild>
                            <Button
                                type="button"
                                variant={variant === 'destructive' ? 'destructive' : 'default'}
                                onClick={() => {
                                    onConfirm?.();
                                    onClose();
                                }}
                                className="rounded-xl text-xs font-semibold"
                            >
                                {confirmLabel}
                            </Button>
                        </AlertDialog.Action>
                    </div>
                </AlertDialog.Content>
            </AlertDialog.Portal>
        </AlertDialog.Root>
    );
}
