import { useEffect, useState, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuthStore } from '../../stores/authStore';
import api from '../../lib/axios';
import { io } from 'socket.io-client';
import { motion, AnimatePresence } from 'framer-motion';
import { BookOpen, Bell, LogOut, Shield, Compass, Cpu, Check, AlertCircle, Calendar, Sun, Moon } from 'lucide-react';

interface Notification {
  id: string;
  type: string;
  title: string;
  message: string;
  status: string;
  createdAt: string;
}

export const Navbar = () => {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('theme');
    if (saved === 'light' || saved === 'dark') return saved;
    return 'dark';
  });

  useEffect(() => {
    localStorage.setItem('theme', theme);
    if (theme === 'light') {
      document.documentElement.classList.add('light');
    } else {
      document.documentElement.classList.remove('light');
    }
  }, [theme]);

  const toggleTheme = () => {
    setTheme(prev => prev === 'light' ? 'dark' : 'light');
  };

  const fetchNotifications = async () => {
    if (!user) return;
    try {
      const { data } = await api.get('/notifications');
      setNotifications(data);
    } catch (err) {
      console.error('Error fetching notifications:', err);
    }
  };

  useEffect(() => {
    fetchNotifications();

    const socket = io('http://localhost:3000');
    socket.on('system_event', (event: any) => {
      if (event.eventType === 'BOOK_BORROWED' || event.eventType === 'DB_UPDATE' || event.eventType === 'SYSTEM_TASK') {
        fetchNotifications();
      }
    });

    const handleOutsideClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setShowNotifications(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);

    return () => {
      socket.disconnect();
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [user]);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const handleMarkAsRead = async (id: string) => {
    try {
      await api.put(`/notifications/${id}/read`);
      setNotifications(prev =>
        prev.map(n => (n.id === id ? { ...n, status: 'READ' } : n))
      );
    } catch (err) {
      console.error('Failed to mark notification as read:', err);
    }
  };

  const handleClearAll = async () => {
    try {
      await api.delete('/notifications');
      setNotifications([]);
    } catch (err) {
      console.error('Failed to clear all notifications:', err);
    }
  };

  const unreadCount = notifications.filter(n => n.status === 'UNREAD').length;

  return (
    <nav className="bg-base border-b border-border-default px-6 sm:px-8 py-3.5 flex justify-between items-center sticky top-0 z-50 shadow-md">
      <div className="flex items-center space-x-10">
        {/* Brand Logo */}
        <div 
          className="flex items-center space-x-2.5 cursor-pointer select-none group" 
          onClick={() => navigate('/')}
        >
          <div className="p-1.5 bg-amber-dim rounded-lg border border-border-amber group-hover:border-amber transition-all duration-300">
            <BookOpen className="w-5 h-5 text-amber" />
          </div>
          <div className="flex flex-col">
            <span className="font-display text-base font-extrabold text-gradient-cosmic tracking-wider uppercase select-none leading-none">
              SelfMate
            </span>
            <span className="text-[9px] text-text-secondary font-mono tracking-wider uppercase leading-none mt-1">
              Smart Library Assistant
            </span>
          </div>
        </div>

        {/* Navigation Links with custom active indicator lines */}
        <div className="hidden md:flex items-center space-x-1">
          {user?.role === 'LIBRARIAN' && (
            <>
              <button
                onClick={() => navigate('/librarian/dashboard')}
                className={`px-4 py-1.5 rounded-xl text-xs font-semibold tracking-wide transition-all duration-300 relative cursor-pointer ${
                  location.pathname === '/librarian/dashboard' 
                    ? 'text-white' 
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <span className="flex items-center space-x-1.5">
                  <Compass className="w-3.5 h-3.5" />
                  <span>Management Console</span>
                </span>
                {location.pathname === '/librarian/dashboard' && (
                  <motion.div
                    layoutId="active-nav-indicator"
                    className="absolute bottom-[-14px] left-0 right-0 h-[3px] bg-amber rounded-full shadow-[0_0_10px_var(--amber)]"
                    transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                  />
                )}
              </button>

              <button
                onClick={() => navigate('/librarian/visualizer')}
                className={`px-4 py-1.5 rounded-xl text-xs font-semibold tracking-wide transition-all duration-300 relative cursor-pointer ${
                  location.pathname === '/librarian/visualizer' 
                    ? 'text-white' 
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <span className="flex items-center space-x-1.5">
                  <Cpu className="w-3.5 h-3.5" />
                  <span>Engine Visualizer</span>
                </span>
                {location.pathname === '/librarian/visualizer' && (
                  <motion.div
                    layoutId="active-nav-indicator"
                    className="absolute bottom-[-14px] left-0 right-0 h-[3px] bg-amber rounded-full shadow-[0_0_10px_var(--amber)]"
                    transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                  />
                )}
              </button>
            </>
          )}

          {user?.role === 'STUDENT' && (
            <button
              onClick={() => navigate('/student/dashboard')}
              className={`px-4 py-1.5 rounded-xl text-xs font-semibold tracking-wide transition-all duration-300 relative cursor-pointer ${
                location.pathname === '/student/dashboard' 
                  ? 'text-white' 
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <span className="flex items-center space-x-1.5">
                <Compass className="w-3.5 h-3.5" />
                <span>Student Reader Panel</span>
              </span>
              {location.pathname === '/student/dashboard' && (
                <motion.div
                  layoutId="active-nav-indicator"
                  className="absolute bottom-[-14px] left-0 right-0 h-[3px] bg-amber rounded-full shadow-[0_0_10px_var(--amber)]"
                  transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                />
              )}
            </button>
          )}
        </div>
      </div>

      <div className="flex items-center space-x-4">
        {/* Theme Toggle Button */}
        <button
          onClick={toggleTheme}
          className="p-2 rounded-xl border border-transparent hover:bg-white/[0.04] text-text-secondary hover:text-text-primary transition-all duration-300 cursor-pointer flex items-center justify-center"
          title={theme === 'light' ? "Switch to Dark Mode" : "Switch to Light Mode"}
        >
          {theme === 'light' ? <Moon className="w-4.5 h-4.5" /> : <Sun className="w-4.5 h-4.5" />}
        </button>

        {/* Notification Bell Dropdown */}
        {user && (
          <div className="relative" ref={dropdownRef}>
            <button
              onClick={() => setShowNotifications(!showNotifications)}
              className={`relative p-2 rounded-xl transition-all duration-300 cursor-pointer border ${
                showNotifications 
                  ? 'bg-white/[0.04] text-white border-white/[0.1]' 
                  : 'hover:bg-white/[0.02] text-slate-400 hover:text-white border-transparent'
              }`}
            >
              <Bell className="w-4.5 h-4.5" />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 bg-accent-rose text-white text-[8px] font-extrabold h-4 w-4 rounded-full flex items-center justify-center border border-navy shadow-md animate-pulse">
                  {unreadCount}
                </span>
              )}
            </button>

            <AnimatePresence>
              {showNotifications && (
                <motion.div
                  initial={{ opacity: 0, y: 10, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 10, scale: 0.95 }}
                  transition={{ duration: 0.2 }}
                  className="absolute right-0 mt-3.5 w-80 bg-overlay border border-border-default rounded-2xl shadow-2xl overflow-hidden z-50"
                >
                  <div className="px-4 py-3 bg-white/[0.01] border-b border-border-subtle flex justify-between items-center">
                    <h4 className="text-xs font-semibold text-text-primary">Alerts & System Logs</h4>
                    <div className="flex items-center gap-2">
                      {notifications.length > 0 && (
                        <button 
                          onClick={handleClearAll}
                          className="text-[9px] text-danger hover:text-red-500 font-semibold cursor-pointer underline uppercase tracking-wider"
                        >
                          Clear
                        </button>
                      )}
                      <span className="text-[9px] bg-amber-dim text-text-amber border border-border-amber px-2 py-0.5 rounded-full font-mono font-bold uppercase tracking-wider">
                        {unreadCount} Pending
                      </span>
                    </div>
                  </div>

                  <div className="max-h-64 overflow-y-auto divide-y divide-border-subtle">
                    {notifications.length === 0 ? (
                      <div className="px-4 py-10 text-center text-xs text-text-muted font-mono">
                        No notifications registered.
                      </div>
                    ) : (
                      notifications.map(n => (
                        <div
                          key={n.id}
                          onClick={() => n.status === 'UNREAD' && handleMarkAsRead(n.id)}
                          className={`p-3.5 text-left transition-colors cursor-pointer flex gap-3 ${
                            n.status === 'UNREAD' 
                              ? 'bg-amber-dim hover:bg-amber-glow' 
                              : 'hover:bg-raised'
                          }`}
                        >
                          <div className="mt-0.5">
                            {n.type === 'OVERDUE' ? (
                              <div className="p-1 bg-red-500/10 rounded-lg border border-red-500/20 text-danger">
                                <AlertCircle className="w-3.5 h-3.5" />
                              </div>
                            ) : n.type === 'BORROW_APPROVED' ? (
                              <div className="p-1 bg-green-500/10 rounded-lg border border-green-500/20 text-success">
                                <Check className="w-3.5 h-3.5" />
                              </div>
                            ) : (
                              <div className="p-1 bg-amber-dim rounded-lg border border-border-amber text-text-amber">
                                <Calendar className="w-3.5 h-3.5" />
                              </div>
                            )}
                          </div>
                          <div className="flex-1">
                            <div className="flex justify-between items-start mb-0.5">
                              <span className={`text-[8px] font-bold font-mono tracking-wider uppercase ${
                                n.type === 'OVERDUE' ? 'text-danger' :
                                n.type === 'BORROW_APPROVED' ? 'text-success' :
                                'text-text-amber'
                              }`}>
                                {n.type}
                              </span>
                              <span className="text-[8px] text-text-muted font-mono">
                                {new Date(n.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </span>
                            </div>
                            <h5 className={`text-xs font-semibold ${n.status === 'UNREAD' ? 'text-text-primary font-semibold' : 'text-text-secondary font-normal'}`}>
                              {n.title}
                            </h5>
                            <p className="text-[10px] text-text-secondary mt-1 leading-relaxed">
                              {n.message}
                            </p>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}

        {/* User Card & Logout button */}
        <div className="flex items-center space-x-4 border-l border-border-default pl-5">
          <div className="text-right hidden sm:block">
            <div className="text-xs font-bold text-text-primary leading-tight">{user?.name}</div>
            <div className="text-[9px] text-text-amber font-mono tracking-widest uppercase mt-0.5 flex items-center justify-end space-x-1">
              <Shield className="w-2.5 h-2.5" />
              <span>{user?.role}</span>
            </div>
          </div>
          
          <button
            onClick={handleLogout}
            title="Sign Out"
            className="p-2 rounded-xl bg-danger/10 text-danger hover:bg-danger/20 border border-danger/10 hover:border-danger/30 transition-all duration-300 cursor-pointer flex items-center justify-center"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </nav>
  );
};
