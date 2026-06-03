import { useEffect, useState, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuthStore } from '../../stores/authStore';
import api from '../../lib/axios';
import { io } from 'socket.io-client';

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

    // Listen for real-time notifications via WebSocket
    const socket = io('http://localhost:3000');
    socket.on('system_event', (event: any) => {
      // Whenever database updates or a borrow occurs, refresh notifications
      if (event.eventType === 'BOOK_BORROWED' || event.eventType === 'DB_UPDATE' || event.eventType === 'SYSTEM_TASK') {
        fetchNotifications();
      }
    });

    // Close notification dropdown when clicking outside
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

  const unreadCount = notifications.filter(n => n.status === 'UNREAD').length;

  return (
    <nav className="bg-charcoal/80 backdrop-blur-xl border-b border-white/[0.06] px-8 py-3.5 flex justify-between items-center sticky top-0 z-50 shadow-lg">
      <div className="flex items-center space-x-10">
        <div className="flex items-center space-x-2.5 cursor-pointer" onClick={() => navigate('/')}>
          <svg className="w-6 h-6 text-[#F59E0B] animate-pulse-gold rounded-full" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
          </svg>
          <span className="font-serif text-lg font-extrabold text-[#F59E0B] tracking-widest uppercase">Smart Library</span>
        </div>

        {user?.role === 'LIBRARIAN' && (
          <div className="flex items-center space-x-8">
            <button
              onClick={() => navigate('/librarian/dashboard')}
              className={`text-sm tracking-wide transition-all cursor-pointer font-medium ${
                location.pathname === '/librarian/dashboard' ? 'text-[#F59E0B] font-semibold border-b-2 border-[#F59E0B] pb-1' : 'text-slate-400 hover:text-[#F59E0B]'
              }`}
            >
              Management Console
            </button>
            <button
              onClick={() => navigate('/librarian/visualizer')}
              className={`text-sm tracking-wide transition-all cursor-pointer font-medium ${
                location.pathname === '/librarian/visualizer' ? 'text-[#F59E0B] font-semibold border-b-2 border-[#F59E0B] pb-1' : 'text-slate-400 hover:text-[#F59E0B]'
              }`}
            >
              System Engine Visualizer
            </button>
          </div>
        )}
        {user?.role === 'STUDENT' && (
          <div className="flex items-center space-x-8">
            <button
              onClick={() => navigate('/student/dashboard')}
              className={`text-sm tracking-wide transition-all cursor-pointer font-medium ${
                location.pathname === '/student/dashboard' ? 'text-[#F59E0B] font-semibold border-b-2 border-[#F59E0B] pb-1' : 'text-slate-400 hover:text-[#F59E0B]'
              }`}
            >
              Student Portal Dashboard
            </button>
          </div>
        )}
      </div>

      <div className="flex items-center space-x-6">
        {/* Notification Bell Icon */}
        {user && (
          <div className="relative" ref={dropdownRef}>
            <button
              onClick={() => setShowNotifications(!showNotifications)}
              className="relative p-2 rounded-full hover:bg-white/[0.03] text-slate-300 hover:text-[#F59E0B] transition-all outline-none cursor-pointer"
            >
              <svg className="w-5.5 h-5.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
              </svg>
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 bg-[#F59E0B] text-black text-[9px] font-extrabold h-4.5 w-4.5 rounded-full flex items-center justify-center border border-[#0F172A] shadow-md">
                  {unreadCount}
                </span>
              )}
            </button>

            {showNotifications && (
              <div className="absolute right-0 mt-3 w-84 bg-[#0F172A] border border-white/[0.08] rounded-2xl shadow-2xl overflow-hidden z-50">
                <div className="px-4 py-3.5 bg-white/[0.02] border-b border-white/[0.06] flex justify-between items-center">
                  <h4 className="font-serif font-semibold text-[#F59E0B]">Notifications & Alerts</h4>
                  <span className="text-[10px] bg-white/[0.05] text-slate-400 px-2 py-0.5 rounded font-mono">{unreadCount} New</span>
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-white/[0.04]">
                  {notifications.length === 0 ? (
                    <div className="px-4 py-8 text-center text-xs text-slate-500 font-mono">No alerts registered.</div>
                  ) : (
                    notifications.map(n => (
                      <div
                        key={n.id}
                        onClick={() => n.status === 'UNREAD' && handleMarkAsRead(n.id)}
                        className={`p-3.5 text-left transition-colors cursor-pointer ${
                          n.status === 'UNREAD' ? 'bg-[#F59E0B]/5 hover:bg-[#F59E0B]/10' : 'hover:bg-white/[0.02]'
                        }`}
                      >
                        <div className="flex justify-between items-start mb-1">
                          <span className={`text-[9px] font-bold font-mono tracking-wider px-1.5 py-0.5 rounded ${
                            n.type === 'OVERDUE' ? 'bg-red-500/10 text-red-400' :
                            n.type === 'BORROW_APPROVED' ? 'bg-green-500/10 text-green-400' :
                            'bg-amber-500/10 text-[#F59E0B]'
                          }`}>
                            {n.type}
                          </span>
                          <span className="text-[9px] text-slate-500 font-mono">
                            {new Date(n.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                        <h5 className={`text-xs font-semibold ${n.status === 'UNREAD' ? 'text-white' : 'text-slate-400'}`}>
                          {n.title}
                        </h5>
                        <p className="text-[10px] text-slate-400 mt-1.5 leading-relaxed">{n.message}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="flex items-center space-x-4 border-l border-white/[0.06] pl-6">
          <div className="text-right">
            <div className="text-xs font-semibold text-slate-200 leading-tight">{user?.name}</div>
            <div className="text-[10px] text-[#F59E0B] font-mono tracking-wider uppercase mt-0.5">{user?.role}</div>
          </div>
          <button
            onClick={handleLogout}
            className="text-[11px] bg-red-500/10 text-red-400 hover:bg-red-500/20 border border-red-500/20 px-3.5 py-2 rounded-xl transition-colors font-semibold cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </div>
    </nav>
  );
};
