import { useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { useAuth } from '../contexts/AuthContext';
import { Button, Input } from '@/components/ui';
import logo from '../assets/logo.png';
import { Loader2, ArrowRight, Eye, EyeOff } from 'lucide-react';

export function Login() {
    const { login, signup, loginWithGoogle, isGoogleEnabled } = useAuth();
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');
    const [isSignUp, setIsSignUp] = useState(false);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);

    const handleGoogleLogin = async () => {
        setIsLoading(true);
        setError('');
        try {
            await loginWithGoogle();
        } catch (err) {
            console.error(err);
            setError(err?.message || 'Falha ao autenticar com Google');
        } finally {
            setIsLoading(false);
        }
    };

    const handleEmailAuth = async (e) => {
        e.preventDefault();
        setIsLoading(true);
        setError('');

        if (!email || !password) {
            setError('Por favor insira email e senha');
            setIsLoading(false);
            return;
        }

        if (isSignUp && password.length < 8) {
            setError('A senha deve ter no mínimo 8 caracteres');
            setIsLoading(false);
            return;
        }

        try {
            if (isSignUp) {
                await signup(email, password);
            } else {
                await login(email, password);
            }
        } catch (err) {
            console.error(err);
            setError(err?.message || `Falha ao ${isSignUp ? 'cadastrar' : 'entrar'}`);
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <main className="relative min-h-screen overflow-hidden flex items-center justify-center bg-slate-50/70 p-4 selection:bg-slate-900 selection:text-white">
            <Helmet>
                <title>{isSignUp ? 'Criar Conta - Precious' : 'Entrar - Precious'}</title>
                <meta name="description" content="Acesse com segurança seu painel do Precious para gerenciar finanças e patrimônio." />
            </Helmet>

            {/* Subtle background ambient glow */}
            <div className="absolute top-1/4 -left-20 w-96 h-96 bg-blue-100/50 rounded-full blur-3xl pointer-events-none" aria-hidden="true" />
            <div className="absolute bottom-1/4 -right-20 w-96 h-96 bg-emerald-100/40 rounded-full blur-3xl pointer-events-none" aria-hidden="true" />

            <div className="relative z-10 w-full max-w-md">
                <div className="bg-white border border-slate-200/80 rounded-3xl p-8 sm:p-10 shadow-xl shadow-slate-200/50 text-slate-900">

                    {/* Header with Logo */}
                    <div className="text-center space-y-2 mb-8">
                        <div className="inline-flex items-center justify-center p-3 rounded-2xl bg-slate-50 border border-slate-100 shadow-xs mb-2">
                            <img src={logo} alt="Precious" className="h-10 w-auto object-contain" />
                        </div>
                        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
                            {isSignUp ? 'Criar sua conta' : 'Bem-vindo de volta'}
                        </h1>
                        <p className="text-xs sm:text-sm text-slate-500">
                            {isSignUp
                                ? 'Gerencie seu patrimônio e investimentos em um só lugar'
                                : 'Acesse seu painel financeiro e acompanhe sua evolução'}
                        </p>
                    </div>

                    {error && (
                        <div role="alert" className="mb-6 bg-rose-50 border border-rose-200 text-rose-700 p-3.5 rounded-xl text-xs text-center font-medium">
                            {error}
                        </div>
                    )}

                    <form onSubmit={handleEmailAuth} className="space-y-4">
                        <div className="space-y-1.5">
                            <label htmlFor="login-email" className="text-xs font-bold text-slate-500 uppercase tracking-wider">Email</label>
                            <Input
                                id="login-email"
                                type="email"
                                autoComplete="email"
                                placeholder="seu@email.com"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                disabled={isLoading}
                                className="bg-slate-50/60 border-slate-200 text-slate-900 placeholder:text-slate-400 focus-visible:ring-slate-900 h-11 rounded-xl text-xs"
                                required
                            />
                        </div>
                        <div className="space-y-1.5">
                            <label htmlFor="login-password" className="text-xs font-bold text-slate-500 uppercase tracking-wider">Senha</label>
                            <div className="relative">
                                <Input
                                    id="login-password"
                                    type={showPassword ? 'text' : 'password'}
                                    autoComplete={isSignUp ? 'new-password' : 'current-password'}
                                    placeholder="••••••••"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    disabled={isLoading}
                                    className="bg-slate-50/60 border-slate-200 text-slate-900 placeholder:text-slate-400 focus-visible:ring-slate-900 h-11 rounded-xl text-xs pr-10"
                                    required
                                    minLength={isSignUp ? 8 : undefined}
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword((prev) => !prev)}
                                    aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 transition-colors"
                                >
                                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                                </button>
                            </div>
                        </div>

                        <Button
                            type="submit"
                            variant="default"
                            size="lg"
                            className="w-full h-11 text-xs font-bold bg-slate-900 text-white hover:bg-slate-800 transition-all rounded-xl shadow-sm mt-2 cursor-pointer"
                            disabled={isLoading}
                        >
                            {isLoading ? (
                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            ) : (
                                <span className="flex items-center justify-center gap-2">
                                    {isSignUp ? 'Criar Conta' : 'Entrar na Plataforma'}
                                    <ArrowRight size={15} />
                                </span>
                            )}
                        </Button>
                    </form>

                    {isGoogleEnabled && (
                        <>
                            <div className="relative my-6">
                                <div className="absolute inset-0 flex items-center">
                                    <span className="w-full border-t border-slate-200" />
                                </div>
                                <div className="relative flex justify-center text-[10px] uppercase font-bold">
                                    <span className="bg-white px-3 text-slate-500 tracking-wider">
                                        Ou continue com
                                    </span>
                                </div>
                            </div>

                            <Button
                                variant="outline"
                                size="lg"
                                className="w-full h-11 text-xs font-semibold bg-white border-slate-200 text-slate-700 hover:bg-slate-50 transition-all rounded-xl shadow-xs cursor-pointer"
                                onClick={handleGoogleLogin}
                                disabled={isLoading}
                            >
                                <svg className="mr-2.5 h-4 w-4" aria-hidden="true" focusable="false" data-prefix="fab" data-icon="google" role="img" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 488 512">
                                    <path fill="#4285F4" d="M488 261.8C488 403.3 391.1 504 248 504 110.8 504 0 393.2 0 256S110.8 8 248 8c66.8 0 123 24.5 166.3 64.9l-67.5 64.9C258.5 52.6 94.3 116.6 94.3 256c0 86.5 69.1 156.6 153.7 156.6 98.2 0 135-70.4 140.8-106.9H248v-85.3h236.1c2.3 12.7 3.9 24.9 3.9 41.4z"></path>
                                </svg>
                                Conta Google
                            </Button>
                        </>
                    )}

                    <div className="text-center text-xs mt-6">
                        <span className="text-slate-500">
                            {isSignUp ? "Já possui uma conta? " : "Não tem uma conta? "}
                        </span>
                        <button
                            type="button"
                            className="font-bold text-slate-900 hover:underline underline-offset-4 cursor-pointer"
                            onClick={() => {
                                setIsSignUp(!isSignUp);
                                setError('');
                            }}
                            disabled={isLoading}
                        >
                            {isSignUp ? 'Fazer login' : 'Cadastre-se'}
                        </button>
                    </div>
                </div>
            </div>
        </main>
    );
}
