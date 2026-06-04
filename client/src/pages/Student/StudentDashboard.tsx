import { useEffect, useState, useRef } from 'react';
import api from '../../lib/axios';
import { useAuthStore } from '../../stores/authStore';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Compass, 
  BookOpen, 
  Calendar, 
  MessageSquare, 
  Heart, 
  User, 
  Search, 
  Info, 
  X, 
  RefreshCw, 
  PlusCircle, 
  ShieldAlert, 
  Sparkles,
  Send,
  Trash2,
  AlertCircle
} from 'lucide-react';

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
  const loadDashboardData = async (silent = false) => {
    if (!silent) setLoading(true);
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
      if (!silent) setLoading(false);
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
      loadDashboardData(true);
    } catch (err: any) {
      alert(err.response?.data?.error || 'Failed to submit borrow request.');
    }
  };

  // Handle Renew from UI
  const handleRenewBook = async (borrowId: string) => {
    try {
      await api.post(`/borrows/${borrowId}/renew`);
      alert('Book renewed successfully! Due date extended.');
      loadDashboardData(true);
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
      loadDashboardData(true);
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
      loadDashboardData(true);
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

      if (!activeConvoId) {
        setActiveConvoId(data.conversationId);
      }

      setMessages(prev => {
        const filtered = prev.filter(m => m.id !== tempUserMsg.id);
        return [...filtered, data.userMessage, data.aiMessage];
      });

      loadDashboardData(true);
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
    <div className="flex flex-col md:flex-row min-h-[calc(100vh-65px)] bg-void text-text-primary selection:bg-amber-dim selection:text-text-primary">
      {/* Sidebar Navigation */}
      <aside className="w-full md:w-64 bg-base border-r border-border-default p-6 flex flex-col justify-between">
        <div>
          <div className="mb-8 text-center md:text-left border-b border-border-subtle pb-4">
            <h2 className="text-gradient-gold text-lg font-bold tracking-wide">Portal Menu</h2>
            <p className="text-[10px] text-slate-500 font-mono mt-1 uppercase tracking-widest">Reader ID: {user?.studentId || 'N/A'}</p>
          </div>
          <nav className="space-y-1.5">
            {[
              { id: 'dashboard', label: 'Dashboard Home', icon: Compass },
              { id: 'browse', label: 'Browse Catalog', icon: BookOpen },
              { id: 'borrows', label: `My Borrows (${activeBorrows.length})`, icon: Calendar },
              { id: 'chat', label: 'AI Chat Assistant', icon: MessageSquare, badge: 'Live' },
              { id: 'wishlist', label: `Wishlist (${wishlist.length})`, icon: Heart },
              { id: 'stock', label: 'Request Stock', icon: PlusCircle },
              { id: 'profile', label: 'My Profile', icon: User }
            ].map(tab => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`w-full flex items-center space-x-3 px-4 py-2.5 rounded-xl text-xs transition-all duration-200 cursor-pointer font-semibold border-l-4 ${
                    isActive 
                      ? 'border-amber bg-amber-dim text-text-primary shadow-sm' 
                      : 'border-transparent text-text-secondary hover:bg-white/[0.03] hover:text-text-primary'
                  }`}
                >
                  <Icon className={`w-4.5 h-4.5 ${isActive ? 'text-amber' : 'text-text-secondary'}`} />
                  <span className="flex-1 text-left">{tab.label}</span>
                  {tab.badge && (
                    <span className="bg-amber-dim text-text-amber text-[8px] px-1.5 py-0.5 rounded font-extrabold font-mono uppercase tracking-wider border border-border-amber shadow-sm animate-pulse">
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="pt-6 border-t border-border-subtle text-[9px] text-text-muted font-mono text-center mt-6">
          Reader Workspace v3.0
        </div>
      </aside>

      {/* Main Workspace content */}
      <main className="flex-1 p-6 sm:p-8 overflow-y-auto max-h-[calc(100vh-65px)]">
        {loading && activeTab !== 'chat' ? (
          <div className="flex flex-col items-center justify-center h-96">
            <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-accent-indigo border-r-2 border-accent-cyan mb-4"></div>
            <p className="text-slate-500 font-mono text-xs uppercase tracking-widest">Retrieving academic records...</p>
          </div>
        ) : (
          <AnimatePresence mode="wait">
            {activeTab === 'dashboard' && (
              <motion.div
                key="dashboard"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.3 }}
                className="space-y-10"
              >
                <div className="flex flex-col space-y-1 border-b border-border-default pb-4">
                  <h1 className="text-3xl font-bold text-text-primary tracking-tight">
                    Welcome back, <span className="text-text-amber font-extrabold">{user?.name}</span>
                  </h1>
                  <p className="text-text-secondary font-sans text-xs tracking-wide">Access account metrics, personalized AI recommendations, and checkout details.</p>
                </div>

                {/* Overdue alerts */}
                {overdueBorrows.length > 0 && (
                  <div className="bg-gradient-to-r from-accent-rose/10 to-accent-rose/5 border border-accent-rose/25 p-5 rounded-2xl flex items-start space-x-4 text-red-200 shadow-lg shadow-accent-rose/5">
                    <ShieldAlert className="w-5.5 h-5.5 text-accent-rose flex-shrink-0 mt-0.5" />
                    <div>
                      <h4 className="font-extrabold text-xs tracking-widest uppercase text-accent-rose">Overdue Fines Accumulated</h4>
                      <p className="text-xs mt-1.5 text-text-secondary leading-relaxed font-medium">
                        You have {overdueBorrows.length} late book copies in your possession. Fines are actively increasing daily. Return them to the library immediately.
                      </p>
                    </div>
                  </div>
                )}

                {/* Quick stats grid */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                  {[
                    { title: 'Active Borrows', val: activeBorrows.length, desc: 'Copies checked out', color: 'text-text-primary' },
                    { title: 'Pending Approvals', val: pendingRequests.length, desc: 'Clearance requested', color: 'text-text-amber' },
                    { title: 'Outstanding Fines', val: `PKR ${borrows.reduce((acc, curr) => acc + (curr.fineAmount || 0), 0).toFixed(2)}`, desc: 'Fees on late returns', color: 'text-danger' }
                  ].map((stat, idx) => (
                    <div key={idx} className="glass-panel p-6 rounded-2xl relative overflow-hidden group hover:border-border-default transition-all duration-300 border border-border-subtle bg-surface">
                      <div className="absolute right-0 top-0 translate-x-4 -translate-y-4 text-text-primary/[0.02] font-sans text-8xl font-black select-none transition-transform group-hover:scale-110 duration-500">
                        {stat.title[0]}
                      </div>
                      <h3 className="text-text-secondary text-[10px] font-bold tracking-widest uppercase">{stat.title}</h3>
                      <p className={`text-3xl font-extrabold mt-3 tracking-tight ${stat.color}`}>{stat.val}</p>
                      <p className="text-[10px] text-text-muted mt-2 font-medium">{stat.desc}</p>
                    </div>
                  ))}
                </div>

                {/* Personalized recommendations */}
                <div className="space-y-5">
                  <div className="flex justify-between items-end border-b border-border-default pb-3">
                    <div className="flex items-center space-x-2">
                      <Sparkles className="w-4 h-4 text-text-amber" />
                      <h2 className="text-lg font-bold text-text-primary tracking-wide">Curated Recommendations</h2>
                    </div>
                    <span className="text-[9px] text-text-muted font-mono uppercase tracking-widest">Tailored to your preferences</span>
                  </div>
                  
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    {getRecommendations().map((b: any) => {
                      const avail = b.copies?.filter((c: any) => c.status === 'AVAILABLE').length || 0;
                      return (
                        <div 
                          key={b.id} 
                          className="card overflow-hidden hover:border-border-amber transition-all duration-300 flex flex-col justify-between group hover:shadow-lg"
                        >
                          <div className="p-5 flex space-x-4">
                            <div className="w-18 h-26 bg-void flex-shrink-0 flex items-center justify-center rounded-xl border border-border-subtle overflow-hidden shadow-md">
                              {b.coverImage ? (
                                <img src={`http://localhost:3000${b.coverImage}`} alt={b.title} className="w-full h-full object-cover group-hover:scale-105 transition-all duration-500" />
                              ) : (
                                <span className="text-text-muted text-[9px] uppercase font-bold font-mono">No Cover</span>
                              )}
                            </div>
                            <div className="space-y-1 flex-1">
                              <span className="text-[8px] bg-amber-dim text-text-amber border border-border-amber px-2 py-0.5 rounded font-mono uppercase tracking-wider font-extrabold">
                                {b.genre}
                              </span>
                              <h4 className="font-bold text-text-primary text-xs line-clamp-1 group-hover:text-text-amber transition-colors mt-1">{b.title}</h4>
                              <p className="text-[10px] text-text-muted italic">{b.author}</p>
                              <p className="text-[10px] text-text-secondary line-clamp-2 mt-2 leading-normal">{b.description}</p>
                            </div>
                          </div>
                          <div className="px-5 py-3.5 bg-white/[0.01] border-t border-border-subtle flex justify-between items-center text-[11px]">
                            <span className={`font-mono text-[10px] ${avail > 0 ? 'text-success' : 'text-text-muted'}`}>
                              {avail} copies left
                            </span>
                            <button
                              onClick={() => handleBorrowBook(b.id, b.copies)}
                              disabled={avail === 0}
                              className="text-[10px] text-text-amber hover:text-text-primary font-extrabold tracking-widest transition-colors disabled:opacity-40 cursor-pointer uppercase"
                            >
                              BORROW &rarr;
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </motion.div>
            )}

            {activeTab === 'browse' && (
              <motion.div
                key="browse"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.3 }}
                className="space-y-8"
              >
                <div className="flex flex-col space-y-1 border-b border-border-default pb-4">
                  <h1 className="text-3xl font-bold text-text-primary tracking-tight">Browse Catalog</h1>
                  <p className="text-text-secondary text-xs">Explore virtual shelves, catalog layout configurations, and book stock details.</p>
                </div>

                {/* Filters Row */}
                <div className="flex flex-col md:flex-row gap-4 items-center justify-between bg-navy/20 p-4.5 rounded-2xl border border-white/[0.06] backdrop-blur-md">
                  <div className="relative w-full md:w-80">
                    <input
                      type="text"
                      placeholder="Search title, author, description..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="w-full pl-10 pr-4 py-2 bg-black/40 border border-white/[0.06] rounded-xl text-xs text-white placeholder-slate-500 focus:border-accent-indigo outline-none transition-all border-glow-indigo text-slate-200 focus:bg-black/55"
                    />
                    <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-2.5" />
                  </div>

                  <div className="flex space-x-1.5 overflow-x-auto w-full md:w-auto pb-1 md:pb-0 scrollbar-none">
                    {genresList.map(genre => (
                      <button
                        key={genre}
                        onClick={() => setSelectedGenre(genre)}
                        className={`text-[10px] px-3.5 py-1.5 rounded-xl whitespace-nowrap transition-all duration-300 font-semibold cursor-pointer border ${
                          selectedGenre === genre 
                            ? 'bg-gradient-to-r from-accent-indigo to-accent-cyan border-transparent text-white shadow-md' 
                            : 'bg-black/25 border-white/[0.04] text-slate-400 hover:text-slate-200 hover:border-white/10'
                        }`}
                      >
                        {genre}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Book Grid */}
                {filteredBooks.length === 0 ? (
                  <div className="text-center py-20 bg-white/[0.01] border border-white/[0.04] rounded-2xl flex flex-col items-center justify-center space-y-4">
                    <svg viewBox="0 0 100 100" className="w-20 h-20 text-slate-500 opacity-60">
                      {/* Magnifying Glass */}
                      <circle cx="45" cy="45" r="18" fill="none" stroke="currentColor" strokeWidth="2.5" />
                      <line x1="58" y1="58" x2="80" y2="80" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
                      {/* Empty dots / space lines */}
                      <circle cx="20" cy="30" r="1" fill="currentColor" opacity="0.3" />
                      <circle cx="70" cy="25" r="1.5" fill="var(--amber)" opacity="0.4" />
                      <circle cx="30" cy="70" r="1" fill="currentColor" opacity="0.3" />
                      <line x1="40" y1="45" x2="50" y2="45" stroke="var(--amber)" strokeWidth="1.5" strokeLinecap="round" opacity="0.5" />
                      <line x1="45" y1="40" x2="45" y2="50" stroke="var(--amber)" strokeWidth="1.5" strokeLinecap="round" opacity="0.5" />
                    </svg>
                    <p className="text-slate-400 font-sans text-xs">Nothing matched your search. Try a different title or author.</p>
                    <button
                      onClick={() => {
                        setSearchTerm('');
                        setSelectedGenre('All');
                      }}
                      className="bg-amber text-void text-xs font-semibold px-4 py-2 rounded-xl hover:bg-amber-light transition-all cursor-pointer uppercase tracking-wider font-sans"
                    >
                      Clear Search
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
                    {filteredBooks.map(book => {
                      const avail = book.copies?.filter((c: any) => c.status === 'AVAILABLE').length || 0;
                      const isWishlisted = wishlist.some(w => w.bookId === book.id);
                      return (
                        <div 
                          key={book.id} 
                          className="glass-panel border border-white/[0.04] rounded-2xl overflow-hidden hover:border-accent-indigo/25 hover:shadow-xl transition-all duration-300 flex flex-col group justify-between"
                        >
                          <div className="relative h-56 bg-black/45 overflow-hidden flex items-center justify-center border-b border-white/[0.03]">
                            {book.coverImage ? (
                              <img src={`http://localhost:3000${book.coverImage}`} alt={book.title} className="w-full h-full object-cover group-hover:scale-105 transition-all duration-500" />
                            ) : (
                              <BookOpen className="w-10 h-10 text-slate-700" />
                            )}
                            <button
                              onClick={() => handleWishlistToggle(book.id)}
                              className="absolute top-3 right-3 p-1.5 bg-black/50 border border-white/[0.08] rounded-xl text-slate-400 hover:text-accent-rose hover:bg-black/80 transition-all duration-300 cursor-pointer shadow-md"
                            >
                              <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-accent-rose text-accent-rose' : ''}`} />
                            </button>
                            
                            <div className="absolute bottom-3 left-3 flex gap-1">
                              <span className="text-[8px] bg-black/80 text-accent-cyan px-2 py-0.5 rounded font-mono font-bold uppercase tracking-wider border border-accent-cyan/20 shadow-md">
                                {book.shelfRow}
                              </span>
                            </div>
                          </div>

                          <div className="p-4.5 flex-1 flex flex-col justify-between space-y-3">
                            <div>
                              <span className="text-[8px] text-accent-indigo font-mono uppercase tracking-widest font-extrabold">
                                {book.genre}
                              </span>
                              <h4 className="font-bold text-white text-sm line-clamp-1 group-hover:text-accent-indigo transition-colors mt-1">
                                {book.title}
                              </h4>
                              <p className="text-[10px] text-slate-400 italic">By {book.author}</p>
                            </div>

                            <div className="flex items-center justify-between border-t border-white/[0.04] pt-3 mt-auto">
                              <span className={`text-[10px] font-mono font-semibold ${avail > 0 ? 'text-green-400' : 'text-slate-500'}`}>
                                {avail > 0 ? `${avail} copies free` : 'Fully checked out'}
                              </span>
                              <button
                                onClick={() => setSelectedBook(book)}
                                className="p-1 text-slate-400 hover:text-white hover:bg-white/[0.04] rounded-lg transition-colors cursor-pointer"
                                title="Book Specifications"
                              >
                                <Info className="w-4.5 h-4.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </motion.div>
            )}

            {activeTab === 'borrows' && (
              <motion.div
                key="borrows"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.3 }}
                className="space-y-8"
              >
                <div className="flex flex-col space-y-1 border-b border-white/[0.06] pb-4">
                  <h1 className="text-3xl font-bold text-white tracking-tight">Active Loans & History</h1>
                  <p className="text-slate-400 text-xs">Manage checkout renewals, audit request timelines, and review returned books.</p>
                </div>

                <div className="space-y-8">
                  {/* Current Active Loans */}
                  <div className="space-y-4">
                    <h3 className="text-xs font-bold text-accent-gold border-b border-white/[0.06] pb-2 uppercase tracking-widest">
                      Checked Out Copies ({borrows.filter(b => b.status === 'ACTIVE' || b.status === 'OVERDUE').length})
                    </h3>
                    
                    {borrows.filter(b => b.status === 'ACTIVE' || b.status === 'OVERDUE').length === 0 ? (
                      <div className="p-8 bg-white/[0.01] border border-white/[0.04] rounded-2xl flex flex-col items-center justify-center space-y-4">
                        <svg viewBox="0 0 120 100" className="w-24 h-24 text-slate-500 opacity-60">
                          {/* Left & Right shelf brackets */}
                          <line x1="15" y1="20" x2="15" y2="80" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
                          <line x1="105" y1="20" x2="105" y2="80" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
                          {/* Horizontal shelves */}
                          <line x1="10" y1="40" x2="110" y2="40" stroke="currentColor" strokeWidth="3" />
                          <line x1="10" y1="70" x2="110" y2="70" stroke="currentColor" strokeWidth="3" />
                          {/* Small book leaning or empty space lines */}
                          <line x1="20" y1="70" x2="20" y2="80" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity="0.3" />
                          <line x1="100" y1="70" x2="100" y2="80" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity="0.3" />
                          {/* A tiny speck/dust particle circle to show emptyness */}
                          <circle cx="45" cy="55" r="1.5" fill="var(--amber)" opacity="0.5" />
                          <circle cx="75" cy="62" r="1.5" fill="var(--amber)" opacity="0.5" />
                        </svg>
                        <p className="text-slate-400 font-sans text-xs">You haven't borrowed anything yet. Let's change that.</p>
                        <button
                          onClick={() => setActiveTab('browse')}
                          className="bg-amber text-void text-xs font-semibold px-4 py-2 rounded-xl hover:bg-amber-light transition-all cursor-pointer uppercase tracking-wider font-sans"
                        >
                          Find a Book
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {borrows.filter(b => b.status === 'ACTIVE' || b.status === 'OVERDUE').map(b => {
                          const days = getDaysRemaining(b.dueDate);
                          return (
                            <div 
                              key={b.id} 
                              className={`p-6 rounded-2xl border flex flex-col justify-between transition-all duration-300 shadow-md ${
                                b.status === 'OVERDUE' 
                                  ? 'bg-accent-rose/[0.02] border-accent-rose/25 shadow-accent-rose/[0.01]' 
                                  : 'bg-navy/15 border-white/[0.04] hover:border-white/10'
                              }`}
                            >
                              <div className="space-y-4">
                                <div className="flex justify-between items-start space-x-2">
                                  <h4 className="font-bold text-white text-sm line-clamp-1">{b.bookCopy.book.title}</h4>
                                  <span className={`text-[8px] font-bold font-mono px-2 py-0.5 rounded-md uppercase tracking-wider ${
                                    b.status === 'OVERDUE' ? 'bg-accent-rose/10 text-accent-rose border border-accent-rose/20' : 'bg-green-500/10 text-green-400 border border-green-500/20'
                                  }`}>
                                    {b.status}
                                  </span>
                                </div>
                                <p className="text-[10px] text-slate-400">
                                  Author: {b.bookCopy.book.author} | Copy: <span className="font-mono bg-black/35 px-1.5 py-0.5 rounded border border-white/[0.03] text-slate-300">{b.bookCopy.copyNumber}</span>
                                </p>
                                <div className="grid grid-cols-2 gap-4 text-[10px] font-mono border-t border-white/[0.04] pt-3.5">
                                  <div>
                                    <span className="text-slate-500 block text-[9px] uppercase tracking-wider font-bold">Borrowed Date</span>
                                    <span className="text-slate-300 font-bold">{new Date(b.borrowedAt).toLocaleDateString()}</span>
                                  </div>
                                  <div>
                                    <span className="text-slate-500 block text-[9px] uppercase tracking-wider font-bold">Due Date</span>
                                    <span className={`font-bold ${days < 3 ? 'text-accent-rose' : 'text-slate-300'}`}>
                                      {new Date(b.dueDate).toLocaleDateString()}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <div className="mt-6 pt-4 border-t border-white/[0.04] flex justify-between items-center">
                                <span className={`text-[11px] font-bold font-mono ${days < 0 ? 'text-accent-rose' : 'text-slate-400'}`}>
                                  {days < 0 ? `Overdue Fee: PKR ${(Math.abs(days) * 0.5).toFixed(2)}` : `${days} days remaining`}
                                </span>
                                <button
                                  onClick={() => handleRenewBook(b.id)}
                                  disabled={b.renewalCount >= 2}
                                  className="px-3.5 py-1.5 bg-black/40 border border-white/[0.08] hover:bg-accent-gold/10 hover:border-accent-gold/30 disabled:opacity-30 transition-all duration-300 text-[10px] font-bold rounded-xl cursor-pointer text-accent-gold flex items-center space-x-1 uppercase tracking-wider"
                                >
                                  <RefreshCw className="w-3 h-3" />
                                  <span>Renew ({b.renewalCount}/2)</span>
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
                    <h3 className="text-xs font-bold text-accent-gold border-b border-white/[0.06] pb-2 uppercase tracking-widest">
                      Pending Approvals ({borrows.filter(b => b.status === 'PENDING').length})
                    </h3>
                    
                    {borrows.filter(b => b.status === 'PENDING').length === 0 ? (
                      <div className="p-8 bg-white/[0.01] border border-white/[0.04] rounded-2xl text-center text-[11px] font-mono text-slate-500">
                        No pending loan requests recorded.
                      </div>
                    ) : (
                      <div className="bg-navy/15 rounded-2xl border border-white/[0.04] divide-y divide-white/[0.03] overflow-hidden shadow-md">
                        {borrows.filter(b => b.status === 'PENDING').map(b => (
                          <div key={b.id} className="p-4 flex justify-between items-center hover:bg-white/[0.01] transition-all duration-300">
                            <div className="space-y-1">
                              <h4 className="font-bold text-white text-xs">{b.bookCopy.book.title}</h4>
                              <p className="text-[10px] text-slate-400">
                                Author: {b.bookCopy.book.author} | Copy: <span className="font-mono bg-black/25 px-1 rounded text-slate-300">{b.bookCopy.copyNumber}</span>
                              </p>
                            </div>
                            <div className="text-right text-[10px] font-mono text-slate-500">
                              <span>Requested: {new Date(b.requestedAt).toLocaleDateString()}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Return History */}
                  <div className="space-y-4">
                    <h3 className="text-xs font-bold text-accent-gold border-b border-white/[0.06] pb-2 uppercase tracking-widest">
                      Return History
                    </h3>
                    
                    {borrows.filter(b => ['RETURNED', 'REJECTED'].includes(b.status)).length === 0 ? (
                      <div className="p-8 bg-white/[0.01] border border-white/[0.04] rounded-2xl text-center text-[11px] font-mono text-slate-500">
                        No returned or rejected history logs.
                      </div>
                    ) : (
                      <div className="bg-navy/15 rounded-2xl border border-white/[0.04] divide-y divide-white/[0.03] overflow-hidden shadow-md">
                        {borrows.filter(b => ['RETURNED', 'REJECTED'].includes(b.status)).map(b => (
                          <div
                            key={b.id}
                            onClick={() => setSelectedHistoryItem(b)}
                            className="p-4 flex justify-between items-center text-xs hover:bg-accent-indigo/[0.03] cursor-pointer transition-colors"
                            title="Click for reject reasons or return details"
                          >
                            <div className="space-y-1">
                              <h4 className="font-bold text-white text-xs">{b.bookCopy.book.title}</h4>
                              <p className="text-[10px] text-slate-400">Author: {b.bookCopy.book.author} | Copy: <span className="font-mono text-slate-300">{b.bookCopy.copyNumber}</span></p>
                            </div>
                            <div className="text-right font-mono flex items-center space-x-4 text-[10px]">
                              <span className={`text-[8px] font-bold px-2 py-0.5 rounded-md border uppercase tracking-wider ${
                                b.status === 'RETURNED' ? 'bg-blue-500/10 text-blue-400 border-blue-500/20' : 'bg-accent-rose/10 text-accent-rose border-accent-rose/20'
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
              </motion.div>
            )}

            {activeTab === 'chat' && (
              <motion.div
                key="chat"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.3 }}
                className="w-full h-[calc(100vh-140px)] flex flex-col"
              >
                <div className="flex-1 glass-panel border border-white/[0.06] rounded-2xl flex flex-col justify-between overflow-hidden shadow-xl">
                  {/* Chat header */}
                  <div className="px-6 py-4 border-b border-white/[0.06] flex justify-between items-center bg-white/[0.01]">
                    <div>
                      <h3 className="font-sans text-sm font-bold text-white flex items-center space-x-2">
                        <Sparkles className="w-4.5 h-4.5 text-accent-indigo" />
                        <span>AI Librarian Assistant</span>
                      </h3>
                      <p className="text-[10px] text-slate-400 mt-1">Search the inventory, renew checkout durations, and submit borrow requests conversationally.</p>
                    </div>
                    <div className="flex items-center space-x-3">
                      {activeConvoId && (
                        <button
                          onClick={async () => {
                            if (!confirm('Are you sure you want to clear your conversation history? This will delete all messages.')) return;
                            try {
                              await api.delete('/ai/conversations/all');
                              setActiveConvoId(null);
                              setMessages([]);
                            } catch (err) {
                              console.error('Failed to clear chat:', err);
                            }
                          }}
                          className="text-[9px] bg-red-500/10 text-red-400 hover:bg-red-500/20 px-2.5 py-1.5 rounded-xl border border-red-500/20 transition-all font-mono font-bold uppercase tracking-wider cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                      <span className="bg-green-500/10 text-green-400 border border-green-500/25 font-mono text-[8px] px-2.5 py-1 rounded-full font-bold uppercase tracking-widest animate-pulse">
                        LLM Ready
                      </span>
                    </div>
                  </div>

                  {/* Messages Feed */}
                  <div className="flex-1 p-6 overflow-y-auto space-y-4">
                    {messages.length === 0 ? (
                      <div className="flex flex-col items-center justify-center h-full text-center max-w-sm mx-auto space-y-4">
                        <div className="p-3 bg-accent-indigo/10 rounded-2xl border border-accent-indigo/20">
                          <MessageSquare className="w-6 h-6 text-accent-indigo" />
                        </div>
                        <div className="space-y-1.5">
                          <h4 className="font-bold text-sm text-white">Start a session</h4>
                          <p className="text-[11px] text-slate-400 leading-normal font-sans">Ask about library rules, check checkout dates, or search specific authors. I'll execute actions directly.</p>
                        </div>
                      </div>
                    ) : (
                      messages.map((m, idx) => (
                        <div
                          key={idx}
                          className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                        >
                          <div className={`max-w-md p-4 rounded-2xl text-xs leading-normal border ${
                            m.role === 'user'
                              ? 'bg-accent-indigo/10 border-accent-indigo/20 text-white rounded-br-none'
                              : 'bg-black/30 border-white/[0.04] text-slate-300 rounded-bl-none shadow-md'
                          }`}>
                            <div className="font-bold text-[8px] font-mono tracking-widest uppercase mb-1 opacity-50 flex items-center gap-1">
                              {m.role === 'user' ? 'Student' : 'Librarian AI'}
                            </div>
                            <div className="whitespace-pre-line font-sans">{m.content}</div>
                          </div>
                        </div>
                      ))
                    )}
                    {chatLoading && (
                      <div className="flex justify-start">
                        <div className="bg-black/35 border border-white/[0.04] p-4 rounded-2xl rounded-bl-none text-xs flex items-center space-x-3 shadow-md">
                          <div className="flex space-x-1">
                            <span className="w-1.5 h-1.5 bg-accent-indigo rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></span>
                            <span className="w-1.5 h-1.5 bg-accent-indigo rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></span>
                            <span className="w-1.5 h-1.5 bg-accent-indigo rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></span>
                          </div>
                          <span className="text-[9px] text-slate-500 font-mono uppercase tracking-wider">Analyzing Inventory logs...</span>
                        </div>
                      </div>
                    )}
                    <div ref={messagesEndRef} />
                  </div>

                  {/* Input Form */}
                  <form onSubmit={handleSendMessage} className="p-3 border-t border-white/[0.06] flex items-center space-x-3 bg-black/15">
                    <input
                      type="text"
                      placeholder="Type a request (e.g. 'Can you borrow Clean Code for me?')"
                      value={inputMessage}
                      onChange={(e) => setInputMessage(e.target.value)}
                      disabled={chatLoading}
                      className="flex-1 bg-black/40 border border-white/[0.06] rounded-xl px-4 py-2.5 text-xs focus:border-accent-indigo outline-none disabled:opacity-50 text-white placeholder-slate-600 font-sans transition-all border-glow-indigo text-slate-200"
                    />
                    <button
                      type="submit"
                      disabled={chatLoading || !inputMessage.trim()}
                      className="bg-gradient-to-r from-accent-indigo to-accent-cyan text-white p-2.5 rounded-xl transition-all duration-300 disabled:opacity-30 cursor-pointer shadow-md flex items-center justify-center"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </form>
                </div>
              </motion.div>
            )}

            {activeTab === 'wishlist' && (
              <motion.div
                key="wishlist"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.3 }}
                className="space-y-6"
              >
                <div className="flex flex-col space-y-1 border-b border-white/[0.06] pb-4">
                  <h1 className="text-3xl font-bold text-white">Your Wishlist</h1>
                  <p className="text-slate-400 text-xs">Track books you are planning to read. Monitor live copy availability status.</p>
                </div>

                {wishlist.length === 0 ? (
                  <div className="text-center py-20 bg-white/[0.01] border border-white/[0.04] rounded-2xl flex flex-col items-center justify-center space-y-4">
                    <svg viewBox="0 0 100 100" className="w-20 h-20 text-amber/80">
                      {/* Open Book Pages */}
                      <path d="M15,80 C30,70 45,78 50,80 C55,78 70,70 85,80 L85,30 C70,20 55,28 50,30 C45,28 30,20 15,30 Z" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                      <path d="M50,30 L50,80" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                      {/* Bookmark hanging down */}
                      <path d="M50,22 L50,55 L55,50 L60,55 L60,22" fill="var(--amber)" opacity="0.9" />
                      {/* Shading lines on pages */}
                      <path d="M22,38 C30,32 38,36 42,37" stroke="currentColor" strokeWidth="1" strokeLinecap="round" opacity="0.3" />
                      <path d="M22,48 C30,42 38,46 42,47" stroke="currentColor" strokeWidth="1" strokeLinecap="round" opacity="0.3" />
                      <path d="M22,58 C30,52 38,56 42,57" stroke="currentColor" strokeWidth="1" strokeLinecap="round" opacity="0.3" />
                      <path d="M78,38 C70,32 62,36 58,37" stroke="currentColor" strokeWidth="1" strokeLinecap="round" opacity="0.3" />
                      <path d="M78,48 C70,42 62,46 58,47" stroke="currentColor" strokeWidth="1" strokeLinecap="round" opacity="0.3" />
                      <path d="M78,58 C70,52 62,56 58,57" stroke="currentColor" strokeWidth="1" strokeLinecap="round" opacity="0.3" />
                    </svg>
                    <p className="text-slate-400 font-sans text-xs">Your wishlist is waiting for its first great book.</p>
                    <button
                      onClick={() => setActiveTab('browse')}
                      className="bg-amber text-void text-xs font-semibold px-4 py-2 rounded-xl hover:bg-amber-light transition-all cursor-pointer uppercase tracking-wider"
                    >
                      Browse Collection
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {wishlist.map(item => {
                      const avail = item.book?.copies?.filter((c: any) => c.status === 'AVAILABLE').length || 0;
                      return (
                        <div key={item.id} className="glass-panel p-4.5 rounded-2xl border border-white/[0.04] flex justify-between items-center">
                          <div className="flex space-x-3 items-center">
                            <div className="w-12 h-18 bg-[#030712] rounded-lg flex items-center justify-center flex-shrink-0 border border-white/[0.04] overflow-hidden">
                              {item.book?.coverImage ? (
                                <img src={`http://localhost:3000${item.book.coverImage}`} alt={item.book.title} className="w-full h-full object-cover" />
                              ) : (
                                <BookOpen className="w-5 h-5 text-slate-700" />
                              )}
                            </div>
                            <div>
                              <h4 className="font-bold text-white text-xs">{item.book?.title}</h4>
                              <p className="text-[10px] text-slate-400">{item.book?.author}</p>
                              <span className={`text-[9px] font-mono mt-1.5 inline-block px-2 py-0.5 rounded uppercase ${
                                avail > 0 
                                  ? 'bg-green-500/10 text-green-400 border border-green-500/15' 
                                  : 'bg-accent-rose/10 text-accent-rose border border-accent-rose/15'
                              }`}>
                                {avail > 0 ? `${avail} copies available` : 'Fully checked out'}
                              </span>
                            </div>
                          </div>

                          <div className="flex space-x-2">
                            <button
                              onClick={() => handleBorrowBook(item.bookId, item.book?.copies || [])}
                              disabled={avail === 0}
                              className="text-[10px] bg-gradient-to-r from-accent-indigo to-accent-cyan text-white font-bold px-3 py-2 rounded-xl disabled:opacity-40 cursor-pointer uppercase tracking-wider"
                            >
                              Borrow
                            </button>
                            <button
                              onClick={() => handleWishlistToggle(item.bookId)}
                              className="p-2 bg-red-500/10 text-red-400 hover:bg-red-500/20 rounded-xl border border-red-500/20 cursor-pointer transition-colors"
                              title="Remove from Wishlist"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </motion.div>
            )}

            {activeTab === 'stock' && (
              <motion.div
                key="stock"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.3 }}
                className="space-y-6"
              >
                <div className="flex flex-col space-y-1 border-b border-white/[0.06] pb-4">
                  <h1 className="text-3xl font-bold text-white">Stock Requests</h1>
                  <p className="text-slate-400 text-xs">Request acquisitions for books not currently indexed in the catalog database.</p>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  {/* Stock request form */}
                  <div className="glass-panel p-6 rounded-2xl h-fit border border-white/[0.05]">
                    <h3 className="text-xs font-bold text-accent-gold mb-4 uppercase tracking-widest">Acquisition Form</h3>
                    
                    {stockMessage && (
                      <motion.div 
                        initial={{ opacity: 0, y: -5 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="bg-accent-indigo/10 border border-accent-indigo/25 text-slate-300 text-[10px] p-3.5 rounded-xl mb-4 font-mono leading-relaxed"
                      >
                        ℹ️ {stockMessage}
                      </motion.div>
                    )}
                    
                    <form onSubmit={handleStockSubmit} className="space-y-4">
                      <div className="space-y-1">
                        <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Book Title</label>
                        <input
                          type="text"
                          required
                          value={stockTitle}
                          onChange={(e) => setStockTitle(e.target.value)}
                          className="w-full bg-black/40 border border-white/[0.08] rounded-xl px-4.5 py-2.5 text-xs text-slate-200 outline-none focus:border-accent-indigo border-glow-indigo focus:bg-black/60"
                          placeholder="e.g. Clean Code"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Author Name</label>
                        <input
                          type="text"
                          required
                          value={stockAuthor}
                          onChange={(e) => setStockAuthor(e.target.value)}
                          className="w-full bg-black/40 border border-white/[0.08] rounded-xl px-4.5 py-2.5 text-xs text-slate-200 outline-none focus:border-accent-indigo border-glow-indigo focus:bg-black/60"
                          placeholder="e.g. Robert C. Martin"
                        />
                      </div>
                      <button
                        type="submit"
                        className="w-full bg-gradient-to-r from-accent-indigo to-accent-cyan text-white font-semibold py-2.5 rounded-xl text-xs uppercase tracking-widest cursor-pointer transition-shadow hover:shadow-[0_2px_15px_rgba(99,102,241,0.25)] shadow-md"
                      >
                        Submit Acquisition
                      </button>
                    </form>
                  </div>

                  {/* Stock requests history list */}
                  <div className="lg:col-span-2 space-y-4">
                    <h3 className="text-xs font-bold text-white border-b border-white/[0.06] pb-2 uppercase tracking-widest">
                      Request History Logs
                    </h3>
                    
                    {stockRequests.length === 0 ? (
                      <div className="p-8 bg-white/[0.01] border border-white/[0.04] rounded-2xl text-center text-xs text-slate-500 font-mono">
                        No previous acquisition request logs.
                      </div>
                    ) : (
                      <div className="bg-navy/15 border border-white/[0.04] divide-y divide-white/[0.03] rounded-2xl overflow-hidden shadow-md">
                        {stockRequests.map(sr => (
                          <div key={sr.id} className="p-4 flex justify-between items-center text-xs">
                            <div>
                              <h4 className="font-bold text-white text-xs">{sr.title}</h4>
                              <p className="text-[10px] text-slate-400 mt-0.5">Author: {sr.author}</p>
                              <span className="text-[9px] text-slate-500 font-mono">Timestamp: {new Date(sr.createdAt).toLocaleDateString()}</span>
                            </div>
                            <span className={`font-mono text-[9px] font-bold px-2 py-0.5 rounded border uppercase tracking-wider ${
                              sr.status === 'PENDING' ? 'bg-accent-gold/10 text-accent-gold border-accent-gold/25' :
                              sr.status === 'FULFILLED' ? 'bg-green-500/10 text-green-400 border-green-500/25' :
                              sr.status === 'ACKNOWLEDGED' ? 'bg-blue-500/10 text-blue-400 border-blue-500/25' :
                              'bg-accent-rose/10 text-accent-rose border-accent-rose/25'
                            }`}>
                              {sr.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            )}

            {activeTab === 'profile' && (
              <motion.div
                key="profile"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.3 }}
                className="space-y-6 max-w-xl"
              >
                <div className="flex flex-col space-y-1 border-b border-white/[0.06] pb-4">
                  <h1 className="text-3xl font-bold text-white">Your Profile Settings</h1>
                  <p className="text-slate-400 text-xs">Configure personal credentials, user options, and view active memberships.</p>
                </div>

                <div className="glass-panel p-6 rounded-2xl border border-white/[0.05]">
                  {profileMessage && (
                    <motion.div 
                      initial={{ opacity: 0, y: -5 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={`p-3.5 rounded-xl text-[10px] mb-4 font-mono leading-relaxed border ${
                        profileMessage.type === 'success' ? 'bg-green-500/10 text-green-300 border-green-500/25' : 'bg-accent-rose/10 text-accent-rose border-accent-rose/25'
                      }`}
                    >
                      {profileMessage.type === 'success' ? '✓' : '⚠️'} {profileMessage.text}
                    </motion.div>
                  )}

                  <form onSubmit={handleProfileSubmit} className="space-y-4">
                    <div className="space-y-1">
                      <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Full User Name</label>
                      <input
                        type="text"
                        required
                        value={profileName}
                        onChange={(e) => setProfileName(e.target.value)}
                        className="w-full bg-black/40 border border-white/[0.08] rounded-xl px-4.5 py-2.5 text-xs text-slate-200 outline-none focus:border-accent-indigo border-glow-indigo focus:bg-black/60"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Registered Email</label>
                      <input
                        type="email"
                        required
                        value={profileEmail}
                        onChange={(e) => setProfileEmail(e.target.value)}
                        className="w-full bg-black/40 border border-white/[0.08] rounded-xl px-4.5 py-2.5 text-xs text-slate-200 outline-none focus:border-accent-indigo border-glow-indigo focus:bg-black/60"
                      />
                    </div>
                    
                    <div className="pt-5 mt-5 border-t border-white/[0.06]">
                      <h4 className="text-xs font-bold text-accent-gold mb-3 uppercase tracking-wider">Update Account Password</h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1">
                          <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">New Password</label>
                          <input
                            type="password"
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            className="w-full bg-black/40 border border-white/[0.08] rounded-xl px-4.5 py-2.5 text-xs text-slate-200 outline-none focus:border-accent-indigo border-glow-indigo focus:bg-black/60"
                            placeholder="6+ chars"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Verify Password</label>
                          <input
                            type="password"
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            className="w-full bg-black/40 border border-white/[0.08] rounded-xl px-4.5 py-2.5 text-xs text-slate-200 outline-none focus:border-accent-indigo border-glow-indigo focus:bg-black/60"
                          />
                        </div>
                      </div>
                    </div>
                    
                    <button
                      type="submit"
                      className="mt-6 bg-gradient-to-r from-accent-indigo to-accent-cyan text-white font-semibold px-6 py-2.5 rounded-xl text-xs uppercase tracking-widest cursor-pointer shadow-md hover:shadow-[0_2.5px_15px_rgba(99,102,241,0.2)]"
                    >
                      Save Configuration
                    </button>
                  </form>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        )}
      </main>

      {/* Book Detail Modal */}
      <AnimatePresence>
        {selectedBook && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 z-50">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-navy border border-white/[0.08] rounded-3xl w-full max-w-2xl overflow-hidden shadow-2xl p-6 sm:p-8 relative"
            >
              <button
                onClick={() => setSelectedBook(null)}
                className="absolute top-4 right-4 p-1.5 rounded-xl hover:bg-white/5 text-slate-400 hover:text-white transition-colors cursor-pointer border border-transparent hover:border-white/[0.05]"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="flex flex-col sm:flex-row gap-6">
                <div className="w-36 h-52 bg-[#030712] flex-shrink-0 flex items-center justify-center rounded-2xl border border-white/[0.04] overflow-hidden shadow-md mx-auto sm:mx-0">
                  {selectedBook.coverImage ? (
                    <img src={`http://localhost:3000${selectedBook.coverImage}`} alt={selectedBook.title} className="w-full h-full object-cover" />
                  ) : (
                    <BookOpen className="w-8 h-8 text-slate-700" />
                  )}
                </div>
                <div className="flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-1">
                    <span className="text-[8px] bg-accent-indigo/10 text-accent-indigo border border-accent-indigo/20 px-2 py-0.5 rounded font-mono font-bold tracking-wider uppercase">
                      {selectedBook.genre}
                    </span>
                    <h2 className="text-xl font-bold text-white tracking-tight mt-2">{selectedBook.title}</h2>
                    <p className="text-xs text-slate-400 italic">By {selectedBook.author}</p>
                  </div>

                  <div className="space-y-2 text-xs">
                    <h4 className="text-[9px] font-bold text-slate-500 uppercase tracking-wider">Plot Summary</h4>
                    <p className="text-slate-300 leading-relaxed font-sans">{selectedBook.description}</p>
                  </div>

                  <div className="grid grid-cols-2 gap-4 pt-2 border-t border-white/[0.04]">
                    <div>
                      <h4 className="text-[9px] font-bold text-slate-500 uppercase tracking-wider">Catalog Location</h4>
                      <p className="text-xs text-slate-300 font-mono mt-0.5">{selectedBook.shelfRow}, Row {selectedBook.shelfNumber}</p>
                    </div>
                    <div>
                      <h4 className="text-[9px] font-bold text-slate-500 uppercase tracking-wider">Catalog Identifier</h4>
                      <p className="text-xs text-accent-gold font-mono mt-0.5">{selectedBook.sku}</p>
                    </div>
                  </div>

                  <div className="mt-4 pt-4 border-t border-white/[0.04] flex flex-col sm:flex-row gap-3 justify-between items-center text-xs">
                    <span className="text-slate-400 font-mono">
                      {(selectedBook.copies?.filter((c: any) => c.status === 'AVAILABLE').length || 0)} / {selectedBook.copies?.length || 0} copies currently free
                    </span>
                    <button
                      onClick={() => {
                        handleBorrowBook(selectedBook.id, selectedBook.copies);
                        setSelectedBook(null);
                      }}
                      disabled={!selectedBook.copies?.some((c: any) => c.status === 'AVAILABLE')}
                      className="bg-gradient-to-r from-accent-indigo to-accent-cyan text-white font-semibold px-5 py-2.5 rounded-xl disabled:opacity-40 hover:shadow-[0_2px_15px_rgba(99,102,241,0.3)] transition-all cursor-pointer uppercase tracking-wider text-[10px] w-full sm:w-auto"
                    >
                      Request Loan
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Rejection / Return Detail Modal */}
      <AnimatePresence>
        {selectedHistoryItem && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 z-50">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-navy border border-white/[0.08] rounded-3xl w-full max-w-md overflow-hidden shadow-2xl p-6 space-y-4 relative"
            >
              <button
                onClick={() => setSelectedHistoryItem(null)}
                className="absolute top-4 right-4 p-1 rounded-xl hover:bg-white/5 text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-4.5 h-4.5" />
              </button>

              <div>
                <span className={`text-[8px] font-bold px-2 py-0.5 rounded border uppercase tracking-wider ${
                  selectedHistoryItem.status === 'RETURNED' ? 'bg-blue-500/10 text-blue-400 border-blue-500/20' : 'bg-accent-rose/10 text-accent-rose border-accent-rose/20'
                }`}>
                  {selectedHistoryItem.status}
                </span>
                <h3 className="text-base font-bold mt-2.5 text-white tracking-tight leading-tight">{selectedHistoryItem.bookCopy.book.title}</h3>
                <p className="text-[10px] text-slate-400 italic">By {selectedHistoryItem.bookCopy.book.author}</p>
              </div>

              <div className="border-t border-white/[0.04] pt-4 space-y-3.5 text-xs leading-normal">
                <div className="flex justify-between">
                  <span className="text-slate-500">Physical Copy ID:</span>
                  <span className="font-mono text-slate-300 font-bold bg-black/25 px-1.5 py-0.5 rounded border border-white/[0.03]">{selectedHistoryItem.bookCopy.copyNumber}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Requested Timestamp:</span>
                  <span className="font-mono text-slate-300">{new Date(selectedHistoryItem.requestedAt).toLocaleDateString()}</span>
                </div>
                {selectedHistoryItem.status === 'RETURNED' && (
                  <div className="flex justify-between">
                    <span className="text-slate-500">Returned Timestamp:</span>
                    <span className="font-mono text-slate-300">{selectedHistoryItem.returnedAt ? new Date(selectedHistoryItem.returnedAt).toLocaleDateString() : 'N/A'}</span>
                  </div>
                )}
                {selectedHistoryItem.status === 'REJECTED' && (
                  <div className="bg-accent-rose/[0.02] border border-accent-rose/15 p-4 rounded-xl space-y-1.5 mt-2">
                    <h4 className="text-[9px] font-bold text-accent-rose uppercase tracking-widest flex items-center space-x-1">
                      <AlertCircle className="w-3.5 h-3.5" />
                      <span>Rejection Rationale</span>
                    </h4>
                    <p className="text-xs text-slate-300 italic leading-relaxed pl-1">
                      "{selectedHistoryItem.rejectionReason || 'No details provided by the library staff.'}"
                    </p>
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-white/[0.04] flex justify-end">
                <button
                  onClick={() => setSelectedHistoryItem(null)}
                  className="bg-white/[0.03] hover:bg-white/[0.06] border border-white/[0.06] text-white font-bold px-4 py-2 rounded-xl text-xs transition-colors cursor-pointer"
                >
                  Dismiss Detail
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
