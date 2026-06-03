import { useEffect, useState, useRef } from 'react';
import api from '../../lib/axios';
import { useAuthStore } from '../../stores/authStore';

export const StudentDashboard = () => {
  const { user } = useAuthStore();
  const [activeTab, setActiveTab] = useState<'dashboard' | 'browse' | 'borrows' | 'chat' | 'wishlist' | 'profile' | 'stock'>('dashboard');

  // Library & Catalog Data States
  const [books, setBooks] = useState<any[]>([]);
  const [borrows, setBorrows] = useState<any[]>([]);
  const [wishlist, setWishlist] = useState<any[]>([]);
  const [stockRequests, setStockRequests] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Search & Filter States
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedGenre, setSelectedGenre] = useState('All');

  // Book Detail Modal State
  const [selectedBook, setSelectedBook] = useState<any | null>(null);

  // Selected History Item Modal State
  const [selectedHistoryItem, setSelectedHistoryItem] = useState<any | null>(null);

  // AI Chat States
  const [activeConvoId, setActiveConvoId] = useState<string | null>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [inputMessage, setInputMessage] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Profile Form States
  const [profileName, setProfileName] = useState(user?.name || '');
  const [profileEmail, setProfileEmail] = useState(user?.email || '');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [profileMessage, setProfileMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Stock Request Form States
  const [stockTitle, setStockTitle] = useState('');
  const [stockAuthor, setStockAuthor] = useState('');
  const [stockMessage, setStockMessage] = useState<string | null>(null);

  // Fetch initial data
  const loadDashboardData = async () => {
    setLoading(true);
    try {
      const [booksRes, borrowsRes, wishlistRes, stockRes] = await Promise.all([
        api.get('/books'),
        api.get('/borrows/my'),
        api.get('/wishlists'),
        api.get('/stock-requests/my').catch(() => ({ data: [] }))
      ]);
      setBooks(booksRes.data);
      setBorrows(borrowsRes.data);
      setWishlist(wishlistRes.data);
      setStockRequests(stockRes.data);
    } catch (err) {
      console.error('Failed to load portal data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboardData();
  }, []);

  // Fetch conversations when tab switches to chat
  useEffect(() => {
    if (activeTab === 'chat' && user && !activeConvoId) {
      api.get('/ai/conversations')
        .then(res => {
          if (res.data.length > 0) {
            setActiveConvoId(res.data[0].id);
          }
        })
        .catch(err => console.error('Error fetching chat history:', err));
    }
  }, [activeTab]);

  // Fetch messages when active conversation changes
  useEffect(() => {
    if (activeConvoId && activeTab === 'chat') {
      api.get(`/ai/conversations/${activeConvoId}/messages`)
        .then(res => setMessages(res.data))
        .catch(err => console.error('Error fetching conversation messages:', err));
    }
  }, [activeConvoId, activeTab]);

  // Auto-scroll messages to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, chatLoading]);

  // Helper: calculate remaining days for active loans
  const getDaysRemaining = (dueDateStr: string) => {
    const due = new Date(dueDateStr);
    const today = new Date();
    const diffTime = due.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays;
  };

  // Helper: Personalized Recommendations
  const getRecommendations = () => {
    if (books.length === 0) return [];
    
    // Find genres the student has borrowed before
    const pastGenres = borrows
      .map(b => b.bookCopy?.book?.genre)
      .filter(Boolean);

    // If student has no history, return top available books
    if (pastGenres.length === 0) {
      return books
        .filter(b => b.copies?.some((c: any) => c.status === 'AVAILABLE'))
        .slice(0, 3);
    }

    // Rank genres by count
    const genreCounts: Record<string, number> = {};
    pastGenres.forEach(g => {
      genreCounts[g] = (genreCounts[g] || 0) + 1;
    });

    const favoriteGenre = Object.keys(genreCounts).sort((a, b) => genreCounts[b] - genreCounts[a])[0];

    // Filter books matching favorite genre, which are not currently borrowed by this user
    const recommended = books.filter(b => {
      const isFavGenre = b.genre === favoriteGenre;
      const alreadyBorrowed = borrows.some(borrow => borrow.bookCopy?.bookId === b.id && ['ACTIVE', 'PENDING', 'OVERDUE'].includes(borrow.status));
      return isFavGenre && !alreadyBorrowed;
    });

    // If we have recommendations, return them; otherwise fallback to other available books
    if (recommended.length > 0) {
      return recommended.slice(0, 3);
    }
    return books.slice(0, 3);
  };

  // Handle Borrow from catalog
  const handleBorrowBook = async (_bookId: string, copies: any[]) => {
    const availableCopy = copies.find(c => c.status === 'AVAILABLE');
    if (!availableCopy) {
      alert('No available physical copies at the moment.');
      return;
    }

    try {
      await api.post('/borrows/request', { bookCopyId: availableCopy.id });
      alert('Borrow request submitted successfully! Pending librarian approval.');
      loadDashboardData();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Failed to submit borrow request.');
    }
  };

  // Handle Renew from UI
  const handleRenewBook = async (borrowId: string) => {
    try {
      await api.post(`/borrows/${borrowId}/renew`);
      alert('Book renewed successfully! Due date extended.');
      loadDashboardData();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Renewal failed.');
    }
  };

  // Handle Wishlist Toggle
  const handleWishlistToggle = async (bookId: string) => {
    const wishlistItem = wishlist.find(w => w.bookId === bookId);
    try {
      if (wishlistItem) {
        await api.delete(`/wishlists/${wishlistItem.id}`);
      } else {
        await api.post('/wishlists', { bookId });
      }
      loadDashboardData();
    } catch (err) {
      console.error('Failed to toggle wishlist:', err);
    }
  };

  // Handle Profile Update
  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMessage(null);

    if (newPassword && newPassword !== confirmPassword) {
      setProfileMessage({ text: 'Passwords do not match.', type: 'error' });
      return;
    }

    try {
      // Basic update for name/email
      await api.put('/auth/profile', {
        name: profileName,
        email: profileEmail,
        ...(newPassword && { password: newPassword })
      });
      setProfileMessage({ text: 'Profile updated successfully!', type: 'success' });
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      setProfileMessage({ text: err.response?.data?.error || 'Failed to update profile.', type: 'error' });
    }
  };

  // Handle Stock Request Submit
  const handleStockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStockMessage(null);

    try {
      await api.post('/stock-requests', { title: stockTitle, author: stockAuthor });
      setStockMessage('Stock request submitted successfully!');
      setStockTitle('');
      setStockAuthor('');
      loadDashboardData();
    } catch (err: any) {
      setStockMessage(err.response?.data?.error || 'Failed to submit stock request.');
    }
  };

  // Handle Sending Message to AI
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputMessage.trim()) return;

    const userText = inputMessage;
    setInputMessage('');
    setChatLoading(true);

    // Optimistically add user message
    const tempUserMsg = {
      id: Math.random().toString(),
      role: 'user',
      content: userText,
      createdAt: new Date().toISOString()
    };
    setMessages(prev => [...prev, tempUserMsg]);

    try {
      const { data } = await api.post('/ai/chat', {
        conversationId: activeConvoId,
        content: userText
      });

      // Update conversations if we created a new one
      if (!activeConvoId) {
        setActiveConvoId(data.conversationId);
      }

      // Add the real AI response message
      setMessages(prev => {
        // filter out the temporary message to avoid double-rendering, and push real data
        const filtered = prev.filter(m => m.id !== tempUserMsg.id);
        return [...filtered, data.userMessage, data.aiMessage];
      });

      // Reload dashboard data in case the AI triggered system updates (borrow requests, renews, etc.)
      loadDashboardData();
    } catch (err) {
      console.error('AI chat failed:', err);
      setMessages(prev => [
        ...prev,
        {
          id: Math.random().toString(),
          role: 'assistant',
          content: 'Sorry, I encountered an issue connecting to the library assistant service. Please check if your LLM provider is running.'
        }
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  // Filter books matching search and genre
  const filteredBooks = books.filter(b => {
    const matchesSearch = b.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          b.author.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          b.description.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesGenre = selectedGenre === 'All' || b.genre === selectedGenre;
    return matchesSearch && matchesGenre;
  });

  const genresList = ['All', 'Fiction', 'Technology', 'History', 'Psychology', 'Philosophy', 'Self-Help'];

  // Calculate some user stats for Dashboard Overview
  const activeBorrows = borrows.filter(b => b.status === 'ACTIVE' || b.status === 'OVERDUE');
  const pendingRequests = borrows.filter(b => b.status === 'PENDING');
  const overdueBorrows = borrows.filter(b => b.status === 'OVERDUE');
  return (
    <div className="flex min-h-screen bg-[#030712] text-slate-100 selection:bg-amber-500/25 selection:text-white">
      {/* Sidebar navigation */}
      <aside className="w-64 bg-[#0F172A] border-r border-white/[0.04] p-6 flex flex-col justify-between">
        <div>
          <div className="mb-8 text-center md:text-left">
            <h2 className="font-serif text-[#F59E0B] text-2xl font-bold tracking-wide">Portal Menu</h2>
            <p className="text-xs text-slate-500 font-mono mt-1">Student ID: {user?.studentId || 'N/A'}</p>
          </div>
          <nav className="space-y-2">
            <button
              onClick={() => setActiveTab('dashboard')}
              className={`w-full flex items-center space-x-3 px-4 py-2.5 rounded-xl text-sm transition-all cursor-pointer font-medium ${
                activeTab === 'dashboard' ? 'bg-[#F59E0B]/10 text-[#F59E0B] border-l-4 border-[#F59E0B]' : 'text-slate-400 hover:bg-white/[0.02] hover:text-white'
              }`}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
              </svg>
              <span>Dashboard Home</span>
            </button>

            <button
              onClick={() => setActiveTab('browse')}
              className={`w-full flex items-center space-x-3 px-4 py-2.5 rounded-xl text-sm transition-all cursor-pointer font-medium ${
                activeTab === 'browse' ? 'bg-[#F59E0B]/10 text-[#F59E0B] border-l-4 border-[#F59E0B]' : 'text-slate-400 hover:bg-white/[0.02] hover:text-white'
              }`}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
              </svg>
              <span>Browse Catalog</span>
            </button>

            <button
              onClick={() => setActiveTab('borrows')}
              className={`w-full flex items-center space-x-3 px-4 py-2.5 rounded-xl text-sm transition-all cursor-pointer font-medium ${
                activeTab === 'borrows' ? 'bg-[#F59E0B]/10 text-[#F59E0B] border-l-4 border-[#F59E0B]' : 'text-slate-400 hover:bg-white/[0.02] hover:text-white'
              }`}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
              </svg>
              <span>My Borrows ({activeBorrows.length})</span>
            </button>

            <button
              onClick={() => setActiveTab('chat')}
              className={`w-full flex items-center space-x-3 px-4 py-2.5 rounded-xl text-sm transition-all cursor-pointer font-medium ${
                activeTab === 'chat' ? 'bg-[#F59E0B]/10 text-[#F59E0B] border-l-4 border-[#F59E0B]' : 'text-slate-400 hover:bg-white/[0.02] hover:text-white'
              }`}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
              </svg>
              <span className="flex-1">AI Chat Assistant</span>
              <span className="bg-amber-500/20 text-[#F59E0B] text-[10px] px-1.5 py-0.5 rounded font-bold font-mono">Live</span>
            </button>

            <button
              onClick={() => setActiveTab('wishlist')}
              className={`w-full flex items-center space-x-3 px-4 py-2.5 rounded-xl text-sm transition-all cursor-pointer font-medium ${
                activeTab === 'wishlist' ? 'bg-[#F59E0B]/10 text-[#F59E0B] border-l-4 border-[#F59E0B]' : 'text-slate-400 hover:bg-white/[0.02] hover:text-white'
              }`}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
              </svg>
              <span>Wishlist ({wishlist.length})</span>
            </button>

            <button
              onClick={() => setActiveTab('stock')}
              className={`w-full flex items-center space-x-3 px-4 py-2.5 rounded-xl text-sm transition-all cursor-pointer font-medium ${
                activeTab === 'stock' ? 'bg-[#F59E0B]/10 text-[#F59E0B] border-l-4 border-[#F59E0B]' : 'text-slate-400 hover:bg-white/[0.02] hover:text-white'
              }`}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v3m0 0v3m0-3h3m-3 0H9m12 0a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span>Request Stock</span>
            </button>

            <button
              onClick={() => setActiveTab('profile')}
              className={`w-full flex items-center space-x-3 px-4 py-2.5 rounded-xl text-sm transition-all cursor-pointer font-medium ${
                activeTab === 'profile' ? 'bg-[#F59E0B]/10 text-[#F59E0B] border-l-4 border-[#F59E0B]' : 'text-slate-400 hover:bg-white/[0.02] hover:text-white'
              }`}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
              <span>My Profile</span>
            </button>
          </nav>
        </div>

        <div className="pt-6 border-t border-white/[0.04] text-[11px] text-slate-500 font-mono text-center">
          Smart Library System v3.0
        </div>
      </aside>

      {/* Main Workspace content */}
      <main className="flex-1 p-8 overflow-y-auto max-h-screen">
        {loading && activeTab !== 'chat' ? (
          <div className="flex flex-col items-center justify-center h-96">
            <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-[#D4AF37] mb-4"></div>
            <p className="text-gray-400 font-mono">Retrieving academic records...</p>
          </div>
        ) : (
          <>
            {/* TABS CONTAINER */}
            {activeTab === 'dashboard' && (
              <div className="space-y-10">
                <div className="flex flex-col space-y-2">
                  <h1 className="font-serif text-5xl font-extrabold text-white tracking-tight leading-tight">Welcome back, {user?.name}</h1>
                  <p className="text-slate-400 font-sans text-sm tracking-wide">Access account metrics, personalized AI recommendations, and outstanding borrow deadlines.</p>
                </div>

                {/* Overdue alerts */}
                {overdueBorrows.length > 0 && (
                  <div className="bg-red-500/10 border border-red-500/25 p-5 rounded-2xl flex items-start space-x-4 text-red-200 shadow-lg shadow-red-500/5">
                    <svg className="w-6 h-6 text-red-400 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                    </svg>
                    <div>
                      <h4 className="font-bold text-sm tracking-wider uppercase text-red-400">Overdue Fines Accumulated</h4>
                      <p className="text-xs mt-1 text-slate-300 leading-relaxed">You have {overdueBorrows.length} late book copies in your possession. Fines are actively increasing daily. Return immediately to restore account permissions.</p>
                    </div>
                  </div>
                )}

                {/* Quick stats grid */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                  <div className="glass-panel p-6 rounded-2xl relative overflow-hidden group hover:border-[#F59E0B]/30 transition-all duration-300">
                    <div className="absolute right-0 top-0 translate-x-4 -translate-y-4 text-white/[0.02] font-serif text-9xl font-bold select-none transition-transform group-hover:scale-110 duration-500">B</div>
                    <h3 className="text-slate-400 text-xs font-bold tracking-widest uppercase">Active Borrows</h3>
                    <p className="text-4xl font-serif text-white font-extrabold mt-3">{activeBorrows.length}</p>
                    <p className="text-xs text-slate-500 mt-2">Physical book copies checked out</p>
                  </div>
                  <div className="glass-panel p-6 rounded-2xl relative overflow-hidden group hover:border-[#F59E0B]/30 transition-all duration-300">
                    <div className="absolute right-0 top-0 translate-x-4 -translate-y-4 text-white/[0.02] font-serif text-9xl font-bold select-none transition-transform group-hover:scale-110 duration-500">P</div>
                    <h3 className="text-slate-400 text-xs font-bold tracking-widest uppercase text-[#F59E0B]">Pending Approvals</h3>
                    <p className="text-4xl font-serif text-[#F59E0B] font-extrabold mt-3">{pendingRequests.length}</p>
                    <p className="text-xs text-slate-500 mt-2">Clearance requested from librarian</p>
                  </div>
                  <div className="glass-panel p-6 rounded-2xl relative overflow-hidden group hover:border-[#F59E0B]/30 transition-all duration-300">
                    <div className="absolute right-0 top-0 translate-x-4 -translate-y-4 text-white/[0.02] font-serif text-9xl font-bold select-none transition-transform group-hover:scale-110 duration-500">F</div>
                    <h3 className="text-slate-400 text-xs font-bold tracking-widest uppercase">Outstanding Fines</h3>
                    <p className="text-4xl font-serif text-red-400 font-extrabold mt-3">
                      ${borrows.reduce((acc, curr) => acc + (curr.fineAmount || 0), 0).toFixed(2)}
                    </p>
                    <p className="text-xs text-slate-500 mt-2">Fees charged on late returns</p>
                  </div>
                </div>

                {/* Personalized recommendations */}
                <div className="space-y-6">
                  <div className="flex justify-between items-end border-b border-white/[0.06] pb-3">
                    <h2 className="font-serif text-2xl font-bold text-[#F59E0B]">Curated Recommendations</h2>
                    <span className="text-[10px] text-slate-500 font-mono uppercase tracking-widest">Tailored to your genre history</span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                    {getRecommendations().map((b: any) => {
                      const avail = b.copies?.filter((c: any) => c.status === 'AVAILABLE').length || 0;
                      return (
                        <div key={b.id} className="glass-panel rounded-2xl overflow-hidden hover:border-[#F59E0B]/30 transition-all duration-300 flex flex-col justify-between group hover:shadow-lg hover:shadow-amber-500/[0.02]">
                          <div className="p-5 flex space-x-4">
                            <div className="w-18 h-26 bg-[#0F172A] flex-shrink-0 flex items-center justify-center rounded-xl border border-white/[0.04] overflow-hidden shadow-md">
                              {b.coverImage ? (
                                <img src={`http://localhost:3000${b.coverImage}`} alt={b.title} className="w-full h-full object-cover group-hover:scale-105 transition-all duration-300" />
                              ) : (
                                <span className="text-slate-600 text-[10px] uppercase font-bold font-mono">No Cover</span>
                              )}
                            </div>
                            <div className="space-y-1 flex-1">
                              <span className="text-[9px] bg-[#F59E0B]/10 text-[#F59E0B] px-2 py-0.5 rounded-md font-mono uppercase tracking-widest font-semibold">{b.genre}</span>
                              <h4 className="font-bold text-white text-sm line-clamp-1 group-hover:text-[#F59E0B] transition-colors">{b.title}</h4>
                              <p className="text-xs text-slate-400 italic">{b.author}</p>
                              <p className="text-[11px] text-slate-500 line-clamp-2 mt-2 leading-relaxed">{b.description}</p>
                            </div>
                          </div>
                          <div className="px-5 py-3.5 bg-white/[0.01] border-t border-white/[0.04] flex justify-between items-center text-xs">
                            <span className="text-slate-400 font-mono">{avail} copies left</span>
                            <button
                              onClick={() => handleBorrowBook(b.id, b.copies)}
                              disabled={avail === 0}
                              className="text-xs text-[#F59E0B] hover:text-white font-extrabold tracking-wider transition-colors disabled:opacity-40 cursor-pointer"
                            >
                              BORROW &rarr;
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'browse' && (
              <div className="space-y-8">
                <div className="flex flex-col space-y-2">
                  <h1 className="font-serif text-4xl font-extrabold text-white tracking-tight">Browse Library Catalog</h1>
                  <p className="text-slate-400 text-sm">Explore virtual shelves, review stock locations, and check out books.</p>
                </div>

                {/* Filters Row */}
                <div className="flex flex-col md:flex-row space-y-4 md:space-y-0 md:space-x-6 items-center justify-between bg-[#0F172A] p-5 rounded-2xl border border-white/[0.04]">
                  <div className="relative w-full md:w-100">
                    <input
                      type="text"
                      placeholder="Search by title, author, key term..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="w-full pl-11 pr-4 py-2.5 bg-black/40 border border-white/[0.06] rounded-xl text-sm text-white placeholder-slate-500 focus:border-[#F59E0B] focus:ring-1 focus:ring-[#F59E0B]/30 outline-none transition-all"
                    />
                    <svg className="w-4 h-4 text-slate-500 absolute left-4 top-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                    </svg>
                  </div>

                  <div className="flex space-x-2 overflow-x-auto w-full md:w-auto pb-1 md:pb-0">
                    {genresList.map(genre => (
                      <button
                        key={genre}
                        onClick={() => setSelectedGenre(genre)}
                        className={`text-xs px-4 py-2 rounded-xl whitespace-nowrap transition-all font-medium cursor-pointer border ${
                          selectedGenre === genre ? 'bg-[#F59E0B] border-[#F59E0B] text-black font-semibold' : 'bg-black/25 border-white/[0.04] text-slate-400 hover:text-white hover:border-white/10'
                        }`}
                      >
                        {genre}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Book Grid */}
                {filteredBooks.length === 0 ? (
                  <div className="text-center py-20 bg-charcoal/30 border border-white/[0.04] rounded-2xl">
                    <svg className="w-10 h-10 text-slate-600 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
                    </svg>
                    <p className="text-slate-500 font-mono text-xs uppercase tracking-widest">No books match your selection</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-6">
                    {filteredBooks.map(book => {
                      const avail = book.copies?.filter((c: any) => c.status === 'AVAILABLE').length || 0;
                      const isWishlisted = wishlist.some(w => w.bookId === book.id);
                      return (
                        <div key={book.id} className="glass-panel border border-white/[0.05] rounded-2xl overflow-hidden hover:border-[#F59E0B]/35 hover:shadow-xl transition-all duration-300 flex flex-col group justify-between">
                          <div className="relative h-60 bg-black/45 overflow-hidden flex items-center justify-center border-b border-white/[0.03]">
                            {book.coverImage ? (
                              <img src={`http://localhost:3000${book.coverImage}`} alt={book.title} className="w-full h-full object-cover group-hover:scale-105 transition-all duration-500" />
                            ) : (
                              <span className="text-slate-600 font-serif text-sm">No Cover Available</span>
                            )}
                            <button
                              onClick={() => handleWishlistToggle(book.id)}
                              className="absolute top-3.5 right-3.5 p-2 rounded-full bg-black/75 border border-white/[0.08] text-slate-300 hover:text-red-400 transition-colors cursor-pointer"
                            >
                              <svg className={`w-4 h-4 ${isWishlisted ? 'fill-red-500 text-red-500' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                              </svg>
                            </button>
                            <div className="absolute bottom-3.5 left-3.5 bg-black/85 border border-white/[0.06] px-2.5 py-0.5 text-[8px] font-mono tracking-widest rounded-md uppercase text-[#F59E0B]">
                              {book.genre}
                            </div>
                          </div>
                          
                          <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                            <div className="space-y-1">
                              <h4 className="font-serif text-base font-extrabold text-white line-clamp-1 cursor-pointer hover:text-[#F59E0B] transition-colors" onClick={() => setSelectedBook(book)}>
                                {book.title}
                              </h4>
                              <p className="text-xs text-slate-400 italic">By {book.author}</p>
                              <p className="text-xs text-slate-500 line-clamp-2 mt-2 leading-relaxed">{book.description}</p>
                            </div>

                            <div className="pt-3.5 border-t border-white/[0.04] flex justify-between items-center text-xs">
                              <span className={`font-mono font-bold ${avail > 0 ? 'text-green-400' : 'text-red-400'}`}>
                                {avail} / {book.copies?.length || 0} copies
                              </span>
                              <button
                                onClick={() => handleBorrowBook(book.id, book.copies)}
                                disabled={avail === 0}
                                className="bg-[#F59E0B] text-black px-4 py-2 rounded-xl text-xs font-bold disabled:opacity-40 hover:bg-[#FFBF00] transition-colors cursor-pointer"
                              >
                                Borrow
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'borrows' && (
              <div className="space-y-10">
                <div className="flex flex-col space-y-2">
                  <h1 className="font-serif text-4xl font-extrabold text-white tracking-tight">Borrowing & Return History</h1>
                  <p className="text-slate-400 text-sm">Review active checkouts, renew loan cycles, and inspect return logs.</p>
                </div>

                {/* Subsections */}
                <div className="space-y-8">
                  {/* Current Active Loans */}
                  <div className="space-y-4">
                    <h3 className="font-serif text-xl font-bold text-[#F59E0B] border-b border-white/[0.06] pb-2">Checked Out Copies</h3>
                    {borrows.filter(b => b.status === 'ACTIVE' || b.status === 'OVERDUE').length === 0 ? (
                      <div className="p-8 bg-charcoal/20 border border-white/[0.04] rounded-2xl text-center text-xs font-mono text-slate-500">
                        No active loans currently checked out.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {borrows.filter(b => b.status === 'ACTIVE' || b.status === 'OVERDUE').map(b => {
                          const days = getDaysRemaining(b.dueDate);
                          return (
                            <div key={b.id} className={`p-6 rounded-2xl border flex flex-col justify-between transition-all duration-300 shadow-md ${
                              b.status === 'OVERDUE' ? 'bg-red-500/[0.03] border-red-500/20' : 'bg-[#0F172A] border-white/[0.04] hover:border-white/10'
                            }`}>
                              <div className="space-y-4">
                                <div className="flex justify-between items-start space-x-2">
                                  <h4 className="font-serif text-base font-extrabold text-white">{b.bookCopy.book.title}</h4>
                                  <span className={`text-[9px] font-bold font-mono px-2 py-0.5 rounded-md uppercase tracking-wider ${
                                    b.status === 'OVERDUE' ? 'bg-red-500/10 text-red-400' : 'bg-green-500/10 text-green-400'
                                  }`}>
                                    {b.status}
                                  </span>
                                </div>
                                <p className="text-xs text-slate-400">Author: {b.bookCopy.book.author} | Copy: <span className="font-mono">{b.bookCopy.copyNumber}</span></p>
                                <div className="grid grid-cols-2 gap-4 text-xs font-mono border-t border-white/[0.03] pt-3.5">
                                  <div>
                                    <span className="text-slate-500 block text-[9px] uppercase tracking-wider font-bold">Borrowed At</span>
                                    <span className="text-slate-300">{new Date(b.borrowedAt).toLocaleDateString()}</span>
                                  </div>
                                  <div>
                                    <span className="text-slate-500 block text-[9px] uppercase tracking-wider font-bold">Due Date</span>
                                    <span className={`font-bold ${days < 3 ? 'text-[#F59E0B]' : 'text-slate-300'}`}>
                                      {new Date(b.dueDate).toLocaleDateString()}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <div className="mt-6 pt-4 border-t border-white/[0.04] flex justify-between items-center">
                                <span className={`text-[11px] font-bold ${days < 0 ? 'text-red-400 font-mono' : 'text-slate-400'}`}>
                                  {days < 0 ? `Overdue: $${(Math.abs(days) * 0.5).toFixed(2)}` : `${days} days remaining`}
                                </span>
                                <button
                                  onClick={() => handleRenewBook(b.id)}
                                  disabled={b.renewalCount >= 2}
                                  className="px-4 py-2 bg-black/40 border border-white/[0.08] hover:bg-[#F59E0B]/10 hover:border-[#F59E0B]/30 disabled:opacity-30 transition-all text-xs font-bold rounded-xl cursor-pointer text-[#F59E0B]"
                                >
                                  Renew ({b.renewalCount}/2)
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Pending Requests */}
                  <div className="space-y-4">
                    <h3 className="font-serif text-xl font-bold text-[#F59E0B] border-b border-white/[0.06] pb-2">Pending Requests</h3>
                    {borrows.filter(b => b.status === 'PENDING').length === 0 ? (
                      <div className="p-8 bg-charcoal/20 border border-white/[0.04] rounded-2xl text-center text-xs font-mono text-slate-500">
                        No pending loan requests recorded.
                      </div>
                    ) : (
                      <div className="bg-[#0F172A] rounded-2xl border border-white/[0.04] divide-y divide-white/[0.03] overflow-hidden shadow-md">
                        {borrows.filter(b => b.status === 'PENDING').map(b => (
                          <div key={b.id} className="p-4 flex justify-between items-center hover:bg-white/[0.01] transition-colors">
                            <div className="space-y-1">
                              <h4 className="font-serif text-sm font-extrabold text-white">{b.bookCopy.book.title}</h4>
                              <p className="text-[11px] text-slate-400">Author: {b.bookCopy.book.author} | Copy: <span className="font-mono">{b.bookCopy.copyNumber}</span></p>
                            </div>
                            <div className="text-right text-xs font-mono text-slate-500">
                              <span>Requested: {new Date(b.requestedAt).toLocaleDateString()}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Borrow History */}
                  <div className="space-y-4">
                    <h3 className="font-serif text-xl font-bold text-[#F59E0B] border-b border-white/[0.06] pb-2">Return History</h3>
                    {borrows.filter(b => ['RETURNED', 'REJECTED'].includes(b.status)).length === 0 ? (
                      <div className="p-8 bg-charcoal/20 border border-white/[0.04] rounded-2xl text-center text-xs font-mono text-slate-500">
                        No returned or rejected history.
                      </div>
                    ) : (
                      <div className="bg-[#0F172A] rounded-2xl border border-white/[0.04] divide-y divide-white/[0.03] overflow-hidden shadow-md">
                        {borrows.filter(b => ['RETURNED', 'REJECTED'].includes(b.status)).map(b => (
                          <div
                            key={b.id}
                            onClick={() => setSelectedHistoryItem(b)}
                            className="p-4 flex justify-between items-center text-xs hover:bg-[#F59E0B]/5 cursor-pointer transition-colors"
                          >
                            <div className="space-y-1">
                              <h4 className="font-serif text-sm font-extrabold text-white">{b.bookCopy.book.title}</h4>
                              <p className="text-[11px] text-slate-400">Author: {b.bookCopy.book.author} | Copy: <span className="font-mono">{b.bookCopy.copyNumber}</span></p>
                            </div>
                            <div className="text-right font-mono flex items-center space-x-4">
                              <span className={`text-[9px] font-bold px-2 py-0.5 rounded-md ${
                                b.status === 'RETURNED' ? 'bg-blue-500/10 text-blue-400' : 'bg-red-500/10 text-red-400'
                              }`}>
                                {b.status}
                              </span>
                              <span className="text-slate-500">Returned: {b.returnedAt ? new Date(b.returnedAt).toLocaleDateString() : 'N/A'}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'chat' && (
              <div className="w-full h-[calc(100vh-80px)] flex flex-col">
                {/* Conversational Screen */}
                <div className="flex-1 bg-[#0F172A] border border-white/[0.04] rounded-2xl flex flex-col justify-between overflow-hidden shadow-lg">
                  {/* Chat header */}
                  <div className="px-6 py-4.5 border-b border-white/[0.06] flex justify-between items-center bg-white/[0.01]">
                    <div>
                      <h3 className="font-serif text-white font-extrabold text-lg">AI Librarian & Research Assistant</h3>
                      <p className="text-xs text-slate-400 mt-1">I can query the catalog inventory, renew checkouts, or process borrow approvals instantly.</p>
                    </div>
                    <div className="flex items-center space-x-4">
                      {activeConvoId && (
                        <button
                          onClick={async () => {
                            if (!confirm('Are you sure you want to clear your conversation history? This will delete all messages.')) return;
                            try {
                              await api.delete(`/ai/conversations/${activeConvoId}`);
                              setActiveConvoId(null);
                              setMessages([]);
                            } catch (err) {
                              console.error('Failed to clear chat:', err);
                            }
                          }}
                          className="text-xs bg-red-500/10 text-red-400 hover:bg-red-500/20 px-3.5 py-2 rounded-xl border border-red-500/20 transition-all cursor-pointer font-medium"
                        >
                          Clear History
                        </button>
                      )}
                      <span className="bg-green-500/10 text-green-400 border border-green-500/25 font-mono text-[9px] px-3 py-1 rounded-full font-bold uppercase tracking-widest animate-pulse">
                        Engine Online
                      </span>
                    </div>
                  </div>

                  {/* Messages Feed */}
                  <div className="flex-1 p-6 overflow-y-auto space-y-5">
                    {messages.length === 0 ? (
                      <div className="flex flex-col items-center justify-center h-full text-center max-w-md mx-auto space-y-5">
                        <div className="p-4 bg-amber-500/10 rounded-full border border-[#F59E0B]/25">
                          <svg className="w-8 h-8 text-[#F59E0B]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
                          </svg>
                        </div>
                        <div className="space-y-2">
                          <h4 className="font-serif text-lg font-bold text-white">Start a Conversational Session</h4>
                          <p className="text-xs text-slate-400 leading-relaxed font-sans">Inquire about rules, renew deadlines, catalog status, or order books directly. Actions will execute against the library system.</p>
                        </div>
                      </div>
                    ) : (
                      messages.map((m, idx) => (
                        <div
                          key={idx}
                          className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                        >
                          <div className={`max-w-xl p-4.5 rounded-2xl text-sm leading-relaxed border ${
                            m.role === 'user'
                              ? 'bg-[#F59E0B]/10 border-[#F59E0B]/25 text-white rounded-br-none'
                              : 'bg-black/35 border-white/[0.04] text-slate-100 rounded-bl-none shadow-md'
                          }`}>
                            <div className="font-bold text-[9px] font-mono tracking-widest uppercase mb-1.5 opacity-60">
                              {m.role === 'user' ? 'You' : 'Assistant'}
                            </div>
                            <div className="whitespace-pre-line font-sans leading-normal text-xs">{m.content}</div>
                          </div>
                        </div>
                      ))
                    )}
                    {chatLoading && (
                      <div className="flex justify-start">
                        <div className="bg-black/35 border border-white/[0.04] p-4.5 rounded-2xl rounded-bl-none text-xs max-w-sm flex items-center space-x-3 shadow-md">
                          <div className="flex space-x-1.5">
                            <span className="w-2 h-2 bg-[#F59E0B] rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></span>
                            <span className="w-2 h-2 bg-[#F59E0B] rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></span>
                            <span className="w-2 h-2 bg-[#F59E0B] rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></span>
                          </div>
                          <span className="text-[10px] text-slate-500 font-mono uppercase tracking-wider">Analyzing Inventory logs...</span>
                        </div>
                      </div>
                    )}
                    <div ref={messagesEndRef} />
                  </div>

                  {/* Input Form */}
                  <form onSubmit={handleSendMessage} className="p-4 border-t border-white/[0.06] flex items-center space-x-3 bg-black/20">
                    <input
                      type="text"
                      placeholder="Ask the AI Assistant... (e.g. 'Is Title 7 available?')"
                      value={inputMessage}
                      onChange={(e) => setInputMessage(e.target.value)}
                      disabled={chatLoading}
                      className="flex-1 bg-black/45 border border-white/[0.06] rounded-xl px-4.5 py-3 text-xs focus:border-[#F59E0B] focus:ring-1 focus:ring-[#F59E0B]/30 outline-none disabled:opacity-50 text-white placeholder-slate-600 font-sans transition-all"
                    />
                    <button
                      type="submit"
                      disabled={chatLoading || !inputMessage.trim()}
                      className="bg-[#F59E0B] hover:bg-[#FFBF00] text-black font-extrabold p-3 rounded-xl transition-all disabled:opacity-30 cursor-pointer shadow-md"
                    >
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M14 5l7 7m0 0l-7 7m7-7H3" />
                      </svg>
                    </button>
                  </form>
                </div>
              </div>
            )}

            {activeTab === 'wishlist' && (
              <div className="space-y-6">
                <div>
                  <h1 className="font-serif text-3xl font-bold text-white">Your Wishlist</h1>
                  <p className="text-gray-400 text-sm mt-1">Track books you are planning to read. Shows current copy availability.</p>
                </div>

                {wishlist.length === 0 ? (
                  <div className="text-center py-20 bg-[#1C1E26]/20 border border-gray-800 rounded-xl">
                    <svg className="w-12 h-12 text-gray-600 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                    </svg>
                    <p className="text-gray-500 font-mono">Your wishlist is empty.</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {wishlist.map(item => {
                      const avail = item.book?.copies?.filter((c: any) => c.status === 'AVAILABLE').length || 0;
                      return (
                        <div key={item.id} className="bg-[#1C1E26] p-4 rounded-xl border border-gray-800 flex justify-between items-center">
                          <div className="flex space-x-3 items-center">
                            <div className="w-12 h-18 bg-gray-800 rounded flex items-center justify-center flex-shrink-0">
                              {item.book?.coverImage ? (
                                <img src={`http://localhost:3000${item.book.coverImage}`} alt={item.book.title} className="w-full h-full object-cover rounded" />
                              ) : (
                                <span className="text-[9px] text-gray-600 text-center">No Cover</span>
                              )}
                            </div>
                            <div>
                              <h4 className="font-serif font-semibold text-sm">{item.book?.title}</h4>
                              <p className="text-xs text-gray-400">{item.book?.author}</p>
                              <span className={`text-[10px] font-mono mt-1 inline-block ${avail > 0 ? 'text-green-400' : 'text-red-400'}`}>
                                {avail > 0 ? `${avail} copies available now` : 'All copies borrowed'}
                              </span>
                            </div>
                          </div>

                          <div className="flex space-x-2">
                            <button
                              onClick={() => handleBorrowBook(item.bookId, item.book?.copies || [])}
                              disabled={avail === 0}
                              className="text-xs bg-[#D4AF37] hover:bg-[#FFBF00] text-black font-bold px-3 py-1.5 rounded-lg disabled:opacity-40 cursor-pointer"
                            >
                              Borrow
                            </button>
                            <button
                              onClick={() => handleWishlistToggle(item.bookId)}
                              className="text-xs bg-red-500/10 text-red-400 hover:bg-red-500/20 px-3 py-1.5 rounded-lg border border-red-500/20 cursor-pointer"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'stock' && (
              <div className="space-y-8">
                <div>
                  <h1 className="font-serif text-3xl font-bold text-white">Stock Requests</h1>
                  <p className="text-gray-400 text-sm mt-1">Ask the library to acquire a book that is currently not in the catalog.</p>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                  {/* Stock request form */}
                  <div className="glass-panel p-6 rounded-xl h-fit">
                    <h3 className="font-serif text-lg text-[#D4AF37] mb-4">Request Book Acquisition</h3>
                    {stockMessage && (
                      <div className="bg-[#D4AF37]/15 border border-[#D4AF37]/35 text-[#D4AF37] text-xs p-3 rounded-lg mb-4 font-mono">
                        {stockMessage}
                      </div>
                    )}
                    <form onSubmit={handleStockSubmit} className="space-y-4">
                      <div>
                        <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1">Book Title</label>
                        <input
                          type="text"
                          required
                          value={stockTitle}
                          onChange={(e) => setStockTitle(e.target.value)}
                          className="w-full bg-black/35 border border-gray-800 rounded-lg px-4 py-2 text-sm focus:border-[#D4AF37] outline-none"
                          placeholder="e.g. Clean Code"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1">Author Name</label>
                        <input
                          type="text"
                          required
                          value={stockAuthor}
                          onChange={(e) => setStockAuthor(e.target.value)}
                          className="w-full bg-black/35 border border-gray-800 rounded-lg px-4 py-2 text-sm focus:border-[#D4AF37] outline-none"
                          placeholder="e.g. Robert C. Martin"
                        />
                      </div>
                      <button
                        type="submit"
                        className="w-full bg-[#D4AF37] hover:bg-[#FFBF00] text-black font-bold py-2 rounded-lg text-sm transition-colors cursor-pointer"
                      >
                        Submit Stock Request
                      </button>
                    </form>
                  </div>

                  {/* Stock requests history list */}
                  <div className="lg:col-span-2 space-y-4">
                    <h3 className="font-serif text-lg text-white border-b border-gray-800 pb-1">Request History</h3>
                    {stockRequests.length === 0 ? (
                      <div className="p-8 bg-[#1C1E26]/20 border border-gray-800 rounded-xl text-center text-sm text-gray-500 font-mono">
                        You have not submitted any stock requests.
                      </div>
                    ) : (
                      <div className="bg-[#1C1E26] border border-gray-800 divide-y divide-gray-800 rounded-xl overflow-hidden">
                        {stockRequests.map(sr => (
                          <div key={sr.id} className="p-4 flex justify-between items-center text-xs">
                            <div>
                              <h4 className="font-serif font-bold text-sm">{sr.title}</h4>
                              <p className="text-gray-400 mt-0.5">Author: {sr.author}</p>
                              <span className="text-[10px] text-gray-500 font-mono">Created: {new Date(sr.createdAt).toLocaleDateString()}</span>
                            </div>
                            <span className={`font-mono text-[10px] font-bold px-2.5 py-1 rounded uppercase ${
                              sr.status === 'PENDING' ? 'bg-[#D4AF37]/20 text-[#D4AF37]' :
                              sr.status === 'FULFILLED' ? 'bg-green-500/20 text-green-400' :
                              sr.status === 'ACKNOWLEDGED' ? 'bg-blue-500/20 text-blue-400' :
                              'bg-red-500/20 text-red-400'
                            }`}>
                              {sr.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'profile' && (
              <div className="space-y-6 max-w-xl">
                <div>
                  <h1 className="font-serif text-3xl font-bold text-white">Your Profile Settings</h1>
                  <p className="text-gray-400 text-sm mt-1">Configure profile details, change passwords, and inspect membership credentials.</p>
                </div>

                <div className="glass-panel p-6 rounded-xl">
                  {profileMessage && (
                    <div className={`p-3 rounded-lg text-xs mb-4 font-mono ${
                      profileMessage.type === 'success' ? 'bg-green-500/20 text-green-300' : 'bg-red-500/20 text-red-300'
                    }`}>
                      {profileMessage.text}
                    </div>
                  )}

                  <form onSubmit={handleProfileSubmit} className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1">Full Name</label>
                      <input
                        type="text"
                        required
                        value={profileName}
                        onChange={(e) => setProfileName(e.target.value)}
                        className="w-full bg-black/35 border border-gray-800 rounded-lg px-4 py-2 text-sm focus:border-[#D4AF37] outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1">Email Address</label>
                      <input
                        type="email"
                        required
                        value={profileEmail}
                        onChange={(e) => setProfileEmail(e.target.value)}
                        className="w-full bg-black/35 border border-gray-800 rounded-lg px-4 py-2 text-sm focus:border-[#D4AF37] outline-none"
                      />
                    </div>
                    <div className="pt-4 border-t border-gray-800">
                      <h4 className="font-serif text-[#D4AF37] text-sm font-semibold mb-3">Change Password (Optional)</h4>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1">New Password</label>
                          <input
                            type="password"
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            className="w-full bg-black/35 border border-gray-800 rounded-lg px-4 py-2 text-sm focus:border-[#D4AF37] outline-none"
                            placeholder="Min 6 characters"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1">Confirm Password</label>
                          <input
                            type="password"
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            className="w-full bg-black/35 border border-gray-800 rounded-lg px-4 py-2 text-sm focus:border-[#D4AF37] outline-none"
                          />
                        </div>
                      </div>
                    </div>
                    <button
                      type="submit"
                      className="mt-6 bg-[#D4AF37] hover:bg-[#FFBF00] text-black font-bold px-6 py-2.5 rounded-lg text-sm transition-colors cursor-pointer"
                    >
                      Save Profile Changes
                    </button>
                  </form>
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {/* Book Detail Modal */}
      {selectedBook && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-[#1C1E26] border border-[#D4AF37]/30 rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl animate-fade-in">
            <div className="p-6 flex space-x-6">
              <div className="w-40 h-60 bg-black/35 flex-shrink-0 flex items-center justify-center rounded-xl border border-gray-800">
                {selectedBook.coverImage ? (
                  <img src={`http://localhost:3000${selectedBook.coverImage}`} alt={selectedBook.title} className="w-full h-full object-cover rounded-xl" />
                ) : (
                  <span className="text-gray-600 font-serif">No Cover</span>
                )}
              </div>
              <div className="flex-1">
                <div className="flex justify-between items-start">
                  <div>
                    <span className="text-[10px] bg-[#D4AF37]/15 text-[#D4AF37] px-2.5 py-0.5 rounded font-mono font-bold tracking-wider uppercase">
                      {selectedBook.genre}
                    </span>
                    <h2 className="font-serif text-2xl font-bold mt-2 text-white">{selectedBook.title}</h2>
                    <p className="text-sm text-gray-400 italic mt-0.5">By {selectedBook.author}</p>
                  </div>
                  <button
                    onClick={() => setSelectedBook(null)}
                    className="p-1 rounded-full hover:bg-white/5 text-gray-400 hover:text-white transition-colors cursor-pointer"
                  >
                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>

                <div className="mt-4 space-y-3">
                  <div>
                    <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Description</h4>
                    <p className="text-sm text-gray-300 mt-1 leading-relaxed">{selectedBook.description}</p>
                  </div>

                  <div className="grid grid-cols-2 gap-4 pt-2">
                    <div>
                      <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Physical Catalog Location</h4>
                      <p className="text-sm text-white font-mono mt-0.5">{selectedBook.shelfRow}, Shelf {selectedBook.shelfNumber}</p>
                    </div>
                    <div>
                      <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Inventory Identifier</h4>
                      <p className="text-sm text-[#D4AF37] font-mono mt-0.5">{selectedBook.sku}</p>
                    </div>
                  </div>

                  <div className="mt-4 pt-4 border-t border-gray-800 flex justify-between items-center text-xs">
                    <span className="text-gray-400">
                      {selectedBook.copies?.filter((c: any) => c.status === 'AVAILABLE').length || 0} / {selectedBook.copies?.length || 0} copies available
                    </span>
                    <button
                      onClick={() => {
                        handleBorrowBook(selectedBook.id, selectedBook.copies);
                        setSelectedBook(null);
                      }}
                      disabled={!selectedBook.copies?.some((c: any) => c.status === 'AVAILABLE')}
                      className="bg-[#D4AF37] hover:bg-[#FFBF00] text-black font-bold px-4 py-2 rounded-lg disabled:opacity-40 transition-colors cursor-pointer"
                    >
                      Request Loan
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Rejection / Return Detail Modal */}
      {selectedHistoryItem && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-[#1C1E26] border border-[#D4AF37]/30 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl animate-fade-in p-6 space-y-4">
            <div className="flex justify-between items-start">
              <div>
                <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded uppercase tracking-wider ${
                  selectedHistoryItem.status === 'RETURNED' ? 'bg-blue-500/15 text-blue-400 border border-blue-500/20' : 'bg-red-500/15 text-red-400 border border-red-500/20'
                }`}>
                  {selectedHistoryItem.status}
                </span>
                <h3 className="font-serif text-xl font-bold mt-2 text-white">{selectedHistoryItem.bookCopy.book.title}</h3>
                <p className="text-xs text-gray-400 italic">By {selectedHistoryItem.bookCopy.book.author}</p>
              </div>
              <button
                onClick={() => setSelectedHistoryItem(null)}
                className="p-1 rounded-full hover:bg-white/5 text-gray-400 hover:text-white transition-colors cursor-pointer"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="border-t border-gray-800 pt-4 space-y-3 text-xs">
              <div className="flex justify-between">
                <span className="text-gray-500">Copy Number:</span>
                <span className="font-mono text-white">{selectedHistoryItem.bookCopy.copyNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Requested Date:</span>
                <span className="font-mono text-white">{new Date(selectedHistoryItem.requestedAt).toLocaleDateString()}</span>
              </div>
              {selectedHistoryItem.status === 'RETURNED' && (
                <div className="flex justify-between">
                  <span className="text-gray-500">Returned Date:</span>
                  <span className="font-mono text-white">{selectedHistoryItem.returnedAt ? new Date(selectedHistoryItem.returnedAt).toLocaleDateString() : 'N/A'}</span>
                </div>
              )}
              {selectedHistoryItem.status === 'REJECTED' && (
                <div className="bg-red-950/15 border border-red-500/15 p-4 rounded-xl space-y-1">
                  <h4 className="text-[10px] font-bold text-red-400 uppercase tracking-widest">Rejection Reason</h4>
                  <p className="text-sm text-gray-200 italic leading-relaxed">
                    "{selectedHistoryItem.rejectionReason || 'No details specified by the librarian.'}"
                  </p>
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-gray-800 flex justify-end">
              <button
                onClick={() => setSelectedHistoryItem(null)}
                className="bg-gray-800 hover:bg-gray-700 text-white font-bold px-4 py-2 rounded-lg text-xs transition-colors cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
