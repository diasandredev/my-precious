import React from 'react';
import { NavLink } from 'react-router-dom';
import {
    LayoutDashboard,
    Wallet,
    TrendingUp,
    Calendar as CalendarIcon,
    Settings,
    LogOut,
    Lightbulb,
    X,
    FileBarChart2,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import logo from '../../assets/logo.png';
import { useAuth } from '../../contexts/AuthContext';
import { useData } from '../../contexts/DataContext';
import { analyzeTrends, calculateMonthlyExpenses } from '../../lib/insights';
import { format } from 'date-fns';

function SidebarItem({ item, onNavigate }) {
    return (
        <NavLink
            to={item.id}
            onClick={onNavigate}
            className={({ isActive }) => cn(
                "group flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900",
                isActive
                    ? "bg-slate-900 text-white shadow-sm shadow-slate-900/10 font-semibold"
                    : "text-slate-600 hover:text-slate-900 hover:bg-slate-100/80"
            )}
        >
            {({ isActive }) => (
                <>
                    <div className={cn(
                        "flex items-center justify-center rounded-lg p-1 transition-colors",
                        isActive ? "text-white" : "text-slate-500 group-hover:text-slate-900"
                    )}>
                        <item.icon size={18} strokeWidth={isActive ? 2.5 : 2} />
                    </div>
                    <span className="flex-1 text-left tracking-tight">{item.label}</span>
                    {item.badge && (
                        typeof item.badge === 'object' ? (
                            <div className="flex items-center gap-0.5 rounded-full overflow-hidden text-[10px] font-bold">
                                {item.badge.alert > 0 && (
                                    <span className="bg-rose-500 text-white px-1.5 py-0.5 rounded-full min-w-[1.2rem] text-center shadow-xs">
                                        {item.badge.alert}
                                        <span className="sr-only"> alertas críticos</span>
                                    </span>
                                )}
                                {item.badge.warning > 0 && (
                                    <span className="bg-amber-500 text-white px-1.5 py-0.5 rounded-full min-w-[1.2rem] text-center shadow-xs">
                                        {item.badge.warning}
                                        <span className="sr-only"> avisos</span>
                                    </span>
                                )}
                                {item.badge.good > 0 && (
                                    <span className="bg-emerald-500 text-white px-1.5 py-0.5 rounded-full min-w-[1.2rem] text-center shadow-xs">
                                        {item.badge.good}
                                        <span className="sr-only"> destaques positivos</span>
                                    </span>
                                )}
                            </div>
                        ) : (
                            typeof item.badge === 'number' && item.badge > 0 && (
                                <span className="bg-rose-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full min-w-[1.25rem] text-center">
                                    {item.badge}
                                </span>
                            )
                        )
                    )}
                </>
            )}
        </NavLink>
    );
}

export function Sidebar({ isMobileOpen = false, onCloseMobile }) {
    const { user: currentUser, logout } = useAuth();
    const { data } = useData();

    const handleLogout = async () => {
        try {
            await logout();
        } catch (error) {
            console.error("Logout failed", error);
        }
    };

    const userInitial = currentUser?.displayName?.[0]?.toUpperCase() || currentUser?.email?.[0]?.toUpperCase() || 'P';

    // Calculate Alerts for Badge
    const alertCount = React.useMemo(() => {
        if (!data.transactions.length) return null;

        const now = new Date();
        const currentMonthExpenses = calculateMonthlyExpenses(data.transactions);
        const currentMonthStr = format(now, 'yyyy-MM');
        const currentIndex = currentMonthExpenses.findIndex(m => m.month === currentMonthStr);

        if (currentIndex === -1) return null;

        const currentMonthData = currentMonthExpenses[currentIndex];
        const insights = analyzeTrends(
            currentMonthData,
            currentMonthExpenses,
            currentIndex,
            data.categories
        );

        const counts = {
            alert: insights.filter(i => i.type === 'alert').length,
            warning: insights.filter(i => i.type === 'warning').length,
            good: insights.filter(i => i.type === 'good').length
        };

        if (counts.alert === 0 && counts.warning === 0 && counts.good === 0) return null;
        return counts;
    }, [data.transactions, data.categories]);

    const menuItems = {
        main: [
            { id: '/', label: 'Dashboard', icon: LayoutDashboard },
            { id: '/accounts', label: 'Contas', icon: Wallet },
            { id: '/projections', label: 'Projeções', icon: TrendingUp },
            { id: '/report', label: 'Relatório', icon: FileBarChart2 },
            { id: '/insights', label: 'Insights', icon: Lightbulb, badge: alertCount },
            { id: '/calendar', label: 'Calendário', icon: CalendarIcon },
        ],
        personal: [
            { id: '/settings', label: 'Configurações', icon: Settings },
        ]
    };

    const sidebarContent = (
        <>
            <div className="p-5 pb-4 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                    <img src={logo} alt="Precious" className="h-8 w-auto object-contain" />
                    <span className="font-bold text-slate-900 tracking-tight text-lg">Precious</span>
                </div>
                {onCloseMobile && (
                    <button
                        type="button"
                        onClick={onCloseMobile}
                        aria-label="Fechar menu"
                        className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                    >
                        <X size={18} />
                    </button>
                )}
            </div>

            <nav aria-label="Menu principal" className="flex-1 overflow-y-auto py-5 px-3 space-y-6 custom-scrollbar">
                <div>
                    <div className="mb-2 px-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                        Menu Principal
                    </div>
                    <div className="space-y-1">
                        {menuItems.main.map((item) => (
                            <SidebarItem key={item.id} item={item} onNavigate={onCloseMobile} />
                        ))}
                    </div>
                </div>

                <div>
                    <div className="mb-2 px-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                        Preferências
                    </div>
                    <div className="space-y-1">
                        {menuItems.personal.map((item) => (
                            <SidebarItem key={item.id} item={item} onNavigate={onCloseMobile} />
                        ))}
                    </div>
                </div>
            </nav>

            {/* User Profile & Logout Bottom Card */}
            <div className="p-3 border-t border-slate-100 space-y-2 bg-slate-50/50">
                <div className="flex items-center justify-between p-2 rounded-xl bg-white border border-slate-200/60 shadow-xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-full bg-slate-900 text-white flex items-center justify-center text-xs font-bold shrink-0">
                            {userInitial}
                        </div>
                        <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-800 truncate">
                                {currentUser?.displayName || currentUser?.email?.split('@')[0] || 'Usuário'}
                            </p>
                            <p className="text-[10px] text-slate-500 truncate font-mono">
                                {currentUser?.email || 'Conectado'}
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={handleLogout}
                        title="Sair"
                        aria-label="Sair da conta"
                        className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                    >
                        <LogOut size={16} />
                    </button>
                </div>
            </div>
        </>
    );

    return (
        <>
            {/* Desktop Sidebar */}
            <aside className="hidden lg:flex print:hidden w-64 bg-white/95 backdrop-blur-xl border-r border-slate-200/80 flex-col h-screen sticky top-0 z-30 select-none shadow-[2px_0_12px_rgba(0,0,0,0.02)] shrink-0">
                {sidebarContent}
            </aside>

            {/* Mobile Slide-Over Drawer */}
            {isMobileOpen && (
                <div className="fixed inset-0 z-50 lg:hidden flex">
                    <div
                        className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
                        onClick={onCloseMobile}
                        aria-hidden="true"
                    />
                    <aside
                        aria-label="Menu lateral"
                        className="relative z-10 w-72 max-w-[82vw] bg-white h-full flex flex-col shadow-2xl border-r border-slate-200 animate-in slide-in-from-left duration-200"
                    >
                        {sidebarContent}
                    </aside>
                </div>
            )}
        </>
    );
}
