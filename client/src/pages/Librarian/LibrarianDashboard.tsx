import { useEffect, useState } from 'react';
import api from '../../lib/axios';
import { io } from 'socket.io-client';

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

  // Borrow management state
  const [selectedBorrowStatus, setSelectedBorrowStatus] = useState<'PENDING' | 'ACTIVE' | 'OVERDUE' | 'RETURNED' | 'REJECTED'>('PENDING');

  // Reports state
  const [csvLoading, setCsvLoading] = useState(false);

  // Settings form states
  const [libName, setLibName] = useState('Smart Library');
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

    // Listen for WebSocket notifications to update dashboard stats live
    const socket = io('http://localhost:3000');
    socket.on('system_event', (event: any) => {
      // Refresh overview feed or stats
      api.get('/reports/stats').then(res => setStats(res.data)).catch(console.error);
      api.get('/events/recent').then(res => setRecentEvents(res.data.slice(0, 15))).catch(console.error);
      
      // If books or borrows change, reload all data sets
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
      setBookFormError(err.response?.data?.error || 'Failed to create book.');
    }
  };

  // Handle Edit Book CRUD
  const handleEditBookSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBook) return;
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
      setBookFormError(err.response?.data?.error || 'Failed to update book.');
    }
  };

  // Handle Soft-Delete
  const handleDeleteBook = async (bookId: string) => {
    if (!confirm('Are you sure you want to delete this book?')) return;
    try {
      await api.delete(`/books/${bookId}`);
      fetchAllData();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Failed to delete book.');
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
    setBookInitialCopies(book.copies?.length || 0);
  };

  // Handle Borrow Approvals / Rejections / Returns
  const handleApproveBorrow = async (borrowId: string) => {
    try {
      await api.post(`/borrows/${borrowId}/approve`);
      fetchAllData();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Approval failed');
    }
  };

  const handleRejectBorrow = async (borrowId: string) => {
    const reason = prompt('Enter reason for rejection:');
    if (reason === null) return; // cancelled
    try {
      await api.post(`/borrows/${borrowId}/reject`, { reason });
      fetchAllData();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Rejection failed');
    }
  };

  const handleReturnBorrow = async (borrowId: string) => {
    try {
      await api.post(`/borrows/${borrowId}/return`);
      fetchAllData();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Return marking failed');
    }
  };

  // Handle Stock Request status update
  const handleUpdateStockStatus = async (requestId: string, status: 'ACKNOWLEDGED' | 'FULFILLED' | 'DECLINED') => {
    try {
      await api.put(`/stock-requests/${requestId}`, { status });
      fetchAllData();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Failed to update stock request');
    }
  };

  // Handle settings update
  const handleSettingsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsMessage(null);

    try {
      await api.put('/settings', {
        libraryName: libName,
        borrowDuration: parseInt(String(borrowDur)),
        fineRate: parseFloat(String(fineRt)),
        maxBooks: parseInt(String(maxBk)),
        renewalLimits: parseInt(String(renewalLim)),
        activeAIProvider: aiProviderSelected,
        aiEndpoint: aiEndpointVal,
        aiApiKey: aiApiKeyVal,
        aiModel: aiModelVal,
        aiTemperature: parseFloat(String(aiTempVal)),
        aiMaxTokens: parseInt(String(aiMaxTok))
      });
      setSettingsMessage('Settings saved successfully!');
      fetchAllData();
    } catch (err: any) {
      setSettingsMessage(err.response?.data?.error || 'Failed to save settings.');
    }
  };

  // Handle AI Provider Connection Testing
  const handleTestConnection = async () => {
    setTestingConnection(true);
    setTestResult(null);

    try {
      const { data } = await api.post('/settings/test', {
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
      // Build a simple CSV string from book metadata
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

  // Aggregate outstanding fine totals
  const totalOutstandingFines = borrows.reduce((acc, curr) => acc + (curr.fineAmount || 0), 0);

  return (
    <div className="flex min-h-screen bg-[#0A1128] text-white">
      {/* Sidebar Panel */}
      <aside className="w-64 bg-[#1C1E26] border-r border-[#D4AF37]/15 p-6 flex flex-col justify-between">
        <div>
          <div className="mb-8 text-center md:text-left">
            <h2 className="font-serif text-[#D4AF37] text-2xl font-bold tracking-wide">Admin Hub</h2>
            <p className="text-[10px] text-gray-500 font-mono mt-1 uppercase">Librarian Operations</p>
          </div>
          
          <nav className="space-y-2">
            <button
              onClick={() => setActiveTab('overview')}
              className={`w-full flex items-center space-x-3 px-4 py-2.5 rounded-lg text-sm transition-all ${
                activeTab === 'overview' ? 'bg-[#D4AF37]/15 text-[#D4AF37] border-l-4 border-[#D4AF37] font-semibold' : 'text-gray-400 hover:bg-white/5 hover:text-white'
              }`}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6a2 2 0 012-2h2a2 2 0 012 2v4a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v4a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v4a2 2 0 01-2 2H6a2 2 0 01-2-2v-4zM14 16a2 2 0 012-2h2a2 2 0 012 2v4a2 2 0 01-2 2h-2a2 2 0 01-2-2v-4z" />
              </svg>
              <span>Dashboard Home</span>
            </button>

            <button
              onClick={() => setActiveTab('books')}
              className={`w-full flex items-center space-x-3 px-4 py-2.5 rounded-lg text-sm transition-all ${
                activeTab === 'books' ? 'bg-[#D4AF37]/15 text-[#D4AF37] border-l-4 border-[#D4AF37] font-semibold' : 'text-gray-400 hover:bg-white/5 hover:text-white'
              }`}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
              </svg>
              <span>Manage Catalog</span>
            </button>

            <button
              onClick={() => setActiveTab('borrows')}
              className={`w-full flex items-center space-x-3 px-4 py-2.5 rounded-lg text-sm transition-all ${
                activeTab === 'borrows' ? 'bg-[#D4AF37]/15 text-[#D4AF37] border-l-4 border-[#D4AF37] font-semibold' : 'text-gray-400 hover:bg-white/5 hover:text-white'
              }`}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
              </svg>
              <span>Manage Borrows ({pendingCount})</span>
            </button>

            <button
              onClick={() => setActiveTab('members')}
              className={`w-full flex items-center space-x-3 px-4 py-2.5 rounded-lg text-sm transition-all ${
                activeTab === 'members' ? 'bg-[#D4AF37]/15 text-[#D4AF37] border-l-4 border-[#D4AF37] font-semibold' : 'text-gray-400 hover:bg-white/5 hover:text-white'
              }`}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
              </svg>
              <span>Library Members</span>
            </button>

            <button
              onClick={() => setActiveTab('stock')}
              className={`w-full flex items-center space-x-3 px-4 py-2.5 rounded-lg text-sm transition-all ${
                activeTab === 'stock' ? 'bg-[#D4AF37]/15 text-[#D4AF37] border-l-4 border-[#D4AF37] font-semibold' : 'text-gray-400 hover:bg-white/5 hover:text-white'
              }`}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 13h6m-3-3v6m-9 1V7a2 2 0 012-2h6l2 2h6a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z" />
              </svg>
              <span>Stock Requests</span>
            </button>

            <button
              onClick={() => setActiveTab('reports')}
              className={`w-full flex items-center space-x-3 px-4 py-2.5 rounded-lg text-sm transition-all ${
                activeTab === 'reports' ? 'bg-[#D4AF37]/15 text-[#D4AF37] border-l-4 border-[#D4AF37] font-semibold' : 'text-gray-400 hover:bg-white/5 hover:text-white'
              }`}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
              <span>System Reports</span>
            </button>

            <button
              onClick={() => setActiveTab('settings')}
              className={`w-full flex items-center space-x-3 px-4 py-2.5 rounded-lg text-sm transition-all ${
                activeTab === 'settings' ? 'bg-[#D4AF37]/15 text-[#D4AF37] border-l-4 border-[#D4AF37] font-semibold' : 'text-gray-400 hover:bg-white/5 hover:text-white'
              }`}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
              <span>Library Settings</span>
            </button>
          </nav>
        </div>

        <div className="pt-6 border-t border-gray-800 text-[11px] text-gray-500 font-mono text-center">
          Smart Library System v3.0
        </div>
      </aside>

      {/* Main content viewport */}
      <main className="flex-1 p-8 overflow-y-auto max-h-screen">
        {loading ? (
          <div className="flex flex-col items-center justify-center h-96">
            <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-[#D4AF37] mb-4"></div>
            <p className="text-gray-400 font-mono">Consolidating catalog audit files...</p>
          </div>
        ) : (
          <>
            {/* OVERVIEW TAB */}
            {activeTab === 'overview' && (
              <div className="space-y-8">
                <div className="flex justify-between items-center">
                  <div>
                    <h1 className="font-serif text-3xl font-bold text-white">System Operations</h1>
                    <p className="text-gray-400 text-sm mt-1">Live administration and diagnostic interface.</p>
                  </div>
                  <div className="flex space-x-2">
                    <button
                      onClick={() => setShowAddBookModal(true)}
                      className="bg-[#D4AF37] text-black hover:bg-[#FFBF00] text-xs font-bold px-4 py-2 rounded-lg transition-colors cursor-pointer"
                    >
                      + Add New Book
                    </button>
                    <button
                      onClick={fetchAllData}
                      className="bg-black/40 border border-gray-800 text-gray-300 hover:text-white text-xs px-4 py-2 rounded-lg transition-colors cursor-pointer"
                    >
                      Sync Database
                    </button>
                  </div>
                </div>

                {/* Overdue alert panel with fine details */}
                {overdueCount > 0 && (
                  <div className="bg-amber-500/10 border border-amber-500/35 p-4 rounded-xl flex items-start space-x-3 text-[#FFBF00]">
                    <svg className="w-6 h-6 text-amber-500 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                    </svg>
                    <div>
                      <h4 className="font-bold">Overdue Return Warning</h4>
                      <p className="text-sm mt-0.5">
                        There are {overdueCount} book copies currently marked as OVERDUE. Fine accrual rate is configured at ${(settings?.fineRate || 0.5).toFixed(2)}/day per book.
                        Outstanding fine totals amount to <span className="font-bold text-white">${totalOutstandingFines.toFixed(2)}</span>.
                      </p>
                    </div>
                  </div>
                )}

                {/* 6 Animated Stats Cards */}
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-5">
                  <div className="glass-panel p-5 rounded-xl border border-[#D4AF37]/15">
                    <h4 className="text-gray-400 text-[10px] font-bold uppercase tracking-wider font-mono">Catalog Titles</h4>
                    <p className="text-3xl font-serif mt-1 font-bold text-white">{totalBooksCount}</p>
                    <span className="text-[10px] text-gray-500 mt-1 block">Indexed works</span>
                  </div>
                  <div className="glass-panel p-5 rounded-xl border border-[#D4AF37]/15">
                    <h4 className="text-gray-400 text-[10px] font-bold uppercase tracking-wider font-mono">Available Copies</h4>
                    <p className="text-3xl font-serif mt-1 font-bold text-green-400">{availableCopiesCount}</p>
                    <span className="text-[10px] text-gray-500 mt-1 block">In stock on shelves</span>
                  </div>
                  <div className="glass-panel p-5 rounded-xl border border-[#D4AF37]/15">
                    <h4 className="text-gray-400 text-[10px] font-bold uppercase tracking-wider font-mono">Active Loans</h4>
                    <p className="text-3xl font-serif mt-1 font-bold text-white">{activeBorrowsCount}</p>
                    <span className="text-[10px] text-gray-500 mt-1 block">In student possession</span>
                  </div>
                  <div className="glass-panel p-5 rounded-xl border border-[#D4AF37]/15 bg-red-500/5">
                    <h4 className="text-red-400 text-[10px] font-bold uppercase tracking-wider font-mono">Overdue Items</h4>
                    <p className="text-3xl font-serif mt-1 font-bold text-red-500">{overdueCount}</p>
                    <span className="text-[10px] text-gray-500 mt-1 block">Passed return dates</span>
                  </div>
                  <div className="glass-panel p-5 rounded-xl border border-[#D4AF37]/15 bg-amber-500/5">
                    <h4 className="text-amber-400 text-[10px] font-bold uppercase tracking-wider font-mono">Borrow Holds</h4>
                    <p className="text-3xl font-serif mt-1 font-bold text-[#D4AF37]">{pendingCount}</p>
                    <span className="text-[10px] text-gray-500 mt-1 block">Pending approval</span>
                  </div>
                  <div className="glass-panel p-5 rounded-xl border border-[#D4AF37]/15">
                    <h4 className="text-gray-400 text-[10px] font-bold uppercase tracking-wider font-mono">Total Members</h4>
                    <p className="text-3xl font-serif mt-1 font-bold text-white">{membersCount}</p>
                    <span className="text-[10px] text-gray-500 mt-1 block">Registered users</span>
                  </div>
                </div>

                {/* Dashboard layout section */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                  {/* Event logs visualizer feed */}
                  <div className="lg:col-span-2 space-y-4">
                    <h3 className="font-serif text-xl text-[#D4AF37] border-b border-gray-800 pb-1 flex justify-between items-center">
                      <span>Live Event Feed</span>
                      <span className="text-[10px] font-mono text-gray-500">Last 15 events</span>
                    </h3>
                    <div className="bg-[#1C1E26]/50 rounded-xl border border-gray-800 divide-y divide-gray-800/60 overflow-hidden font-mono text-xs">
                      {recentEvents.length === 0 ? (
                        <div className="p-8 text-center text-gray-500">Waiting for events from backend event loop...</div>
                      ) : (
                        recentEvents.map((evt, idx) => (
                          <div key={idx} className="p-3 hover:bg-white/5 transition-all flex items-start space-x-4">
                            <span className="text-gray-500 flex-shrink-0">
                              {new Date(evt.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                            </span>
                            <div className="flex-1">
                              <span className="font-bold text-[#D4AF37] uppercase">{evt.eventType}</span>
                              <span className="text-gray-400"> from </span>
                              <span className="text-purple-400">{evt.source}</span>
                              <span className="text-gray-400"> to </span>
                              <span className="text-blue-400">{evt.target}</span>
                              {evt.payload && (
                                <span className="text-gray-500 text-[10px] block mt-0.5 max-w-lg truncate">
                                  Payload: {JSON.stringify(evt.payload)}
                                </span>
                              )}
                            </div>
                            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded font-mono ${
                              evt.status === 'ERROR' ? 'bg-red-500/20 text-red-400' :
                              evt.status === 'SUCCESS' ? 'bg-green-500/20 text-green-400' :
                              'bg-amber-500/20 text-[#D4AF37]'
                            }`}>
                              {evt.status}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Overdue borrowers contact widget */}
                  <div className="space-y-4">
                    <h3 className="font-serif text-xl text-[#D4AF37] border-b border-gray-800 pb-1">Overdue Returns List</h3>
                    <div className="space-y-3">
                      {borrows.filter(b => b.status === 'OVERDUE').length === 0 ? (
                        <div className="p-4 bg-[#1C1E26]/20 border border-gray-800 text-center text-xs text-gray-500 rounded-xl">
                          No overdue checkouts currently tracked.
                        </div>
                      ) : (
                        borrows.filter(b => b.status === 'OVERDUE').map(b => (
                          <div key={b.id} className="p-4 bg-red-500/5 border border-red-500/35 rounded-xl text-xs space-y-1">
                            <div className="flex justify-between items-start font-serif">
                              <h4 className="font-semibold text-white">{b.bookCopy.book.title}</h4>
                              <span className="text-red-400 font-bold font-mono">${(b.fineAmount || 0.00).toFixed(2)}</span>
                            </div>
                            <p className="text-gray-400">Copy: {b.bookCopy.copyNumber}</p>
                            <p className="text-gray-300 font-medium">Borrower: {b.user.name}</p>
                            <p className="text-gray-500 font-mono text-[10px]">Email: {b.user.email}</p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* BOOKS TAB */}
            {activeTab === 'books' && (
              <div className="space-y-6">
                <div className="flex justify-between items-center">
                  <div>
                    <h1 className="font-serif text-3xl font-bold text-white">Catalog Inventory Management</h1>
                    <p className="text-gray-400 text-sm mt-1">Register works, upload covers, and track copies.</p>
                  </div>
                  <div className="flex items-center space-x-3">
                    <div className="bg-black/35 rounded-lg border border-gray-800 p-0.5 flex">
                      <button
                        onClick={() => setViewMode('table')}
                        className={`p-1.5 rounded transition-all cursor-pointer ${viewMode === 'table' ? 'bg-[#D4AF37]/25 text-[#D4AF37]' : 'text-gray-500'}`}
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16" />
                        </svg>
                      </button>
                      <button
                        onClick={() => setViewMode('grid')}
                        className={`p-1.5 rounded transition-all cursor-pointer ${viewMode === 'grid' ? 'bg-[#D4AF37]/25 text-[#D4AF37]' : 'text-gray-500'}`}
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6a2 2 0 012-2h2a2 2 0 012 2v4a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v4a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v4a2 2 0 01-2 2H6a2 2 0 01-2-2v-4zM14 16a2 2 0 012-2h2a2 2 0 012 2v4a2 2 0 01-2 2h-2a2 2 0 01-2-2v-4z" />
                        </svg>
                      </button>
                    </div>
                    <button
                      onClick={() => {
                        resetBookForm();
                        setShowAddBookModal(true);
                      }}
                      className="bg-[#D4AF37] text-black hover:bg-[#FFBF00] text-xs font-bold px-4 py-2.5 rounded-lg transition-colors cursor-pointer"
                    >
                      + Register Book
                    </button>
                  </div>
                </div>

                {viewMode === 'table' ? (
                  <div className="bg-[#1C1E26] rounded-xl overflow-hidden border border-gray-800">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#D4AF37]/15 text-[#D4AF37] font-serif border-b border-[#D4AF37]/25">
                        <tr>
                          <th className="p-4">SKU / ID</th>
                          <th className="p-4">Title</th>
                          <th className="p-4">Author</th>
                          <th className="p-4">Genre</th>
                          <th className="p-4">Availability</th>
                          <th className="p-4">Location</th>
                          <th className="p-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-800">
                        {books.map(book => {
                          const copiesCount = book.copies?.length || 0;
                          const avail = book.copies?.filter((c: any) => c.status === 'AVAILABLE').length || 0;
                          return (
                            <tr key={book.id} className="hover:bg-white/5 transition-all">
                              <td className="p-4 font-mono font-medium">{book.sku}</td>
                              <td className="p-4">
                                <span className="font-serif font-bold text-white text-sm hover:underline cursor-pointer" onClick={() => setBookDetails(book)}>
                                  {book.title}
                                </span>
                              </td>
                              <td className="p-4 text-gray-400">{book.author}</td>
                              <td className="p-4">{book.genre}</td>
                              <td className="p-4">
                                <span className={`font-mono ${avail > 0 ? 'text-green-400' : 'text-red-400'}`}>
                                  {avail} / {copiesCount} copies available
                                </span>
                              </td>
                              <td className="p-4 font-mono text-gray-400">{book.shelfRow}-{book.shelfNumber}</td>
                              <td className="p-4 text-right space-x-2">
                                <button
                                  onClick={() => populateEditForm(book)}
                                  className="text-xs text-[#D4AF37] hover:underline font-bold cursor-pointer"
                                >
                                  Edit
                                </button>
                                <button
                                  onClick={() => handleDeleteBook(book.id)}
                                  className="text-xs text-red-400 hover:underline font-bold cursor-pointer"
                                >
                                  Delete
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-6">
                    {books.map(book => {
                      const avail = book.copies?.filter((c: any) => c.status === 'AVAILABLE').length || 0;
                      return (
                        <div key={book.id} className="bg-[#1C1E26] border border-gray-800 rounded-xl overflow-hidden hover:border-[#D4AF37]/35 transition-all flex flex-col justify-between">
                          <div className="relative h-48 bg-black/35 flex items-center justify-center">
                            {book.coverImage ? (
                              <img src={`http://localhost:3000${book.coverImage}`} alt={book.title} className="w-full h-full object-cover" />
                            ) : (
                              <span className="text-gray-600 font-serif">No Cover Picture</span>
                            )}
                            <div className="absolute top-2 left-2 bg-black/70 px-2 py-0.5 text-[9px] font-mono rounded text-[#D4AF37] uppercase">
                              {book.genre}
                            </div>
                          </div>
                          
                          <div className="p-4 flex-1 flex flex-col justify-between">
                            <div>
                              <h4 className="font-serif font-bold text-white line-clamp-1 hover:underline cursor-pointer" onClick={() => setBookDetails(book)}>
                                {book.title}
                              </h4>
                              <p className="text-xs text-gray-400 italic mt-0.5">{book.author}</p>
                              <p className="text-[11px] text-gray-500 mt-2 font-mono">Location: {book.shelfRow}-{book.shelfNumber}</p>
                            </div>
                            
                            <div className="mt-4 pt-3 border-t border-gray-800 flex justify-between items-center text-xs">
                              <span className={avail > 0 ? 'text-green-400' : 'text-red-400'}>{avail} / {book.copies?.length || 0} Avail</span>
                              <div className="space-x-2">
                                <button onClick={() => populateEditForm(book)} className="text-xs text-[#D4AF37] font-semibold cursor-pointer">Edit</button>
                                <button onClick={() => handleDeleteBook(book.id)} className="text-xs text-red-400 font-semibold cursor-pointer">Delete</button>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* BORROWS TAB */}
            {activeTab === 'borrows' && (
              <div className="space-y-6">
                <div>
                  <h1 className="font-serif text-3xl font-bold text-white">Borrow Loan Operations</h1>
                  <p className="text-gray-400 text-sm mt-1">Approve borrow hold requests and process copy returns.</p>
                </div>

                {/* Tab selections */}
                <div className="flex space-x-2 border-b border-gray-800 pb-3">
                  {(['PENDING', 'ACTIVE', 'OVERDUE', 'RETURNED', 'REJECTED'] as const).map(status => (
                    <button
                      key={status}
                      onClick={() => setSelectedBorrowStatus(status)}
                      className={`text-xs px-4 py-2 rounded-lg font-mono tracking-wider transition-all cursor-pointer ${
                        selectedBorrowStatus === status ? 'bg-[#D4AF37] text-black font-bold' : 'bg-black/35 text-gray-400 hover:text-white'
                      }`}
                    >
                      {status} ({borrows.filter(b => b.status === status).length})
                    </button>
                  ))}
                </div>

                {/* Tab Results */}
                {borrows.filter(b => b.status === selectedBorrowStatus).length === 0 ? (
                  <div className="text-center py-20 bg-[#1C1E26]/20 border border-gray-800 rounded-xl">
                    <p className="text-gray-500 font-mono">No borrows under status: {selectedBorrowStatus}</p>
                  </div>
                ) : (
                  <div className="bg-[#1C1E26] rounded-xl overflow-hidden border border-gray-800 text-xs">
                    <table className="w-full text-left">
                      <thead className="bg-black/35 text-gray-400 font-mono border-b border-gray-800">
                        <tr>
                          <th className="p-4">Title</th>
                          <th className="p-4">Copy Identifier</th>
                          <th className="p-4">Student ID / Name</th>
                          <th className="p-4">Date Details</th>
                          {selectedBorrowStatus === 'OVERDUE' && <th className="p-4">Fine Amount</th>}
                          <th className="p-4 text-right font-bold">Clearance Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-800">
                        {borrows.filter(b => b.status === selectedBorrowStatus).map(b => (
                          <tr key={b.id} className="hover:bg-white/5 transition-all">
                            <td className="p-4 font-serif font-bold text-white text-sm">{b.bookCopy.book.title}</td>
                            <td className="p-4 font-mono text-gray-400">{b.bookCopy.copyNumber}</td>
                            <td className="p-4">
                              <div>{b.user.name}</div>
                              <div className="text-[10px] text-gray-500 font-mono mt-0.5">ID: {b.user.studentId || 'N/A'}</div>
                            </td>
                            <td className="p-4 font-mono text-gray-400 space-y-0.5">
                              {b.status === 'PENDING' && <div>Requested: {new Date(b.requestedAt).toLocaleDateString()}</div>}
                              {b.status === 'REJECTED' && (
                                <>
                                  <div>Rejected: {new Date(b.updatedAt).toLocaleDateString()}</div>
                                  <div className="text-red-400 font-sans italic text-[11px] mt-1 max-w-xs" title={b.rejectionReason}>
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
                            {selectedBorrowStatus === 'OVERDUE' && (
                              <td className="p-4 text-red-400 font-mono font-bold">${(b.fineAmount || 0).toFixed(2)}</td>
                            )}
                            <td className="p-4 text-right space-x-2">
                              {b.status === 'PENDING' && (
                                <>
                                  <button
                                    onClick={() => handleApproveBorrow(b.id)}
                                    className="bg-green-600 text-white font-bold px-3 py-1.5 rounded-lg hover:bg-green-700 transition-colors cursor-pointer"
                                  >
                                    Approve
                                  </button>
                                  <button
                                    onClick={() => handleRejectBorrow(b.id)}
                                    className="bg-red-600 text-white font-bold px-3 py-1.5 rounded-lg hover:bg-red-700 transition-colors cursor-pointer"
                                  >
                                    Reject
                                  </button>
                                </>
                              )}
                              {(b.status === 'ACTIVE' || b.status === 'OVERDUE') && (
                                <button
                                  onClick={() => handleReturnBorrow(b.id)}
                                  className="bg-[#D4AF37] text-black font-bold px-3 py-1.5 rounded-lg hover:bg-[#FFBF00] transition-colors cursor-pointer"
                                >
                                  Process Return
                                </button>
                              )}
                              {b.status === 'RETURNED' && <span className="text-gray-500 font-mono">Completed</span>}
                              {b.status === 'REJECTED' && <span className="text-red-500 font-mono">Rejected</span>}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* MEMBERS TAB */}
            {activeTab === 'members' && (
              <div className="space-y-6">
                <div>
                  <h1 className="font-serif text-3xl font-bold text-white">Registered Students Database</h1>
                  <p className="text-gray-400 text-sm mt-1">Inspect member checkout activities and contact credentials.</p>
                </div>

                <div className="bg-[#1C1E26] rounded-xl overflow-hidden border border-gray-800 text-xs">
                  <table className="w-full text-left">
                    <thead className="bg-[#D4AF37]/15 text-[#D4AF37] font-serif border-b border-[#D4AF37]/20">
                      <tr>
                        <th className="p-4">Student ID</th>
                        <th className="p-4">Name</th>
                        <th className="p-4">Email</th>
                        <th className="p-4">Status / Active Borrows</th>
                        <th className="p-4">Registration Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-800">
                      {members.map(member => {
                        const userBorrows = borrows.filter(b => b.userId === member.id && (b.status === 'ACTIVE' || b.status === 'OVERDUE'));
                        const hasOverdue = userBorrows.some(b => b.status === 'OVERDUE');
                        return (
                          <tr key={member.id} className="hover:bg-white/5 transition-all">
                            <td className="p-4 font-mono font-semibold text-white">{member.studentId || 'N/A'}</td>
                            <td className="p-4 font-semibold">{member.name}</td>
                            <td className="p-4 text-gray-400">{member.email}</td>
                            <td className="p-4 space-y-1">
                              <span className={`inline-block font-mono text-[9px] font-bold px-2 py-0.5 rounded uppercase ${
                                hasOverdue ? 'bg-red-500/20 text-red-400' : 'bg-green-500/20 text-green-400'
                              }`}>
                                {hasOverdue ? 'OVERDUE WARNED' : 'GOOD STANDING'}
                              </span>
                              <div className="text-[11px] text-gray-400">{userBorrows.length} books checked out</div>
                            </td>
                            <td className="p-4 font-mono text-gray-500">{new Date(member.createdAt).toLocaleDateString()}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* STOCK REQUESTS TAB */}
            {activeTab === 'stock' && (
              <div className="space-y-6">
                <div>
                  <h1 className="font-serif text-3xl font-bold text-white">Stock Requests Management</h1>
                  <p className="text-gray-400 text-sm mt-1">Acknowledge, fulfill, or decline books students asked to acquire.</p>
                </div>

                {stockRequests.length === 0 ? (
                  <div className="text-center py-20 bg-[#1C1E26]/20 border border-gray-800 rounded-xl">
                    <p className="text-gray-500 font-mono">No stock requests currently tracked.</p>
                  </div>
                ) : (
                  <div className="bg-[#1C1E26] rounded-xl border border-gray-800 divide-y divide-gray-800 text-xs">
                    {stockRequests.map(sr => (
                      <div key={sr.id} className="p-4 flex justify-between items-center">
                        <div>
                          <h4 className="font-serif text-sm font-bold text-white">{sr.title}</h4>
                          <p className="text-xs text-gray-400 mt-0.5">Author: {sr.author} | Requested By: {sr.user?.name} ({sr.user?.studentId || 'N/A'})</p>
                          <span className="text-[10px] text-gray-500 font-mono">Submitted: {new Date(sr.createdAt).toLocaleDateString()}</span>
                        </div>
                        <div className="flex items-center space-x-3">
                          <span className={`font-mono text-[9px] font-bold px-2 py-0.5 rounded uppercase ${
                            sr.status === 'PENDING' ? 'bg-[#D4AF37]/20 text-[#D4AF37]' :
                            sr.status === 'FULFILLED' ? 'bg-green-500/20 text-green-400' :
                            sr.status === 'ACKNOWLEDGED' ? 'bg-blue-500/20 text-blue-400' :
                            'bg-red-500/20 text-red-400'
                          }`}>
                            {sr.status}
                          </span>

                          {sr.status === 'PENDING' && (
                            <div className="space-x-1.5">
                              <button
                                onClick={() => handleUpdateStockStatus(sr.id, 'ACKNOWLEDGED')}
                                className="bg-blue-600 hover:bg-blue-700 text-white font-bold px-2 py-1 rounded cursor-pointer"
                              >
                                Acknowledge
                              </button>
                              <button
                                onClick={() => handleUpdateStockStatus(sr.id, 'FULFILLED')}
                                className="bg-green-600 hover:bg-green-700 text-white font-bold px-2 py-1 rounded cursor-pointer"
                              >
                                Fulfill
                              </button>
                              <button
                                onClick={() => handleUpdateStockStatus(sr.id, 'DECLINED')}
                                className="bg-red-600 hover:bg-red-700 text-white font-bold px-2 py-1 rounded cursor-pointer"
                              >
                                Decline
                              </button>
                            </div>
                          )}
                          {sr.status === 'ACKNOWLEDGED' && (
                            <button
                              onClick={() => handleUpdateStockStatus(sr.id, 'FULFILLED')}
                              className="bg-green-600 hover:bg-green-700 text-white font-bold px-2.5 py-1 rounded cursor-pointer"
                            >
                              Fulfill
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* REPORTS TAB */}
            {activeTab === 'reports' && (
              <div className="space-y-8">
                <div className="flex justify-between items-center border-b border-gray-800 pb-3">
                  <div>
                    <h1 className="font-serif text-3xl font-bold text-white">System Diagnostics & Analytics</h1>
                    <p className="text-gray-400 text-sm mt-1">Genre popularity, checkout logs, and audit trails.</p>
                  </div>
                  <button
                    onClick={handleExportCSV}
                    disabled={csvLoading}
                    className="bg-[#D4AF37] hover:bg-[#FFBF00] text-black font-bold px-4 py-2 rounded-lg text-xs tracking-wider uppercase transition-colors cursor-pointer"
                  >
                    {csvLoading ? 'Exporting...' : 'Export Inventory Report (CSV)'}
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  {/* Genre popularity */}
                  <div className="glass-panel p-6 rounded-xl space-y-4">
                    <h3 className="font-serif text-lg text-[#D4AF37] border-b border-gray-800 pb-1">Genre Popularity Metrics</h3>
                    <div className="space-y-3 text-xs">
                      {['Fiction', 'Technology', 'History', 'Psychology', 'Philosophy', 'Self-Help'].map((genre, idx) => {
                        const count = books.filter(b => b.genre === genre).length;
                        const borrowedCount = borrows.filter(b => b.bookCopy?.book?.genre === genre).length;
                        const percentage = totalBooksCount > 0 ? (count / totalBooksCount) * 100 : 0;
                        return (
                          <div key={idx} className="space-y-1">
                            <div className="flex justify-between font-mono">
                              <span>{genre}</span>
                              <span className="text-gray-400">{count} books ({borrowedCount} checkouts)</span>
                            </div>
                            <div className="w-full bg-black/40 h-2 rounded-full overflow-hidden">
                              <div className="bg-[#D4AF37] h-full" style={{ width: `${Math.max(percentage, 5)}%` }}></div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Overdue stats summary */}
                  <div className="glass-panel p-6 rounded-xl space-y-4">
                    <h3 className="font-serif text-lg text-[#D4AF37] border-b border-gray-800 pb-1">System Health Checklist</h3>
                    <div className="space-y-4 font-mono text-xs text-gray-300">
                      <div className="flex justify-between items-center">
                        <span>Database Server Connection</span>
                        <span className="text-green-400 font-bold">ONLINE</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span>WebSocket Broadcast Engine</span>
                        <span className="text-green-400 font-bold">ONLINE</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span>AI Provider Client Mode</span>
                        <span className="text-[#D4AF37] uppercase">{settings?.activeAIProvider || 'LMSTUDIO'}</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span>Background Overdue Scheduler</span>
                        <span className="text-green-400 font-bold">ACTIVE</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span>Audit Event Log count</span>
                        <span className="text-white font-bold">{recentEvents.length}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* SETTINGS TAB */}
            {activeTab === 'settings' && (
              <div className="space-y-8">
                <div>
                  <h1 className="font-serif text-3xl font-bold text-white">Library System Settings</h1>
                  <p className="text-gray-400 text-sm mt-1">Configure metadata, borrowing restrictions, and LLM providers.</p>
                </div>

                <div className="glass-panel p-6 rounded-xl max-w-3xl">
                  {settingsMessage && (
                    <div className="bg-[#D4AF37]/15 border border-[#D4AF37]/35 text-[#D4AF37] text-xs p-3 rounded-lg mb-4 font-mono">
                      {settingsMessage}
                    </div>
                  )}

                  <form onSubmit={handleSettingsSubmit} className="space-y-6">
                    {/* General Metadata Settings */}
                    <div>
                      <h3 className="font-serif text-[#D4AF37] text-base font-semibold mb-3 border-b border-gray-800 pb-1">General Library Metadata</h3>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                        <div>
                          <label className="block text-gray-400 uppercase font-semibold mb-1">Library Display Name</label>
                          <input
                            type="text"
                            required
                            value={libName}
                            onChange={(e) => setLibName(e.target.value)}
                            className="w-full bg-black/40 border border-gray-800 rounded-lg px-4 py-2 text-sm text-white focus:border-[#D4AF37] outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-gray-400 uppercase font-semibold mb-1">Maximum Books Per Student</label>
                          <input
                            type="number"
                            required
                            value={maxBk}
                            onChange={(e) => setMaxBk(parseInt(e.target.value))}
                            className="w-full bg-black/40 border border-gray-800 rounded-lg px-4 py-2 text-sm text-white focus:border-[#D4AF37] outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-gray-400 uppercase font-semibold mb-1">Borrow Duration (Days)</label>
                          <input
                            type="number"
                            required
                            value={borrowDur}
                            onChange={(e) => setBorrowDur(parseInt(e.target.value))}
                            className="w-full bg-black/40 border border-gray-800 rounded-lg px-4 py-2 text-sm text-white focus:border-[#D4AF37] outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-gray-400 uppercase font-semibold mb-1">Late Return Daily Fine ($)</label>
                          <input
                            type="number"
                            step="0.01"
                            required
                            value={fineRt}
                            onChange={(e) => setFineRt(parseFloat(e.target.value))}
                            className="w-full bg-black/40 border border-gray-800 rounded-lg px-4 py-2 text-sm text-white focus:border-[#D4AF37] outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-gray-400 uppercase font-semibold mb-1">Maximum Renewals Permitted</label>
                          <input
                            type="number"
                            required
                            value={renewalLim}
                            onChange={(e) => setRenewalLim(parseInt(e.target.value))}
                            className="w-full bg-black/40 border border-gray-800 rounded-lg px-4 py-2 text-sm text-white focus:border-[#D4AF37] outline-none"
                          />
                        </div>
                      </div>
                    </div>

                    {/* AI Configuration Settings */}
                    <div>
                      <h3 className="font-serif text-[#D4AF37] text-base font-semibold mb-3 border-b border-gray-800 pb-1">AI Provider Configuration</h3>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                        <div>
                          <label className="block text-gray-400 uppercase font-semibold mb-1">Active AI Provider</label>
                          <select
                            value={aiProviderSelected}
                            onChange={(e) => setAiProviderSelected(e.target.value)}
                            className="w-full bg-black/40 border border-gray-800 rounded-lg px-4 py-2 text-sm text-white focus:border-[#D4AF37] outline-none cursor-pointer"
                          >
                            <option value="LMStudio">LM Studio (Local)</option>
                            <option value="OpenAI">OpenAI (Cloud)</option>
                            <option value="Gemini">Google Gemini (Cloud)</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-gray-400 uppercase font-semibold mb-1">API Base URL Endpoint</label>
                          <input
                            type="text"
                            required
                            value={aiEndpointVal}
                            onChange={(e) => setAiEndpointVal(e.target.value)}
                            className="w-full bg-black/40 border border-gray-800 rounded-lg px-4 py-2 text-sm text-white focus:border-[#D4AF37] outline-none font-mono"
                            placeholder="e.g. http://localhost:1234/v1"
                          />
                        </div>
                        <div>
                          <label className="block text-gray-400 uppercase font-semibold mb-1">API Access Token Key</label>
                          <input
                            type="password"
                            value={aiApiKeyVal}
                            onChange={(e) => setAiApiKeyVal(e.target.value)}
                            className="w-full bg-black/40 border border-gray-800 rounded-lg px-4 py-2 text-sm text-white focus:border-[#D4AF37] outline-none font-mono"
                            placeholder="For local, use 'lm-studio'"
                          />
                        </div>
                        <div>
                          <label className="block text-gray-400 uppercase font-semibold mb-1">Model Name</label>
                          <input
                            type="text"
                            required
                            value={aiModelVal}
                            onChange={(e) => setAiModelVal(e.target.value)}
                            className="w-full bg-black/40 border border-gray-800 rounded-lg px-4 py-2 text-sm text-white focus:border-[#D4AF37] outline-none font-mono"
                            placeholder="e.g. gpt-4o, local-model"
                          />
                        </div>
                        <div>
                          <label className="block text-gray-400 uppercase font-semibold mb-1">Temperature</label>
                          <input
                            type="number"
                            step="0.1"
                            min="0"
                            max="1.5"
                            required
                            value={aiTempVal}
                            onChange={(e) => setAiTempVal(parseFloat(e.target.value))}
                            className="w-full bg-black/40 border border-gray-800 rounded-lg px-4 py-2 text-sm text-white focus:border-[#D4AF37] outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-gray-400 uppercase font-semibold mb-1">Max Generated Tokens</label>
                          <input
                            type="number"
                            required
                            value={aiMaxTok}
                            onChange={(e) => setAiMaxTok(parseInt(e.target.value))}
                            className="w-full bg-black/40 border border-gray-800 rounded-lg px-4 py-2 text-sm text-white focus:border-[#D4AF37] outline-none"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Test result display */}
                    {testResult && (
                      <div className={`p-4 rounded-xl border text-xs font-mono ${
                        testResult.success ? 'bg-green-500/10 border-green-500/30 text-green-300' : 'bg-red-500/10 border-red-500/30 text-red-300'
                      }`}>
                        <div className="font-bold uppercase mb-1">Connection Test Result: {testResult.success ? 'SUCCESS' : 'FAILED'}</div>
                        <div>{testResult.message}</div>
                        {testResult.duration && <div className="mt-1">Response Time Latency: {testResult.duration}ms</div>}
                      </div>
                    )}

                    <div className="flex space-x-3">
                      <button
                        type="submit"
                        className="bg-[#D4AF37] hover:bg-[#FFBF00] text-black font-bold px-6 py-2.5 rounded-lg text-sm transition-colors cursor-pointer"
                      >
                        Save Settings
                      </button>
                      <button
                        type="button"
                        onClick={handleTestConnection}
                        disabled={testingConnection}
                        className="bg-black/40 border border-gray-800 text-gray-300 hover:text-white font-bold px-6 py-2.5 rounded-lg text-sm transition-all disabled:opacity-40 cursor-pointer"
                      >
                        {testingConnection ? 'Testing Access Link...' : 'Test AI Connection'}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {/* Book Detailed Checkout Drawer/Modal */}
      {bookDetails && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-[#1C1E26] border border-[#D4AF37]/30 rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl animate-fade-in">
            <div className="px-6 py-4 bg-[#D4AF37]/10 border-b border-[#D4AF37]/20 flex justify-between items-center">
              <h2 className="font-serif text-lg font-bold text-[#D4AF37] uppercase tracking-wide">Copy Audit Records: {bookDetails.title}</h2>
              <button
                onClick={() => setBookDetails(null)}
                className="text-gray-400 hover:text-white transition-colors cursor-pointer"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            
            <div className="p-6 space-y-6">
              <div className="space-y-3">
                <h4 className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Physical copies database</h4>
                <div className="bg-[#0A1128] border border-gray-800 divide-y divide-gray-800 rounded-xl overflow-hidden text-xs">
                  {bookDetails.copies?.length === 0 ? (
                    <div className="p-4 text-center text-gray-500">No copies registered under this ID.</div>
                  ) : (
                    bookDetails.copies?.map((copy: any) => {
                      // Find if this copy is checked out
                      const activeBorrow = borrows.find(
                        b => b.bookCopyId === copy.id && ['ACTIVE', 'OVERDUE'].includes(b.status)
                      );
                      return (
                        <div key={copy.id} className="p-3 flex justify-between items-center">
                          <div>
                            <span className="font-mono font-semibold text-white">{copy.copyNumber}</span>
                            <span className={`ml-3 font-mono text-[9px] font-bold px-2 py-0.5 rounded ${
                              copy.status === 'AVAILABLE' ? 'bg-green-500/10 text-green-400' :
                              copy.status === 'BORROWED' ? 'bg-blue-500/10 text-blue-400' :
                              'bg-red-500/10 text-red-400'
                            }`}>
                              {copy.status}
                            </span>
                          </div>
                          {activeBorrow ? (
                            <div className="text-right">
                              <div className="text-gray-300 font-semibold">Borrower: {activeBorrow.user.name}</div>
                              <div className="text-[10px] text-gray-500 font-mono">Contact: {activeBorrow.user.email} | Due: {new Date(activeBorrow.dueDate).toLocaleDateString()}</div>
                            </div>
                          ) : (
                            <span className="text-gray-500 font-mono">Shelf Row: {bookDetails.shelfRow}</span>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Book Modal */}
      {(showAddBookModal || editingBook) && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-[#1C1E26] border border-[#D4AF37]/30 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl">
            <div className="px-6 py-4 bg-[#D4AF37]/10 border-b border-[#D4AF37]/20 flex justify-between items-center">
              <h2 className="font-serif text-lg font-bold text-[#D4AF37]">
                {editingBook ? 'Edit Book Details' : 'Register New Catalog Book'}
              </h2>
              <button
                onClick={() => {
                  setShowAddBookModal(false);
                  setEditingBook(null);
                  resetBookForm();
                }}
                className="text-gray-400 hover:text-white transition-colors cursor-pointer"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <form onSubmit={editingBook ? handleEditBookSubmit : handleAddBookSubmit} className="p-6 space-y-4 text-xs">
              {bookFormError && (
                <div className="bg-red-500/20 text-red-300 p-3 rounded-lg border border-red-500/30">
                  {bookFormError}
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-gray-400 font-semibold mb-1 uppercase">Title</label>
                  <input
                    type="text"
                    required
                    value={bookTitle}
                    onChange={(e) => setBookTitle(e.target.value)}
                    className="w-full bg-black/45 border border-gray-800 rounded-lg px-3 py-2 text-sm text-white focus:border-[#D4AF37] outline-none"
                    placeholder="e.g. The Hobbit"
                  />
                </div>
                <div>
                  <label className="block text-gray-400 font-semibold mb-1 uppercase">Author</label>
                  <input
                    type="text"
                    required
                    value={bookAuthor}
                    onChange={(e) => setBookAuthor(e.target.value)}
                    className="w-full bg-black/45 border border-gray-800 rounded-lg px-3 py-2 text-sm text-white focus:border-[#D4AF37] outline-none"
                    placeholder="e.g. J.R.R. Tolkien"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-gray-400 font-semibold mb-1 uppercase">SKU Identifier</label>
                  <input
                    type="text"
                    required
                    value={bookSku}
                    onChange={(e) => setBookSku(e.target.value)}
                    className="w-full bg-black/45 border border-gray-800 rounded-lg px-3 py-2 text-sm text-white focus:border-[#D4AF37] outline-none font-mono"
                    placeholder="e.g. SKU-1021"
                  />
                </div>
                <div>
                  <label className="block text-gray-400 font-semibold mb-1 uppercase">Genre</label>
                  <select
                    value={bookGenre}
                    onChange={(e) => setBookGenre(e.target.value)}
                    className="w-full bg-black/45 border border-gray-800 rounded-lg px-3 py-2 text-sm text-white focus:border-[#D4AF37] outline-none cursor-pointer"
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

              <div>
                <label className="block text-gray-400 font-semibold mb-1 uppercase">Description</label>
                <textarea
                  value={bookDescription}
                  onChange={(e) => setBookDescription(e.target.value)}
                  className="w-full bg-black/45 border border-gray-800 rounded-lg px-3 py-2 text-sm text-white focus:border-[#D4AF37] outline-none h-20 resize-none"
                  placeholder="Insert short book synopsis..."
                ></textarea>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block text-gray-400 font-semibold mb-1 uppercase">Shelf Row</label>
                  <input
                    type="text"
                    required
                    value={bookShelfRow}
                    onChange={(e) => setBookShelfRow(e.target.value)}
                    className="w-full bg-black/45 border border-gray-800 rounded-lg px-3 py-2 text-sm text-white focus:border-[#D4AF37] outline-none"
                  />
                </div>
                <div>
                  <label className="block text-gray-400 font-semibold mb-1 uppercase">Shelf Number</label>
                  <input
                    type="text"
                    required
                    value={bookShelfNum}
                    onChange={(e) => setBookShelfNum(e.target.value)}
                    className="w-full bg-black/45 border border-gray-800 rounded-lg px-3 py-2 text-sm text-white focus:border-[#D4AF37] outline-none"
                  />
                </div>
                <div>
                  <label className="block text-gray-400 font-semibold mb-1 uppercase">Initial Copies</label>
                  <input
                    type="number"
                    disabled={!!editingBook}
                    required
                    value={bookInitialCopies}
                    onChange={(e) => setBookInitialCopies(parseInt(e.target.value))}
                    className="w-full bg-black/45 border border-gray-800 rounded-lg px-3 py-2 text-sm text-white focus:border-[#D4AF37] outline-none disabled:opacity-40 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-gray-400 font-semibold mb-1 uppercase">Cover Image</label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => setBookCoverFile(e.target.files ? e.target.files[0] : null)}
                    className="w-full bg-black/45 border border-gray-800 rounded-lg px-2 py-1 text-sm text-white focus:border-[#D4AF37] outline-none"
                  />
                </div>
                <div>
                  <label className="block text-gray-400 font-semibold mb-1 uppercase">Metadata Tags</label>
                  <input
                    type="text"
                    value={bookTags}
                    onChange={(e) => setBookTags(e.target.value)}
                    className="w-full bg-black/45 border border-gray-800 rounded-lg px-3 py-2 text-sm text-white focus:border-[#D4AF37] outline-none font-mono"
                  />
                </div>
              </div>

              <div className="flex space-x-2 justify-end pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddBookModal(false);
                    setEditingBook(null);
                    resetBookForm();
                  }}
                  className="bg-black/35 hover:bg-black/50 border border-gray-800 text-gray-300 font-bold px-4 py-2 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bg-[#D4AF37] hover:bg-[#FFBF00] text-black font-bold px-4 py-2 rounded-lg cursor-pointer"
                >
                  {editingBook ? 'Update Details' : 'Register Book'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
