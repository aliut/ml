import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../lib/axios';
import { useAuthStore } from '../stores/authStore';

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
    <div className="min-h-screen flex flex-col md:flex-row items-center justify-center bg-[#0A1128] text-white p-6 relative">
      {/* Decorative backdrop elements */}
      <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-[#D4AF37]/5 rounded-full filter blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-blue-500/5 rounded-full filter blur-3xl pointer-events-none" />

      {/* Main card */}
      <div className="glass-panel rounded-2xl shadow-2xl flex flex-col md:flex-row max-w-4xl w-full overflow-hidden relative z-10">
        
        {/* Left Side: Brand branding */}
        <div className="md:w-1/2 bg-[#1C1E26]/50 p-10 flex flex-col justify-between border-b md:border-b-0 md:border-r border-[#D4AF37]/15">
          <div className="space-y-4">
            <div className="flex items-center space-x-3">
              <svg className="w-8 h-8 text-[#D4AF37] animate-pulse-gold" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
              </svg>
              <h1 className="font-serif text-2xl font-bold text-[#D4AF37] tracking-wider">SMART LIBRARY</h1>
            </div>
            
            <p className="text-xs text-gray-400 font-mono">AI-Powered Smart Library Management System v3.0</p>
          </div>

          <div className="my-8 md:my-0 space-y-6">
            <h2 className="font-serif text-3xl font-bold leading-tight text-white">
              A Midnight Academy <span className="text-[#D4AF37]">Reading Room</span>
            </h2>
            <p className="text-xs text-gray-400 leading-relaxed font-sans">
              Enter the academic workspace. Our library matches SQLite record indexing, real-time Socket.IO broadcasts, and LM Studio LLM provider connections together to create a unified catalog management experience.
            </p>
          </div>

          {/* Quick Click Demo Credentials */}
          <div className="space-y-2.5">
            <h4 className="text-[10px] font-bold text-gray-500 uppercase tracking-widest font-mono">Demo Accounts Quick Login</h4>
            <div className="flex flex-col sm:flex-row space-y-2 sm:space-y-0 sm:space-x-2">
              <button
                type="button"
                onClick={() => fillCredentials('admin')}
                className="flex-1 text-[11px] bg-black/40 border border-[#D4AF37]/25 text-[#D4AF37] hover:bg-[#D4AF37]/10 px-3 py-2 rounded-lg font-mono font-medium transition-all text-center cursor-pointer"
              >
                Librarian Portal
              </button>
              <button
                type="button"
                onClick={() => fillCredentials('student')}
                className="flex-1 text-[11px] bg-black/40 border border-blue-500/25 text-blue-400 hover:bg-blue-500/10 px-3 py-2 rounded-lg font-mono font-medium transition-all text-center cursor-pointer"
              >
                Student Portal
              </button>
            </div>
          </div>
        </div>

        {/* Right Side: Auth Form */}
        <div className="md:w-1/2 p-10 flex flex-col justify-center">
          <h2 className="font-serif text-2xl font-bold mb-1 text-white">Sign In</h2>
          <p className="text-xs text-gray-400 mb-6">Access your student dashboard or librarian admin controls.</p>
          
          {error && (
            <div className="bg-red-500/10 border border-red-500/25 text-red-200 text-xs p-3 rounded-lg mb-4 font-mono">
              {error}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Email Address</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-4 py-2.5 bg-black/45 border border-gray-800 rounded-lg text-sm focus:border-[#D4AF37] outline-none transition-all"
                placeholder="e.g. ali@library.com"
                required
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-4 py-2.5 bg-black/45 border border-gray-800 rounded-lg text-sm focus:border-[#D4AF37] outline-none transition-all"
                placeholder="••••••••"
                required
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-[#D4AF37] hover:bg-[#FFBF00] text-black font-bold py-2.5 rounded-lg text-sm transition-all disabled:opacity-40 flex items-center justify-center space-x-2 cursor-pointer"
            >
              {loading ? (
                <>
                  <div className="animate-spin rounded-full h-4 w-4 border-2 border-black border-t-transparent" />
                  <span>Authenticating...</span>
                </>
              ) : (
                <span>Access Reading Room</span>
              )}
            </button>
          </form>
        </div>

      </div>
    </div>
  );
};
