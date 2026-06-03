import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from './stores/authStore';
import { Login } from './pages/Login';
import { LibrarianDashboard } from './pages/Librarian/LibrarianDashboard';
import { Visualizer } from './pages/Librarian/Visualizer';
import { StudentDashboard } from './pages/Student/StudentDashboard';
import { Navbar } from './components/ui/Navbar';

const ProtectedRoute = ({ children, allowedRole }: { children: React.ReactNode, allowedRole?: string }) => {
  const { isAuthenticated, user } = useAuthStore();
  
  if (!isAuthenticated) return <Navigate to="/login" />;
  if (allowedRole && user?.role !== allowedRole) {
    return <Navigate to={user?.role === 'LIBRARIAN' ? '/librarian/dashboard' : '/student/dashboard'} />;
  }
  return (
    <div className="min-h-screen bg-[#0A1128] flex flex-col">
      <Navbar />
      <div className="flex-1">
        {children}
      </div>
    </div>
  );
};

const App = () => {
  const { checkAuth } = useAuthStore();

  useEffect(() => {
    checkAuth();
  }, []);

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        
        {/* Student Routes */}
        <Route path="/student/*" element={
          <ProtectedRoute allowedRole="STUDENT">
            <Routes>
              <Route path="dashboard" element={<StudentDashboard />} />
              <Route path="*" element={<Navigate to="dashboard" />} />
            </Routes>
          </ProtectedRoute>
        } />

        {/* Librarian Routes */}
        <Route path="/librarian/*" element={
          <ProtectedRoute allowedRole="LIBRARIAN">
            <Routes>
              <Route path="dashboard" element={<LibrarianDashboard />} />
              <Route path="visualizer" element={<Visualizer />} />
              <Route path="*" element={<Navigate to="dashboard" />} />
            </Routes>
          </ProtectedRoute>
        } />

        <Route path="/" element={<Navigate to="/login" />} />
      </Routes>
    </BrowserRouter>
  );
};

export default App;
