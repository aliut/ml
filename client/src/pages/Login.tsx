import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../lib/axios';
import { useAuthStore } from '../stores/authStore';
import { motion } from 'framer-motion';
import { BookOpen, Mail, Lock, Sparkles, ArrowRight } from 'lucide-react';

export const Login: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { setTokens, setUser } = useAuthStore();
  const navigate = useNavigate();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const { data } = await api.post('/auth/login', { email, password });
      setTokens(data.accessToken, data.refreshToken);
      setUser(data.user);
      
      if (data.user.role === 'LIBRARIAN') {
        navigate('/librarian/dashboard');
      } else {
        navigate('/student/dashboard');
      }
    } catch (err: any) {
      setError(err.response?.data?.error || 'Authentication credentials rejected.');
    } finally {
      setLoading(false);
    }
  };

  const fillCredentials = (role: 'admin' | 'student') => {
    if (role === 'admin') {
      setEmail('admin@library.com');
      setPassword('Admin@1234');
    } else {
      setEmail('ali@library.com');
      setPassword('Student@1234');
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-dark-obsidian text-white p-4 sm:p-6 relative overflow-hidden">
      {/* Dynamic Glowing Ambient Circles */}
      <div className="absolute top-10 left-10 w-72 sm:w-96 h-72 sm:h-96 bg-amber-dim rounded-full filter blur-3xl pointer-events-none opacity-40" />
      <div className="absolute bottom-10 right-10 w-72 sm:w-96 h-72 sm:h-96 bg-amber-dim rounded-full filter blur-3xl pointer-events-none opacity-40" />
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-80 h-80 bg-amber-dim rounded-full filter blur-3xl pointer-events-none opacity-30" />

      {/* Cyber Grid overlay for depth */}
      <div className="absolute inset-0 cyber-grid pointer-events-none opacity-40" />

      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: 'easeOut' }}
        className="glass-panel max-w-4xl w-full rounded-3xl shadow-2xl flex flex-col md:flex-row overflow-hidden relative z-10 border border-white/[0.08]"
      >
        
        {/* Left Side: Brand Panel */}
        <div className="md:w-1/2 bg-navy/40 p-8 sm:p-12 flex flex-col justify-between border-b md:border-b-0 md:border-r border-white/[0.08] relative">
          <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-accent-indigo/10 to-transparent pointer-events-none rounded-bl-full" />
          
          <div className="space-y-4">
            <div className="flex items-center space-x-3">
              <div className="p-2.5 bg-amber-dim rounded-xl border border-border-amber shadow-lg">
                <BookOpen className="w-6 h-6 text-amber animate-pulse" />
              </div>
              <h1 className="font-display text-xl font-extrabold tracking-widest text-gradient-cosmic">
                SELFMATE
              </h1>
            </div>
            <p className="text-[10px] text-amber font-mono uppercase tracking-wider bg-amber-dim border border-border-amber px-2.5 py-1 rounded-full inline-block">
              ⚡ Smart Library Assistant v3.0
            </p>
          </div>

          <div className="my-10 md:my-0 space-y-6">
            <h2 className="font-serif text-3xl sm:text-4xl font-semibold leading-tight text-white">
              A Premium <br />
              <span className="text-gradient-gold">Academic Space</span>
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed font-sans max-w-sm">
              Experience the future of catalog management. Seamlessly bridging lightning-fast Prisma queries, live Socket.IO connection visualizers, and local AI agent execution.
            </p>
          </div>

          {/* Quick Demo Credentials Selection */}
          <div className="space-y-3">
            <div className="flex items-center space-x-2">
              <Sparkles className="w-3.5 h-3.5 text-accent-gold" />
              <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest font-mono">
                One-Click Demo Portals
              </h4>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                onClick={() => fillCredentials('admin')}
                className="flex-1 text-[11px] bg-white/[0.02] border border-white/[0.08] text-accent-gold hover:border-accent-gold/40 hover:bg-accent-gold/5 px-4 py-2.5 rounded-xl font-mono font-semibold transition-all duration-300 flex items-center justify-center space-x-2 cursor-pointer shadow-sm"
              >
                <span>Librarian Admin</span>
              </button>
              <button
                type="button"
                onClick={() => fillCredentials('student')}
                className="flex-1 text-[11px] bg-white/[0.02] border border-white/[0.08] text-accent-cyan hover:border-accent-cyan/40 hover:bg-accent-cyan/5 px-4 py-2.5 rounded-xl font-mono font-semibold transition-all duration-300 flex items-center justify-center space-x-2 cursor-pointer shadow-sm"
              >
                <span>Student Reader</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Side: Authentication Form */}
        <div className="md:w-1/2 p-8 sm:p-12 flex flex-col justify-center bg-white/[0.01]">
          <div className="mb-8">
            <h2 className="text-2xl font-bold text-white tracking-wide">Welcome Back</h2>
            <p className="text-xs text-slate-400 mt-1.5">Sign in to initialize session tokens and credentials.</p>
          </div>
          
          {error && (
            <motion.div 
              initial={{ opacity: 0, y: -5 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-red-500/10 border border-red-500/20 text-red-200 text-xs p-3.5 rounded-xl mb-6 font-mono leading-relaxed"
            >
              ⚠️ {error}
            </motion.div>
          )}

          <form onSubmit={handleLogin} className="space-y-5">
            <div className="space-y-1.5">
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                Email Address
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-500">
                  <Mail className="w-4 h-4" />
                </div>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 bg-black/35 border border-white/[0.08] rounded-xl text-sm focus:border-accent-indigo outline-none transition-all duration-300 placeholder-slate-600 font-sans border-glow-indigo text-slate-200 focus:bg-black/55"
                  placeholder="name@library.com"
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                Security Password
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-500">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 bg-black/35 border border-white/[0.08] rounded-xl text-sm focus:border-accent-indigo outline-none transition-all duration-300 placeholder-slate-600 font-sans border-glow-indigo text-slate-200 focus:bg-black/55"
                  placeholder="••••••••"
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full mt-2 bg-gradient-to-r from-accent-indigo to-accent-cyan text-white font-semibold py-3 rounded-xl text-sm transition-all duration-300 hover:shadow-[0_4px_20px_rgba(99,102,241,0.4)] disabled:opacity-40 flex items-center justify-center space-x-2 cursor-pointer shadow-md transform active:scale-[0.98]"
            >
              {loading ? (
                <>
                  <div className="animate-spin rounded-full h-4.5 w-4.5 border-2 border-white border-t-transparent" />
                  <span>Validating session...</span>
                </>
              ) : (
                <>
                  <span>Initialize Portal Session</span>
                  <ArrowRight className="w-4 h-4 ml-1" />
                </>
              )}
            </button>
          </form>
        </div>

      </motion.div>
    </div>
  );
};
