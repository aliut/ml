import { useEffect, useState } from 'react';
import api from '../../lib/axios';
import { io } from 'socket.io-client';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Compass, 
  BookOpen, 
  Calendar, 
  Users, 
  PlusCircle, 
  FileText, 
  Settings, 
  X, 
  AlertTriangle,
  Download,
  Trash2,
  Edit2,
  Loader2,
  Sparkles,
  Search
} from 'lucide-react';

export const LibrarianDashboard = () => {
  const [activeTab, setActiveTab] = useState<'overview' | 'books' | 'borrows' | 'members' | 'stock' | 'reports' | 'settings'>('overview');

  // Backend state data
  const [stats, setStats] = useState<any>(null);
  const [books, setBooks] = useState<any[]>([]);
  const [borrows, setBorrows] = useState<any[]>([]);
  const [members, setMembers] = useState<any[]>([]);
  const [stockRequests, setStockRequests] = useState<any[]>([]);
  const [recentEvents, setRecentEvents] = useState<any[]>([]);
  const [settings, setSettings] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  // Book Management forms & view state
  const [showAddBookModal, setShowAddBookModal] = useState(false);
  const [editingBook, setEditingBook] = useState<any | null>(null);
  const [bookDetails, setBookDetails] = useState<any | null>(null);
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('table');

  // Add Book Form state
  const [bookTitle, setBookTitle] = useState('');
  const [bookAuthor, setBookAuthor] = useState('');
  const [bookSku, setBookSku] = useState('');
  const [bookGenre, setBookGenre] = useState('Fiction');
  const [bookTags, setBookTags] = useState('["tag1"]');
  const [bookDescription, setBookDescription] = useState('');
  const [bookShelfRow, setBookShelfRow] = useState('Row-A');
  const [bookShelfNum, setBookShelfNum] = useState('Shelf-1');
  const [bookInitialCopies, setBookInitialCopies] = useState(3);
  const [bookCoverFile, setBookCoverFile] = useState<File | null>(null);
  const [bookFormError, setBookFormError] = useState('');
  const [descGenerating, setDescGenerating] = useState(false);

  // Catalog search/filter state
  const [bookSearchQuery, setBookSearchQuery] = useState('');
  const [selectedGenreFilter, setSelectedGenreFilter] = useState('All');

  // Borrow management state
  const [selectedBorrowStatus, setSelectedBorrowStatus] = useState<'PENDING' | 'ACTIVE' | 'OVERDUE' | 'RETURNED' | 'REJECTED'>('PENDING');

  // Reports state
  const [csvLoading, setCsvLoading] = useState(false);

  // Settings form states
  const [libName, setLibName] = useState('SelfMate');
  const [borrowDur, setBorrowDur] = useState(14);
  const [fineRt, setFineRt] = useState(0.5);
  const [maxBk, setMaxBk] = useState(5);
  const [renewalLim, setRenewalLim] = useState(2);
  const [aiProviderSelected, setAiProviderSelected] = useState('LMStudio');
  const [aiEndpointVal, setAiEndpointVal] = useState('http://localhost:1234/v1');
  const [aiApiKeyVal, setAiApiKeyVal] = useState('lm-studio');
  const [aiModelVal, setAiModelVal] = useState('local-model');
  const [aiTempVal, setAiTempVal] = useState(0.7);
  const [aiMaxTok, setAiMaxTok] = useState(1000);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string; duration?: number } | null>(null);
  const [testingConnection, setTestingConnection] = useState(false);
  const [settingsMessage, setSettingsMessage] = useState<string | null>(null);

  // Load all dashboard records
  const fetchAllData = async () => {
    setLoading(true);
    try {
      const [statsRes, booksRes, borrowsRes, membersRes, stockRes, eventsRes, settingsRes] = await Promise.all([
        api.get('/reports/stats'),
        api.get('/books'),
        api.get('/borrows/all'),
        api.get('/auth/members').catch(() => ({ data: [] })),
        api.get('/stock-requests/all').catch(() => ({ data: [] })),
        api.get('/events/recent'),
        api.get('/settings')
      ]);

      setStats(statsRes.data);
      setBooks(booksRes.data);
      setBorrows(borrowsRes.data);
      setMembers(membersRes.data);
      setStockRequests(stockRes.data);
      setRecentEvents(eventsRes.data.slice(0, 15));
      setSettings(settingsRes.data);

      // Populate settings form fields
      if (settingsRes.data) {
        setLibName(settingsRes.data.libraryName);
        setBorrowDur(settingsRes.data.borrowDuration);
        setFineRt(settingsRes.data.fineRate);
        setMaxBk(settingsRes.data.maxBooks);
        setRenewalLim(settingsRes.data.renewalLimits);
        setAiProviderSelected(settingsRes.data.activeAIProvider);
        setAiEndpointVal(settingsRes.data.aiEndpoint);
        setAiApiKeyVal(settingsRes.data.aiApiKey || '');
        setAiModelVal(settingsRes.data.aiModel);
        setAiTempVal(settingsRes.data.aiTemperature);
        setAiMaxTok(settingsRes.data.aiMaxTokens);
      }
    } catch (err) {
      console.error('Librarian data retrieval failed:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAllData();

    const socket = io('http://localhost:3000');
    socket.on('system_event', (event: any) => {
      if (event.eventType === 'DB_QUERY') return; // Return early to prevent the query feedback loop!

      api.get('/reports/stats').then(res => setStats(res.data)).catch(console.error);
      api.get('/events/recent').then(res => setRecentEvents(res.data.slice(0, 15))).catch(console.error);
      
      if (event.eventType === 'BOOK_BORROWED' || event.eventType === 'BOOK_RETURNED' || event.eventType === 'DB_UPDATE') {
        api.get('/books').then(res => setBooks(res.data)).catch(console.error);
        api.get('/borrows/all').then(res => setBorrows(res.data)).catch(console.error);
      }
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  // Handle Add Book CRUD
  const handleAddBookSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBookFormError('');

    const formData = new FormData();
    formData.append('sku', bookSku);
    formData.append('title', bookTitle);
    formData.append('author', bookAuthor);
    formData.append('genre', bookGenre);
    formData.append('tags', bookTags);
    formData.append('description', bookDescription);
    formData.append('shelfRow', bookShelfRow);
    formData.append('shelfNumber', bookShelfNum);
    formData.append('initialCopies', String(bookInitialCopies));
    if (bookCoverFile) {
      formData.append('coverImage', bookCoverFile);
    }

    try {
      await api.post('/books', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setShowAddBookModal(false);
      resetBookForm();
      fetchAllData();
    } catch (err: any) {
      setBookFormError(err.response?.data?.error || 'Database registry error.');
    }
  };

  const handleAutoGenerateDescription = async () => {
    if (!bookTitle.trim() || !bookAuthor.trim()) return;
    setDescGenerating(true);
    try {
      const { data } = await api.post('/books/auto-describe', {
        title: bookTitle,
        author: bookAuthor
      });
      if (data && data.description) {
        setBookDescription(data.description);
      }
    } catch (err: any) {
      console.error('Failed to auto-generate description:', err);
      alert(err.response?.data?.error || 'Failed to auto-generate description. Make sure the backend AI provider is active.');
    } finally {
      setDescGenerating(false);
    }
  };

  // Edit book handlers
  const populateEditForm = (book: any) => {
    setEditingBook(book);
    setBookTitle(book.title);
    setBookAuthor(book.author);
    setBookSku(book.sku);
    setBookGenre(book.genre);
    setBookTags(book.tags);
    setBookDescription(book.description);
    setBookShelfRow(book.shelfRow);
    setBookShelfNum(book.shelfNumber);
  };

  const handleEditBookSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBookFormError('');

    const formData = new FormData();
    formData.append('sku', bookSku);
    formData.append('title', bookTitle);
    formData.append('author', bookAuthor);
    formData.append('genre', bookGenre);
    formData.append('tags', bookTags);
    formData.append('description', bookDescription);
    formData.append('shelfRow', bookShelfRow);
    formData.append('shelfNumber', bookShelfNum);
    if (bookCoverFile) {
      formData.append('coverImage', bookCoverFile);
    }

    try {
      await api.put(`/books/${editingBook.id}`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setEditingBook(null);
      resetBookForm();
      fetchAllData();
    } catch (err: any) {
      setBookFormError(err.response?.data?.error || 'Database sync error.');
    }
  };

  const handleDeleteBook = async (id: string) => {
    if (!confirm('Flag this catalog work as deleted? This will delete all copies.')) return;
    try {
      await api.delete(`/books/${id}`);
      fetchAllData();
    } catch (err) {
      console.error(err);
    }
  };

  const resetBookForm = () => {
    setBookTitle('');
    setBookAuthor('');
    setBookSku('');
    setBookGenre('Fiction');
    setBookTags('["tag1"]');
    setBookDescription('');
    setBookShelfRow('Row-A');
    setBookShelfNum('Shelf-1');
    setBookInitialCopies(3);
    setBookCoverFile(null);
    setBookFormError('');
  };

  // Handle Approvals Actions
  const handleApproveBorrow = async (id: string) => {
    try {
      await api.post(`/borrows/${id}/approve`);
      fetchAllData();
    } catch (err) {
      console.error(err);
    }
  };

  const handleRejectBorrow = async (id: string) => {
    const reason = prompt('Specify rejection reason:');
    if (reason === null) return;
    try {
      await api.post(`/borrows/${id}/reject`, { reason });
      fetchAllData();
    } catch (err) {
      console.error(err);
    }
  };

  const handleReturnBorrow = async (id: string) => {
    try {
      await api.post(`/borrows/${id}/return`);
      fetchAllData();
    } catch (err) {
      console.error(err);
    }
  };

  const handleClearFine = async (id: string) => {
    if (!confirm('Are you sure you want to clear/waive this fine?')) return;
    try {
      await api.post(`/borrows/${id}/clear-fine`);
      fetchAllData();
    } catch (err: any) {
      console.error(err);
      alert(err.response?.data?.error || 'Failed to clear fine.');
    }
  };

  // Update Settings
  const handleSettingsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsMessage(null);
    try {
      await api.put('/settings', {
        libraryName: libName,
        borrowDuration: borrowDur,
        fineRate: fineRt,
        maxBooks: maxBk,
        renewalLimits: renewalLim,
        activeAIProvider: aiProviderSelected,
        aiEndpoint: aiEndpointVal,
        aiApiKey: aiApiKeyVal,
        aiModel: aiModelVal,
        aiTemperature: aiTempVal,
        aiMaxTokens: aiMaxTok
      });
      setSettingsMessage('Library system settings updated successfully!');
      fetchAllData();
    } catch (err: any) {
      setSettingsMessage(err.response?.data?.error || 'Failed to sync settings.');
    }
  };

  // Update stock requests status
  const handleUpdateStockStatus = async (id: string, status: string) => {
    try {
      await api.put(`/stock-requests/${id}/status`, { status });
      fetchAllData();
    } catch (err) {
      console.error(err);
    }
  };

  const handleTestConnection = async () => {
    setTestingConnection(true);
    setTestResult(null);
    try {
      const { data } = await api.post('/settings/test-ai', {
        provider: aiProviderSelected,
        endpoint: aiEndpointVal,
        apiKey: aiApiKeyVal,
        model: aiModelVal
      });

      setTestResult({
        success: data.success,
        message: `Success! Response: "${data.response?.substring(0, 100)}"`,
        duration: data.duration
      });
    } catch (err: any) {
      setTestResult({
        success: false,
        message: err.response?.data?.error || err.message || 'Connection test failed.'
      });
    } finally {
      setTestingConnection(false);
    }
  };

  // Generate Report and trigger CSV download
  const handleExportCSV = () => {
    setCsvLoading(true);
    try {
      let csvContent = 'data:text/csv;charset=utf-8,';
      csvContent += 'SKU,Title,Author,Genre,Copies,Location\n';
      
      books.forEach(b => {
        csvContent += `"${b.sku}","${b.title}","${b.author}","${b.genre}",${b.copies?.length || 0},"${b.shelfRow}-${b.shelfNumber}"\n`;
      });

      const encodedUri = encodeURI(csvContent);
      const link = document.createElement('a');
      link.setAttribute('href', encodedUri);
      link.setAttribute('download', `smart_library_inventory_report_${new Date().toISOString().slice(0,10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      console.error(err);
    } finally {
      setCsvLoading(false);
    }
  };

  // Statistics calculation for overview cards
  const totalBooksCount = books.length;
  const availableCopiesCount = books.reduce((acc, book) => {
    return acc + (book.copies?.filter((c: any) => c.status === 'AVAILABLE').length || 0);
  }, 0);
  const activeBorrowsCount = borrows.filter(b => b.status === 'ACTIVE' || b.status === 'OVERDUE').length;
  const overdueCount = borrows.filter(b => b.status === 'OVERDUE').length;
  const pendingCount = borrows.filter(b => b.status === 'PENDING').length;
  const membersCount = stats?.totalStudents || members.length || 1;
  const totalOutstandingFines = borrows.reduce((acc, curr) => acc + (curr.fineAmount || 0), 0);

  return (
    <div className="flex flex-col md:flex-row min-h-[calc(100vh-65px)] bg-void text-text-primary selection:bg-amber-dim selection:text-text-primary">
      {/* Sidebar Navigation */}
      <aside className="w-full md:w-64 bg-base border-r border-border-default p-6 flex flex-col justify-between">
        <div>
          <div className="mb-8 text-center md:text-left border-b border-border-subtle pb-4">
            <h2 className="text-gradient-gold text-lg font-bold tracking-wide">Admin Hub</h2>
            <p className="text-[10px] text-slate-500 font-mono mt-1 uppercase tracking-widest">Librarian Operations</p>
          </div>
          
          <nav className="space-y-1.5">
            {[
              { id: 'overview', label: 'Dashboard Home', icon: Compass },
              { id: 'books', label: 'Manage Catalog', icon: BookOpen },
              { id: 'borrows', label: `Manage Borrows (${pendingCount})`, icon: Calendar },
              { id: 'members', label: 'Library Members', icon: Users },
              { id: 'stock', label: 'Stock Requests', icon: PlusCircle },
              { id: 'reports', label: 'System Reports', icon: FileText },
              { id: 'settings', label: 'Library Settings', icon: Settings }
            ].map(tab => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`w-full flex items-center space-x-3 px-4 py-2.5 rounded-xl text-xs transition-all duration-200 cursor-pointer font-semibold border-l-3 ${
                    isActive 
                      ? 'border-amber bg-amber-dim text-text-primary shadow-sm' 
                      : 'border-transparent text-text-secondary hover:bg-white/[0.03] hover:text-text-primary'
                  }`}
                >
                  <Icon className={`w-4.5 h-4.5 ${isActive ? 'text-amber' : 'text-text-secondary'}`} />
                  <span className="text-left">{tab.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="pt-6 border-t border-border-subtle text-[9px] text-text-muted font-mono text-center mt-6">
          Admin Workspace v3.0
        </div>
      </aside>

      {/* Main Workspace content */}
      <main className="flex-1 p-6 sm:p-8 overflow-y-auto max-h-[calc(100vh-65px)]">
        {loading ? (
          <div className="flex flex-col items-center justify-center h-96">
            <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-accent-indigo border-r-2 border-accent-cyan mb-4"></div>
            <p className="text-slate-500 font-mono text-xs uppercase tracking-widest">Consolidating catalog audit files...</p>
          </div>
        ) : (
          <AnimatePresence mode="wait">
            {/* OVERVIEW TAB */}
            {activeTab === 'overview' && (
              <motion.div
                key="overview"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.3 }}
                className="space-y-8"
              >
                <div className="flex flex-col sm:flex-row gap-4 justify-between sm:items-center border-b border-border-default pb-4">
                  <div>
                    <h1 className="text-3xl font-bold text-text-primary tracking-tight">System Operations</h1>
                    <p className="text-text-secondary text-xs mt-1">Live administration and diagnostics control console.</p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setShowAddBookModal(true)}
                      className="bg-gradient-to-r from-accent-indigo to-accent-cyan text-white text-xs font-semibold px-4.5 py-2.5 rounded-xl cursor-pointer hover:shadow-[0_2px_15px_rgba(99,102,241,0.25)] shadow-md transition-shadow uppercase tracking-wider"
                    >
                      + Add New Book
                    </button>
                    <button
                      onClick={fetchAllData}
                      className="bg-white/[0.02] hover:bg-white/[0.05] border border-border-default text-text-secondary text-xs px-4 py-2 rounded-xl cursor-pointer transition-colors uppercase font-bold tracking-wider"
                    >
                      Sync Database
                    </button>
                  </div>
                </div>

                {/* Overdue alert panel */}
                {overdueCount > 0 && (
                  <div className="bg-gradient-to-r from-accent-rose/10 to-accent-rose/5 border border-accent-rose/25 p-5 rounded-2xl flex items-start space-x-4 text-red-200 shadow-lg shadow-accent-rose/5">
                    <AlertTriangle className="w-5.5 h-5.5 text-accent-rose flex-shrink-0 mt-0.5 animate-pulse" />
                    <div>
                      <h4 className="font-extrabold text-xs tracking-widest uppercase text-accent-rose">Overdue Return Alert</h4>
                      <p className="text-xs mt-1 text-text-secondary leading-relaxed font-medium">
                        There are {overdueCount} book copies currently marked as OVERDUE. Fine accrual rate is configured at PKR ${(settings?.fineRate || 0.5).toFixed(2)}/day per book.
                        Outstanding fine totals amount to <span className="font-bold text-text-primary">PKR {totalOutstandingFines.toFixed(2)}</span>.
                      </p>
                    </div>
                  </div>
                )}

                {/* Overview statistics cards */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
                  {[
                    { title: 'Catalog Titles', val: totalBooksCount, label: 'Indexed works', color: 'text-text-primary' },
                    { title: 'Available Copies', val: availableCopiesCount, label: 'Free on shelves', color: 'text-success' },
                    { title: 'Active Loans', val: activeBorrowsCount, label: 'In student hand', color: 'text-text-primary' },
                    { title: 'Overdue Items', val: overdueCount, label: 'Passed return time', color: 'text-danger', bg: 'bg-danger/5 border-danger/10' },
                    { title: 'Borrow Holds', val: pendingCount, label: 'Awaiting review', color: 'text-text-amber', bg: 'bg-amber-dim border-border-amber' },
                    { title: 'Total Members', val: membersCount, label: 'Registered users', color: 'text-text-primary' }
                  ].map((stat, idx) => (
                    <div key={idx} className={`card p-4.5 rounded-2xl border transition-all duration-300 hover:border-border-default bg-surface ${stat.bg || 'border-border-subtle'}`}>
                      <h4 className="text-text-secondary text-[9px] font-bold uppercase tracking-wider font-mono">{stat.title}</h4>
                      <p className={`text-2xl font-extrabold mt-2 tracking-tight ${stat.color}`}>{stat.val}</p>
                      <span className="text-[9px] text-text-muted mt-1 block font-medium">{stat.label}</span>
                    </div>
                  ))}
                </div>

                {/* Live Audit Log Feed Section */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  <div className="lg:col-span-2 space-y-4">
                    <h3 className="text-xs font-bold text-accent-indigo border-b border-white/[0.06] pb-2 uppercase tracking-widest flex justify-between items-center">
                      <span>Live Event Feed</span>
                      <span className="text-[9px] font-mono text-slate-500 font-bold italic">Auditing real-time activity...</span>
                    </h3>

                    <div className="bg-navy/15 border border-white/[0.04] divide-y divide-white/[0.03] rounded-2xl overflow-hidden shadow-md max-h-96 overflow-y-auto pr-1">
                      {recentEvents.length === 0 ? (
                        <div className="p-8 text-center text-xs font-mono text-slate-500">
                          System idle. Complete catalog or loan updates to populate audit files...
                        </div>
                      ) : (
                        recentEvents.map((evt, idx) => (
                          <div key={idx} className="p-3 flex justify-between items-start text-slate-300 font-mono text-[10px] hover:bg-white/[0.01] transition-colors">
                            <div className="leading-relaxed">
                              <span className="text-slate-500">[{new Date(evt.timestamp).toLocaleTimeString()}]</span>
                              <span className="text-accent-gold font-bold"> {evt.eventType}</span>:
                              <span className="text-purple-400"> {evt.source}</span> &rarr;
                              <span className="text-blue-400"> {evt.target}</span>
                            </div>
                            <span className={`font-bold text-[8px] px-1.5 py-0.5 rounded border uppercase tracking-wider ${
                              evt.status === 'SUCCESS' ? 'bg-green-500/10 text-green-400 border-green-500/20' :
                              evt.status === 'ERROR' ? 'bg-red-500/10 text-red-400 border-red-500/20' :
                              'bg-gray-800 text-slate-400 border-gray-700'
                            }`}>
                              {evt.status}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Stock acquisitions shortcuts overview */}
                  <div className="space-y-4">
                    <h3 className="text-xs font-bold text-accent-indigo border-b border-white/[0.06] pb-2 uppercase tracking-widest">
                      Recent Requests
                    </h3>
                    
                    <div className="bg-navy/15 border border-white/[0.04] p-4.5 rounded-2xl space-y-4">
                      {stockRequests.filter(r => r.status === 'PENDING').slice(0, 3).length === 0 ? (
                        <p className="text-[10px] text-slate-500 font-mono text-center py-4">No pending stock requests.</p>
                      ) : (
                        stockRequests.filter(r => r.status === 'PENDING').slice(0, 3).map(r => (
                          <div key={r.id} className="border-b border-white/[0.03] pb-3 last:border-0 last:pb-0 space-y-1">
                            <span className="text-[8px] bg-accent-gold/15 text-accent-gold border border-accent-gold/25 px-1.5 py-0.5 rounded font-mono font-bold uppercase tracking-wider">
                              Acquisition
                            </span>
                            <h4 className="font-bold text-white text-xs mt-1">{r.title}</h4>
                            <p className="text-[9px] text-slate-400">By {r.author} | Requested by: {r.user?.name}</p>
                            <div className="flex gap-2 mt-2">
                              <button
                                onClick={() => handleUpdateStockStatus(r.id, 'FULFILLED')}
                                className="text-[9px] bg-green-500/10 text-green-400 hover:bg-green-500/20 border border-green-500/20 px-2 py-0.5 rounded font-semibold cursor-pointer"
                              >
                                Fulfill
                              </button>
                              <button
                                onClick={() => handleUpdateStockStatus(r.id, 'DECLINED')}
                                className="text-[9px] bg-red-500/10 text-red-400 hover:bg-red-500/20 border border-red-500/20 px-2 py-0.5 rounded font-semibold cursor-pointer"
                              >
                                Decline
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </motion.div>
            )}

            {/* BOOKS CATALOG TAB */}
            {activeTab === 'books' && (
              <motion.div
                key="books"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.3 }}
                className="space-y-6"
              >
                <div className="flex flex-col sm:flex-row gap-4 justify-between sm:items-center border-b border-white/[0.06] pb-4">
                  <div>
                    <h1 className="text-3xl font-bold text-white tracking-tight">Library Catalog Inventory</h1>
                    <p className="text-slate-400 text-xs mt-0.5">Manage indexed works, update coordinates locations, and add copies.</p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setShowAddBookModal(true)}
                      className="bg-gradient-to-r from-accent-indigo to-accent-cyan text-white text-xs font-semibold px-4.5 py-2 rounded-xl cursor-pointer hover:shadow-[0_2px_15px_rgba(99,102,241,0.25)] shadow-md transition-shadow uppercase tracking-wider"
                    >
                      + Add New Book
                    </button>
                    <button
                      onClick={() => setViewMode(viewMode === 'table' ? 'grid' : 'table')}
                      className="bg-white/[0.02] hover:bg-white/[0.05] border border-white/[0.06] text-slate-300 text-xs px-4.5 py-2 rounded-xl cursor-pointer transition-colors uppercase font-bold tracking-wider"
                    >
                      {viewMode === 'table' ? 'Grid View' : 'Table View'}
                    </button>
                  </div>
                </div>

                {/* Search and Genre Filters */}
                <div className="flex flex-col sm:flex-row gap-4 items-center bg-black/25 border border-white/[0.04] p-4 rounded-2xl">
                  <div className="relative flex-1 w-full">
                    <input
                      type="text"
                      placeholder="Search books by title, author, SKU..."
                      value={bookSearchQuery}
                      onChange={(e) => setBookSearchQuery(e.target.value)}
                      className="w-full bg-black/40 border border-white/[0.08] rounded-xl px-3.5 py-2.5 pl-10 text-xs text-slate-200 outline-none focus:border-accent-indigo border-glow-indigo focus:bg-black/60"
                    />
                    <span className="absolute left-3.5 top-3.5 text-slate-500">
                      <Search className="w-4 h-4" />
                    </span>
                  </div>
                  <div className="w-full sm:w-48">
                    <select
                      value={selectedGenreFilter}
                      onChange={(e) => setSelectedGenreFilter(e.target.value)}
                      className="w-full bg-black/40 border border-white/[0.08] rounded-xl px-3.5 py-2.5 text-xs text-slate-200 outline-none focus:border-accent-indigo border-glow-indigo focus:bg-black/60 cursor-pointer"
                    >
                      <option value="All">All Genres</option>
                      <option value="Fiction">Fiction</option>
                      <option value="Technology">Technology</option>
                      <option value="History">History</option>
                      <option value="Psychology">Psychology</option>
                      <option value="Philosophy">Philosophy</option>
                      <option value="Self-Help">Self-Help</option>
                    </select>
                  </div>
                </div>

                <div className="bg-navy/15 border border-white/[0.04] p-4.5 rounded-2xl">
                  {(() => {
                    const filteredBooks = books.filter(book => {
                      const matchesSearch = 
                        book.title.toLowerCase().includes(bookSearchQuery.toLowerCase()) ||
                        book.author.toLowerCase().includes(bookSearchQuery.toLowerCase()) ||
                        book.sku.toLowerCase().includes(bookSearchQuery.toLowerCase());
                      const matchesGenre = selectedGenreFilter === 'All' || book.genre === selectedGenreFilter;
                      return matchesSearch && matchesGenre;
                    });

                    if (filteredBooks.length === 0) {
                      return (
                        <div className="text-center py-20 flex flex-col items-center justify-center p-6">
                          <svg className="w-16 h-16 text-slate-600 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                          </svg>
                          <h3 className="text-sm font-bold text-white mb-1">Nothing matched your search.</h3>
                          <p className="text-xs text-slate-500 mb-4 max-w-xs">Try a different title or author.</p>
                          <button
                            onClick={() => {
                              setBookSearchQuery('');
                              setSelectedGenreFilter('All');
                            }}
                            className="bg-gradient-to-r from-accent-indigo to-accent-cyan text-white text-xs font-semibold px-4.5 py-2 rounded-xl cursor-pointer shadow-md uppercase tracking-wider"
                          >
                            Clear Search
                          </button>
                        </div>
                      );
                    }

                    return viewMode === 'table' ? (
                      <div className="overflow-x-auto text-[11px]">
                        <table className="w-full text-left">
                          <thead className="bg-black/35 text-slate-400 font-mono border-b border-white/[0.06]">
                            <tr>
                              <th className="p-3">SKU</th>
                              <th className="p-3">Title</th>
                              <th className="p-3">Author</th>
                              <th className="p-3">Genre</th>
                              <th className="p-3">Location Coordinates</th>
                              <th className="p-3">Total Copies</th>
                              <th className="p-3 text-right">Settings</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-white/[0.03]">
                            {filteredBooks.map(book => {
                              const avail = book.copies?.filter((c: any) => c.status === 'AVAILABLE').length || 0;
                              return (
                                <tr key={book.id} className="hover:bg-white/[0.01] transition-all">
                                  <td className="p-3 font-mono text-accent-gold font-bold">{book.sku}</td>
                                  <td className="p-3 font-bold text-white text-xs hover:underline cursor-pointer" onClick={() => setBookDetails(book)}>
                                    {book.title}
                                  </td>
                                  <td className="p-3 text-slate-300 italic">{book.author}</td>
                                  <td className="p-3">
                                    <span className="text-[8px] bg-accent-indigo/10 text-accent-indigo border border-accent-indigo/20 px-2 py-0.5 rounded font-mono font-bold uppercase tracking-wider">
                                      {book.genre}
                                    </span>
                                  </td>
                                  <td className="p-3 font-mono text-slate-400">{book.shelfRow}, Row {book.shelfNumber}</td>
                                  <td className="p-3">
                                    <span className={avail > 0 ? 'text-green-400 font-bold' : 'text-slate-500 font-bold'}>
                                      {avail} / {book.copies?.length || 0}
                                    </span>
                                  </td>
                                  <td className="p-3 text-right space-x-3.5">
                                    <button onClick={() => populateEditForm(book)} className="text-[10px] text-accent-indigo hover:text-white cursor-pointer inline-flex items-center gap-1 font-semibold uppercase tracking-wider">
                                      <Edit2 className="w-3 h-3" />
                                      <span>Edit</span>
                                    </button>
                                    <button onClick={() => handleDeleteBook(book.id)} className="text-[10px] text-accent-rose hover:text-white cursor-pointer inline-flex items-center gap-1 font-semibold uppercase tracking-wider">
                                      <Trash2 className="w-3 h-3" />
                                      <span>Delete</span>
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
                        {filteredBooks.map(book => {
                          const avail = book.copies?.filter((c: any) => c.status === 'AVAILABLE').length || 0;
                          return (
                            <div key={book.id} className="glass-panel border border-white/[0.04] rounded-2xl overflow-hidden hover:border-accent-indigo/25 hover:shadow-xl transition-all duration-300 flex flex-col justify-between group">
                              <div className="relative h-44 bg-black/35 flex items-center justify-center border-b border-white/[0.03]">
                                {book.coverImage ? (
                                  <img src={`http://localhost:3000${book.coverImage}`} alt={book.title} className="w-full h-full object-cover group-hover:scale-102 transition-transform duration-500" />
                                ) : (
                                  <BookOpen className="w-8 h-8 text-slate-700" />
                                )}
                                <div className="absolute top-3 left-3 bg-black/80 px-2 py-0.5 text-[8px] font-mono font-bold rounded text-accent-gold uppercase border border-accent-gold/20 shadow-md">
                                  {book.genre}
                                </div>
                              </div>
                              
                              <div className="p-4.5 flex-1 flex flex-col justify-between space-y-3.5">
                                <div>
                                  <h4 className="font-bold text-white text-xs line-clamp-1 hover:text-accent-indigo cursor-pointer transition-colors" onClick={() => setBookDetails(book)}>
                                    {book.title}
                                  </h4>
                                  <p className="text-[10px] text-slate-400 italic">By {book.author}</p>
                                  <p className="text-[9px] text-slate-500 mt-2 font-mono uppercase tracking-wider">Loc: {book.shelfRow}-{book.shelfNumber}</p>
                                </div>
                                
                                <div className="border-t border-white/[0.04] pt-3 mt-auto flex justify-between items-center text-[10px]">
                                  <span className={avail > 0 ? 'text-green-400 font-semibold font-mono' : 'text-slate-500 font-semibold font-mono'}>
                                    {avail} / {book.copies?.length || 0} Free
                                  </span>
                                  <div className="flex gap-2">
                                    <button onClick={() => populateEditForm(book)} className="text-accent-indigo hover:text-white cursor-pointer font-semibold uppercase tracking-wider text-[9px]">Edit</button>
                                    <button onClick={() => handleDeleteBook(book.id)} className="text-accent-rose hover:text-white cursor-pointer font-semibold uppercase tracking-wider text-[9px]">Delete</button>
                                  </div>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>
              </motion.div>
            )}

            {/* BORROWS TAB */}
            {activeTab === 'borrows' && (
              <motion.div
                key="borrows"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.3 }}
                className="space-y-6"
              >
                <div className="flex flex-col space-y-1 border-b border-white/[0.06] pb-4">
                  <h1 className="text-3xl font-bold text-white tracking-tight">Loan Operations</h1>
                  <p className="text-slate-400 text-xs mt-0.5">Authorize borrow requests and process returned books.</p>
                </div>

                {/* Tab selections */}
                <div className="flex space-x-1.5 border-b border-white/[0.06] pb-3 overflow-x-auto scrollbar-none">
                  {(['PENDING', 'ACTIVE', 'OVERDUE', 'RETURNED', 'REJECTED'] as const).map(status => (
                    <button
                      key={status}
                      onClick={() => setSelectedBorrowStatus(status)}
                      className={`text-[10px] px-3.5 py-1.5 rounded-xl font-mono font-bold tracking-wider transition-all duration-300 cursor-pointer border ${
                        selectedBorrowStatus === status 
                          ? 'bg-gradient-to-r from-accent-indigo to-accent-cyan border-transparent text-white shadow-md' 
                          : 'bg-black/25 border-white/[0.04] text-slate-400 hover:text-slate-200 hover:border-white/10'
                      }`}
                    >
                      {status} ({borrows.filter(b => b.status === status).length})
                    </button>
                  ))}
                </div>

                {/* Tab Results */}
                {borrows.filter(b => b.status === selectedBorrowStatus).length === 0 ? (
                  <div className="text-center py-20 bg-white/[0.01] border border-white/[0.04] rounded-2xl flex flex-col items-center">
                    <Calendar className="w-8 h-8 text-slate-600 mb-3" />
                    <p className="text-slate-500 font-mono text-[10px] uppercase tracking-widest">No borrows found with status: {selectedBorrowStatus}</p>
                  </div>
                ) : (
                  <div className="bg-navy/15 border border-white/[0.04] rounded-2xl overflow-hidden shadow-md text-[11px]">
                    <table className="w-full text-left">
                      <thead className="bg-black/35 text-slate-400 font-mono border-b border-white/[0.06]">
                        <tr>
                          <th className="p-3">Title</th>
                          <th className="p-3">Copy ID</th>
                          <th className="p-3">Student Name</th>
                          <th className="p-3">Date Details</th>
                          {(selectedBorrowStatus === 'OVERDUE' || borrows.some(b => b.status === selectedBorrowStatus && b.fineAmount > 0)) && <th className="p-3">Fines</th>}
                          <th className="p-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.03] text-slate-300">
                        {borrows.filter(b => b.status === selectedBorrowStatus).map(b => (
                          <tr key={b.id} className="hover:bg-white/[0.01] transition-all">
                            <td className="p-3 font-bold text-white text-xs">{b.bookCopy.book.title}</td>
                            <td className="p-3 font-mono bg-black/15 px-1.5 py-0.5 rounded text-[10px] w-fit border border-white/[0.03]">{b.bookCopy.copyNumber}</td>
                            <td className="p-3">
                              <div>{b.user.name}</div>
                              <div className="text-[9px] text-slate-500 font-mono mt-0.5">ID: {b.user.studentId || 'N/A'}</div>
                            </td>
                            <td className="p-3 font-mono text-slate-400 space-y-0.5 text-[10px]">
                              {b.status === 'PENDING' && <div>Requested: {new Date(b.requestedAt).toLocaleDateString()}</div>}
                              {b.status === 'REJECTED' && (
                                <>
                                  <div>Rejected: {new Date(b.updatedAt).toLocaleDateString()}</div>
                                  <div className="text-accent-rose font-sans italic text-[10px] mt-1 max-w-xs" title={b.rejectionReason}>
                                    Reason: "{b.rejectionReason || 'None specified'}"
                                  </div>
                                </>
                              )}
                              {b.status !== 'PENDING' && b.status !== 'REJECTED' && (
                                <>
                                  <div>Checkout: {b.borrowedAt ? new Date(b.borrowedAt).toLocaleDateString() : 'N/A'}</div>
                                  <div>Due: {b.dueDate ? new Date(b.dueDate).toLocaleDateString() : 'N/A'}</div>
                                  {b.status === 'RETURNED' && <div>Returned: {b.returnedAt ? new Date(b.returnedAt).toLocaleDateString() : 'N/A'}</div>}
                                </>
                              )}
                            </td>
                            {(selectedBorrowStatus === 'OVERDUE' || borrows.some(b => b.status === selectedBorrowStatus && b.fineAmount > 0)) && (
                              <td className="p-3 text-accent-rose font-mono font-bold">
                                {b.fineAmount > 0 ? `PKR ${(b.fineAmount).toFixed(2)}` : '-'}
                              </td>
                            )}
                            <td className="p-3 text-right space-x-2">
                              {b.status === 'PENDING' && (
                                <>
                                  <button
                                    onClick={() => handleApproveBorrow(b.id)}
                                    className="bg-green-600 hover:bg-green-700 text-white font-bold px-3 py-1.5 rounded-xl cursor-pointer transition-colors shadow-sm text-[10px] uppercase tracking-wider"
                                  >
                                    Approve
                                  </button>
                                  <button
                                    onClick={() => handleRejectBorrow(b.id)}
                                    className="bg-red-600 hover:bg-red-700 text-white font-bold px-3 py-1.5 rounded-xl cursor-pointer transition-colors shadow-sm text-[10px] uppercase tracking-wider"
                                  >
                                    Reject
                                  </button>
                                </>
                              )}
                              {(b.status === 'ACTIVE' || b.status === 'OVERDUE' || b.status === 'RETURNED') && (
                                <div className="flex gap-2 justify-end">
                                  {b.fineAmount > 0 && (
                                    <button
                                      onClick={() => handleClearFine(b.id)}
                                      className="bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 font-bold px-3 py-1.5 rounded-xl cursor-pointer transition-colors shadow-sm text-[10px] uppercase tracking-wider whitespace-nowrap"
                                    >
                                      Clear Fine
                                    </button>
                                  )}
                                  {(b.status === 'ACTIVE' || b.status === 'OVERDUE') && (
                                    <button
                                      onClick={() => handleReturnBorrow(b.id)}
                                      className="bg-gradient-to-r from-accent-indigo to-accent-cyan text-white font-bold px-3 py-1.5 rounded-xl cursor-pointer transition-colors shadow-sm text-[10px] uppercase tracking-wider whitespace-nowrap"
                                    >
                                      Process Return
                                    </button>
                                  )}
                                </div>
                              )}
                              {b.status === 'RETURNED' && b.fineAmount <= 0 && <span className="text-slate-500 font-mono">Completed</span>}
                              {b.status === 'REJECTED' && <span className="text-accent-rose font-mono">Rejected</span>}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </motion.div>
            )}

            {/* MEMBERS TAB */}
            {activeTab === 'members' && (
              <motion.div
                key="members"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.3 }}
                className="space-y-6"
              >
                <div className="flex flex-col space-y-1 border-b border-white/[0.06] pb-4">
                  <h1 className="text-3xl font-bold text-white tracking-tight">Registered Member Database</h1>
                  <p className="text-slate-400 text-xs mt-0.5">Review credentials, active checkouts, and late warning standings.</p>
                </div>

                <div className="bg-navy/15 border border-white/[0.04] rounded-2xl overflow-hidden shadow-md text-[11px]">
                  <table className="w-full text-left">
                    <thead className="bg-black/35 text-slate-400 font-mono border-b border-white/[0.06]">
                      <tr>
                        <th className="p-3">Student ID</th>
                        <th className="p-3">Name</th>
                        <th className="p-3">Email</th>
                        <th className="p-3">Standing Standing</th>
                        <th className="p-3">Registration Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.03] text-slate-300">
                      {members.map(member => {
                        const userBorrows = borrows.filter(b => b.userId === member.id && (b.status === 'ACTIVE' || b.status === 'OVERDUE'));
                        const hasOverdue = userBorrows.some(b => b.status === 'OVERDUE');
                        return (
                          <tr key={member.id} className="hover:bg-white/[0.01] transition-all">
                            <td className="p-3 font-mono font-semibold text-white">{member.studentId || 'N/A'}</td>
                            <td className="p-3 font-bold text-white">{member.name}</td>
                            <td className="p-3 text-slate-400">{member.email}</td>
                            <td className="p-3 space-y-1">
                              <span className={`inline-block font-mono text-[8px] font-bold px-2 py-0.5 rounded border uppercase tracking-wider ${
                                hasOverdue ? 'bg-accent-rose/10 text-accent-rose border-accent-rose/20' : 'bg-green-500/10 text-green-400 border-green-500/20'
                              }`}>
                                {hasOverdue ? 'OVERDUE STANDING' : 'GOOD STANDING'}
                              </span>
                              <div className="text-[10px] text-slate-400">{userBorrows.length} checked out copies</div>
                            </td>
                            <td className="p-3 font-mono text-slate-500">{new Date(member.createdAt).toLocaleDateString()}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </motion.div>
            )}

            {/* STOCK REQUESTS TAB */}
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
                  <h1 className="text-3xl font-bold text-white tracking-tight">Stock Acquisitions</h1>
                  <p className="text-slate-400 text-xs mt-0.5">Acknowledge, fulfill, or decline user book acquisition requests.</p>
                </div>

                {stockRequests.length === 0 ? (
                  <div className="text-center py-20 bg-white/[0.01] border border-white/[0.04] rounded-2xl flex flex-col items-center">
                    <PlusCircle className="w-8 h-8 text-slate-600 mb-3" />
                    <p className="text-slate-500 font-mono text-[10px] uppercase tracking-widest">No stock requests currently tracked</p>
                  </div>
                ) : (
                  <div className="bg-navy/15 border border-white/[0.04] divide-y divide-white/[0.03] rounded-2xl overflow-hidden shadow-md text-xs">
                    {stockRequests.map(sr => (
                      <div key={sr.id} className="p-4.5 flex justify-between items-center hover:bg-white/[0.01] transition-colors">
                        <div>
                          <h4 className="font-bold text-white text-sm">{sr.title}</h4>
                          <p className="text-[10px] text-slate-400 mt-0.5">
                            Author: {sr.author} | Requested By: {sr.user?.name} ({sr.user?.studentId || 'N/A'})
                          </p>
                          <span className="text-[9px] text-slate-500 font-mono block mt-1">Submitted: {new Date(sr.createdAt).toLocaleDateString()}</span>
                        </div>
                        <div className="flex items-center space-x-3 text-[10px]">
                          <span className={`font-mono text-[8px] font-bold px-2 py-0.5 rounded border uppercase tracking-wider ${
                            sr.status === 'PENDING' ? 'bg-accent-gold/10 text-accent-gold border-accent-gold/25' :
                            sr.status === 'FULFILLED' ? 'bg-green-500/10 text-green-400 border-green-500/25' :
                            sr.status === 'ACKNOWLEDGED' ? 'bg-blue-500/10 text-blue-400 border-blue-500/25' :
                            'bg-accent-rose/10 text-accent-rose border-accent-rose/25'
                          }`}>
                            {sr.status}
                          </span>

                          {sr.status === 'PENDING' && (
                            <div className="space-x-1">
                              <button
                                onClick={() => handleUpdateStockStatus(sr.id, 'ACKNOWLEDGED')}
                                className="bg-blue-600 hover:bg-blue-700 text-white font-bold px-2.5 py-1 rounded-xl cursor-pointer text-[9px] uppercase tracking-wider"
                              >
                                Acknowledge
                              </button>
                              <button
                                onClick={() => handleUpdateStockStatus(sr.id, 'FULFILLED')}
                                className="bg-green-600 hover:bg-green-700 text-white font-bold px-2.5 py-1 rounded-xl cursor-pointer text-[9px] uppercase tracking-wider"
                              >
                                Fulfill
                              </button>
                              <button
                                onClick={() => handleUpdateStockStatus(sr.id, 'DECLINED')}
                                className="bg-red-600 hover:bg-red-700 text-white font-bold px-2.5 py-1 rounded-xl cursor-pointer text-[9px] uppercase tracking-wider"
                              >
                                Decline
                              </button>
                            </div>
                          )}
                          {sr.status === 'ACKNOWLEDGED' && (
                            <button
                              onClick={() => handleUpdateStockStatus(sr.id, 'FULFILLED')}
                              className="bg-green-600 hover:bg-green-700 text-white font-bold px-2.5 py-1 rounded-xl cursor-pointer text-[9px] uppercase tracking-wider"
                            >
                              Fulfill
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </motion.div>
            )}

            {/* REPORTS TAB */}
            {activeTab === 'reports' && (
              <motion.div
                key="reports"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.3 }}
                className="space-y-6"
              >
                <div className="flex flex-col space-y-1 border-b border-white/[0.06] pb-4">
                  <h1 className="text-3xl font-bold text-white tracking-tight">System Reports & Metrics</h1>
                  <p className="text-slate-400 text-xs mt-0.5">Export inventory catalog audit files, evaluate fine balances, and print stats.</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Export CSV Panel */}
                  <div className="glass-panel p-6 rounded-2xl border border-white/[0.05] space-y-4">
                    <h3 className="text-xs font-bold text-accent-gold uppercase tracking-widest">Inventory Export</h3>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      Download the full book inventory catalogue as a CSV report, including SKU references, shelf coordinates location detail, and copy availability states.
                    </p>
                    <button
                      onClick={handleExportCSV}
                      disabled={csvLoading}
                      className="bg-gradient-to-r from-accent-indigo to-accent-cyan text-white text-xs font-semibold px-4.5 py-2.5 rounded-xl cursor-pointer shadow-md flex items-center space-x-1.5 uppercase tracking-wider"
                    >
                      <Download className="w-4 h-4" />
                      <span>{csvLoading ? 'Compiling File...' : 'Export Inventory CSV'}</span>
                    </button>
                  </div>

                  {/* Core stats printing logs overview */}
                  <div className="glass-panel p-6 rounded-2xl border border-white/[0.05] space-y-4">
                    <h3 className="text-xs font-bold text-accent-gold uppercase tracking-widest">System Overview Summary</h3>
                    <div className="divide-y divide-white/[0.03] text-xs leading-normal">
                      <div className="py-2.5 flex justify-between">
                        <span className="text-slate-500">Total Books Indexed:</span>
                        <span className="font-mono text-white font-bold">{totalBooksCount}</span>
                      </div>
                      <div className="py-2.5 flex justify-between">
                        <span className="text-slate-500">Currently Available Copies:</span>
                        <span className="font-mono text-green-400 font-bold">{availableCopiesCount}</span>
                      </div>
                      <div className="py-2.5 flex justify-between">
                        <span className="text-slate-500">Active Borrowed Loans:</span>
                        <span className="font-mono text-white font-bold">{activeBorrowsCount}</span>
                      </div>
                      <div className="py-2.5 flex justify-between">
                        <span className="text-slate-500">Late Overdue Fines Total:</span>
                        <span className="font-mono text-accent-rose font-bold">PKR {totalOutstandingFines.toFixed(2)}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}

            {/* SETTINGS CONFIGURATION TAB */}
            {activeTab === 'settings' && (
              <motion.div
                key="settings"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.3 }}
                className="space-y-6"
              >
                <div className="flex flex-col space-y-1 border-b border-white/[0.06] pb-4">
                  <h1 className="text-3xl font-bold text-white tracking-tight">Library Settings Configuration</h1>
                  <p className="text-slate-400 text-xs mt-0.5">Manage loan policies, fine balances, database limits, and active AI connections.</p>
                </div>

                <div className="glass-panel p-6 rounded-2xl border border-white/[0.05]">
                  {settingsMessage && (
                    <motion.div 
                      initial={{ opacity: 0, y: -5 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="bg-accent-indigo/10 border border-accent-indigo/25 text-slate-300 text-[10px] p-3.5 rounded-xl mb-6 font-mono leading-relaxed"
                    >
                      ℹ️ {settingsMessage}
                    </motion.div>
                  )}

                  <form onSubmit={handleSettingsSubmit} className="space-y-6 text-xs text-slate-300">
                    {/* General Settings */}
                    <div className="space-y-4">
                      <h3 className="text-xs font-bold text-accent-gold uppercase tracking-widest border-b border-white/[0.04] pb-2">General System Policies</h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                        <div className="space-y-1">
                          <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Library Space Title</label>
                          <input
                            type="text"
                            required
                            value={libName}
                            onChange={(e) => setLibName(e.target.value)}
                            className="w-full bg-black/40 border border-white/[0.08] rounded-xl px-3.5 py-2.5 text-xs text-slate-200 outline-none focus:border-accent-indigo border-glow-indigo focus:bg-black/60"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Borrow Cycle (Days)</label>
                          <input
                            type="number"
                            required
                            value={borrowDur}
                            onChange={(e) => setBorrowDur(parseInt(e.target.value))}
                            className="w-full bg-black/40 border border-white/[0.08] rounded-xl px-3.5 py-2.5 text-xs text-slate-200 outline-none focus:border-accent-indigo border-glow-indigo focus:bg-black/60 font-mono"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Late Fine Rate (PKR/Day)</label>
                          <input
                            type="number"
                            step="0.01"
                            required
                            value={fineRt}
                            onChange={(e) => setFineRt(parseFloat(e.target.value))}
                            className="w-full bg-black/40 border border-white/[0.08] rounded-xl px-3.5 py-2.5 text-xs text-slate-200 outline-none focus:border-accent-indigo border-glow-indigo focus:bg-black/60 font-mono"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Max Book Limit</label>
                          <input
                            type="number"
                            required
                            value={maxBk}
                            onChange={(e) => setMaxBk(parseInt(e.target.value))}
                            className="w-full bg-black/40 border border-white/[0.08] rounded-xl px-3.5 py-2.5 text-xs text-slate-200 outline-none focus:border-accent-indigo border-glow-indigo focus:bg-black/60 font-mono"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Renewal Limits Count</label>
                          <input
                            type="number"
                            required
                            value={renewalLim}
                            onChange={(e) => setRenewalLim(parseInt(e.target.value))}
                            className="w-full bg-black/40 border border-white/[0.08] rounded-xl px-3.5 py-2.5 text-xs text-slate-200 outline-none focus:border-accent-indigo border-glow-indigo focus:bg-black/60 font-mono"
                          />
                        </div>
                      </div>
                    </div>

                    {/* AI Provider Config */}
                    <div className="space-y-4 pt-4 border-t border-white/[0.06]">
                      <h3 className="text-xs font-bold text-accent-gold uppercase tracking-widest border-b border-white/[0.04] pb-2">AI Provider Integration</h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                        <div className="space-y-1">
                          <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Generative Model Vendor</label>
                          <select
                            value={aiProviderSelected}
                            onChange={(e) => setAiProviderSelected(e.target.value)}
                            className="w-full bg-black/40 border border-white/[0.08] rounded-xl px-3.5 py-2.5 text-xs text-slate-200 outline-none focus:border-accent-indigo border-glow-indigo focus:bg-black/60 cursor-pointer"
                          >
                            <option value="LMStudio">LMStudio Local Server</option>
                            <option value="Gemini">Gemini Cloud API</option>
                            <option value="OpenAI">OpenAI Endpoint</option>
                          </select>
                        </div>
                        <div className="space-y-1">
                          <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">API Endpoint URL</label>
                          <input
                            type="text"
                            required
                            value={aiEndpointVal}
                            onChange={(e) => setAiEndpointVal(e.target.value)}
                            className="w-full bg-black/40 border border-white/[0.08] rounded-xl px-3.5 py-2.5 text-xs text-slate-200 outline-none focus:border-accent-indigo border-glow-indigo focus:bg-black/60 font-mono"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">API Key (Or Dummy Token)</label>
                          <input
                            type="password"
                            value={aiApiKeyVal}
                            onChange={(e) => setAiApiKeyVal(e.target.value)}
                            className="w-full bg-black/40 border border-white/[0.08] rounded-xl px-3.5 py-2.5 text-xs text-slate-200 outline-none focus:border-accent-indigo border-glow-indigo focus:bg-black/60 font-mono"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">LLM Model Name Tag</label>
                          <input
                            type="text"
                            required
                            value={aiModelVal}
                            onChange={(e) => setAiModelVal(e.target.value)}
                            className="w-full bg-black/40 border border-white/[0.08] rounded-xl px-3.5 py-2.5 text-xs text-slate-200 outline-none focus:border-accent-indigo border-glow-indigo focus:bg-black/60 font-mono"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Sampling Temperature</label>
                          <input
                            type="number"
                            step="0.1"
                            max="1.5"
                            required
                            value={aiTempVal}
                            onChange={(e) => setAiTempVal(parseFloat(e.target.value))}
                            className="w-full bg-black/40 border border-white/[0.08] rounded-xl px-3.5 py-2.5 text-xs text-slate-200 outline-none focus:border-accent-indigo border-glow-indigo focus:bg-black/60 font-mono"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Max Outputs Tokens</label>
                          <input
                            type="number"
                            required
                            value={aiMaxTok}
                            onChange={(e) => setAiMaxTok(parseInt(e.target.value))}
                            className="w-full bg-black/40 border border-white/[0.08] rounded-xl px-3.5 py-2.5 text-xs text-slate-200 outline-none focus:border-accent-indigo border-glow-indigo focus:bg-black/60 font-mono"
                          />
                        </div>
                      </div>

                      {/* Connection tests results */}
                      {testResult && (
                        <motion.div 
                          initial={{ opacity: 0, y: -5 }}
                          animate={{ opacity: 1, y: 0 }}
                          className={`p-3.5 rounded-xl border text-[10px] leading-relaxed font-mono ${
                            testResult.success 
                              ? 'bg-green-500/10 text-green-300 border-green-500/25' 
                              : 'bg-accent-rose/10 text-accent-rose border-accent-rose/25'
                          }`}
                        >
                          <div className="font-bold uppercase mb-0.5">{testResult.success ? 'Success' : 'Error'}</div>
                          <div>{testResult.message}</div>
                          {testResult.duration && <div className="mt-1">Response Latency: {testResult.duration}ms</div>}
                        </motion.div>
                      )}

                      <div className="flex gap-2 pt-2">
                        <button
                          type="submit"
                          className="bg-gradient-to-r from-accent-indigo to-accent-cyan text-white font-semibold px-6 py-2.5 rounded-xl text-xs uppercase tracking-widest cursor-pointer shadow-md hover:shadow-[0_2.5px_15px_rgba(99,102,241,0.2)]"
                        >
                          Save Settings
                        </button>
                        <button
                          type="button"
                          onClick={handleTestConnection}
                          disabled={testingConnection}
                          className="bg-white/[0.02] hover:bg-white/[0.05] border border-white/[0.06] text-slate-300 font-bold px-6 py-2.5 rounded-xl text-xs uppercase tracking-wider transition-colors disabled:opacity-40 cursor-pointer"
                        >
                          {testingConnection ? 'Testing...' : 'Test AI Connection'}
                        </button>
                      </div>
                    </div>
                  </form>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        )}
      </main>

      {/* Book Detailed Checkout Drawer/Modal */}
      <AnimatePresence>
        {bookDetails && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 z-50">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-navy border border-white/[0.08] rounded-3xl w-full max-w-2xl overflow-hidden shadow-2xl p-6 relative"
            >
              <button
                onClick={() => setBookDetails(null)}
                className="absolute top-4 right-4 p-1.5 rounded-xl hover:bg-white/5 text-slate-400 hover:text-white transition-colors cursor-pointer border border-transparent hover:border-white/[0.05]"
              >
                <X className="w-5 h-5" />
              </button>

              <h2 className="text-gradient-gold text-sm font-bold uppercase tracking-wider border-b border-white/[0.06] pb-3 mb-4">
                Copy Audit Records: {bookDetails.title}
              </h2>
              
              <div className="space-y-4">
                <h4 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Physical Copy Instances</h4>
                <div className="bg-[#030712] border border-white/[0.04] divide-y divide-white/[0.03] rounded-2xl overflow-hidden text-xs">
                  {bookDetails.copies?.length === 0 ? (
                    <div className="p-4 text-center text-slate-500">No copies registered under this catalog entry.</div>
                  ) : (
                    bookDetails.copies?.map((copy: any) => {
                      const activeBorrow = borrows.find(
                        b => b.bookCopyId === copy.id && ['ACTIVE', 'OVERDUE'].includes(b.status)
                      );
                      return (
                        <div key={copy.id} className="p-3.5 flex justify-between items-center hover:bg-white/[0.01] transition-colors">
                          <div className="flex items-center space-x-3">
                            <span className="font-mono font-bold text-white bg-black/35 px-2 py-0.5 rounded border border-white/[0.03]">{copy.copyNumber}</span>
                            <span className={`font-mono text-[8px] font-bold px-2 py-0.5 rounded border uppercase tracking-wider ${
                              copy.status === 'AVAILABLE' ? 'bg-green-500/10 text-green-400 border-green-500/25' :
                              copy.status === 'BORROWED' ? 'bg-blue-500/10 text-blue-400 border-blue-500/25' :
                              'bg-accent-rose/10 text-accent-rose border-accent-rose/25'
                            }`}>
                              {copy.status}
                            </span>
                          </div>
                          {activeBorrow ? (
                            <div className="text-right">
                              <div className="text-white font-bold text-[11px]">Borrower: {activeBorrow.user.name}</div>
                              <div className="text-[9px] text-slate-500 font-mono mt-0.5">
                                Email: {activeBorrow.user.email} | Due: {new Date(activeBorrow.dueDate).toLocaleDateString()}
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-500 font-mono text-[10px]">Location: Shelf {bookDetails.shelfRow}</span>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Add / Edit Book Modal */}
      <AnimatePresence>
        {(showAddBookModal || editingBook) && (
          <div className="fixed inset-0 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 z-50">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-navy border border-white/[0.08] rounded-3xl w-full max-w-lg overflow-hidden shadow-2xl p-6 sm:p-8 relative"
            >
              <button
                onClick={() => {
                  setShowAddBookModal(false);
                  setEditingBook(null);
                  resetBookForm();
                }}
                className="absolute top-4 right-4 p-1.5 rounded-xl hover:bg-white/5 text-slate-400 hover:text-white transition-colors cursor-pointer border border-transparent hover:border-white/[0.05]"
              >
                <X className="w-5 h-5" />
              </button>

              <h2 className="text-gradient-gold text-sm font-bold uppercase tracking-wider border-b border-white/[0.06] pb-3 mb-5">
                {editingBook ? 'Edit Book Details' : 'Register New Catalog Book'}
              </h2>

              <form onSubmit={editingBook ? handleEditBookSubmit : handleAddBookSubmit} className="space-y-4 text-xs">
                {bookFormError && (
                  <div className="bg-accent-rose/10 text-accent-rose p-3 rounded-xl border border-accent-rose/25 leading-relaxed font-mono">
                    ⚠️ {bookFormError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Title</label>
                    <input
                      type="text"
                      required
                      value={bookTitle}
                      onChange={(e) => setBookTitle(e.target.value)}
                      className="w-full bg-black/40 border border-white/[0.08] rounded-xl px-3.5 py-2.5 text-xs text-slate-200 outline-none focus:border-accent-indigo border-glow-indigo focus:bg-black/60"
                      placeholder="e.g. The Hobbit"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Author</label>
                    <input
                      type="text"
                      required
                      value={bookAuthor}
                      onChange={(e) => setBookAuthor(e.target.value)}
                      className="w-full bg-black/40 border border-white/[0.08] rounded-xl px-3.5 py-2.5 text-xs text-slate-200 outline-none focus:border-accent-indigo border-glow-indigo focus:bg-black/60"
                      placeholder="e.g. J.R.R. Tolkien"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">SKU Identifier</label>
                    <input
                      type="text"
                      required
                      value={bookSku}
                      onChange={(e) => setBookSku(e.target.value)}
                      className="w-full bg-black/40 border border-white/[0.08] rounded-xl px-3.5 py-2.5 text-xs text-slate-200 outline-none focus:border-accent-indigo border-glow-indigo focus:bg-black/60 font-mono"
                      placeholder="e.g. SKU-1021"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Genre</label>
                    <select
                      value={bookGenre}
                      onChange={(e) => setBookGenre(e.target.value)}
                      className="w-full bg-black/40 border border-white/[0.08] rounded-xl px-3.5 py-2.5 text-xs text-slate-200 outline-none focus:border-accent-indigo border-glow-indigo focus:bg-black/60 cursor-pointer"
                    >
                      <option value="Fiction">Fiction</option>
                      <option value="Technology">Technology</option>
                      <option value="History">History</option>
                      <option value="Psychology">Psychology</option>
                      <option value="Philosophy">Philosophy</option>
                      <option value="Self-Help">Self-Help</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between items-center">
                    <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Description</label>
                    <button
                      type="button"
                      disabled={!bookTitle.trim() || !bookAuthor.trim() || descGenerating}
                      onClick={handleAutoGenerateDescription}
                      className="text-[9px] text-accent-indigo hover:text-accent-cyan disabled:opacity-40 disabled:hover:text-accent-indigo cursor-pointer transition-colors font-mono font-bold uppercase tracking-wider flex items-center gap-1"
                    >
                      {descGenerating ? (
                        <>
                          <Loader2 className="w-3 h-3 animate-spin" />
                          <span>Generating...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-3 h-3" />
                          <span>Auto-Generate</span>
                        </>
                      )}
                    </button>
                  </div>
                  <textarea
                    value={bookDescription}
                    onChange={(e) => setBookDescription(e.target.value)}
                    className="w-full bg-black/40 border border-white/[0.08] rounded-xl px-3.5 py-2 text-xs text-slate-200 outline-none focus:border-accent-indigo border-glow-indigo focus:bg-black/60 h-16 resize-none font-sans"
                    placeholder="Short plot summary..."
                  ></textarea>
                </div>

                <div className="grid grid-cols-3 gap-4">
                  <div className="space-y-1">
                    <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Shelf Row</label>
                    <input
                      type="text"
                      required
                      value={bookShelfRow}
                      onChange={(e) => setBookShelfRow(e.target.value)}
                      className="w-full bg-black/40 border border-white/[0.08] rounded-xl px-3.5 py-2 text-xs text-slate-200 outline-none focus:border-accent-indigo border-glow-indigo focus:bg-black/60 font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Shelf Number</label>
                    <input
                      type="text"
                      required
                      value={bookShelfNum}
                      onChange={(e) => setBookShelfNum(e.target.value)}
                      className="w-full bg-black/40 border border-white/[0.08] rounded-xl px-3.5 py-2 text-xs text-slate-200 outline-none focus:border-accent-indigo border-glow-indigo focus:bg-black/60 font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Initial Copies</label>
                    <input
                      type="number"
                      disabled={!!editingBook}
                      required
                      value={bookInitialCopies}
                      onChange={(e) => setBookInitialCopies(parseInt(e.target.value))}
                      className="w-full bg-black/40 border border-white/[0.08] rounded-xl px-3.5 py-2 text-xs text-slate-200 outline-none focus:border-accent-indigo border-glow-indigo focus:bg-black/60 disabled:opacity-40 font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Cover Image</label>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => setBookCoverFile(e.target.files ? e.target.files[0] : null)}
                      className="w-full bg-black/40 border border-white/[0.08] rounded-xl px-3 py-1.5 text-[10px] text-slate-400 outline-none cursor-pointer"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Metadata Tags (JSON)</label>
                    <input
                      type="text"
                      value={bookTags}
                      onChange={(e) => setBookTags(e.target.value)}
                      className="w-full bg-black/40 border border-white/[0.08] rounded-xl px-3.5 py-2.5 text-xs text-slate-200 outline-none focus:border-accent-indigo border-glow-indigo focus:bg-black/60 font-mono"
                    />
                  </div>
                </div>

                <div className="flex space-x-2 justify-end pt-4 border-t border-white/[0.04] mt-4">
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddBookModal(false);
                      setEditingBook(null);
                      resetBookForm();
                    }}
                    className="bg-white/[0.02] hover:bg-white/[0.05] border border-white/[0.06] text-slate-300 font-bold px-4.5 py-2 rounded-xl cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="bg-gradient-to-r from-accent-indigo to-accent-cyan text-white font-bold px-4.5 py-2 rounded-xl cursor-pointer hover:shadow-[0_2px_15px_rgba(99,102,241,0.25)] shadow-md uppercase tracking-wider"
                  >
                    {editingBook ? 'Update Details' : 'Register Book'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
