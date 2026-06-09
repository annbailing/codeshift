import { BrowserRouter as Router, Routes, Route, Link, useLocation } from 'react-router-dom';
import ProjectsPage from './pages/ProjectsPage';
import AnalysisPage from './pages/AnalysisPage';
import MigrationPage from './pages/MigrationPage';

function NavLink({ to, children }: { to: string; children: React.ReactNode }) {
  const location = useLocation();
  const isActive = location.pathname === to;

  return (
    <Link
      to={to}
      className={`inline-flex items-center px-1 pt-1 text-sm font-medium ${
        isActive ? 'text-blue-600 border-b-2 border-blue-600' : 'text-gray-500 hover:text-gray-700'
      }`}
    >
      {children}
    </Link>
  );
}

function App() {
  return (
    <Router>
      <div className="min-h-screen bg-gray-50">
        {/* 导航栏 */}
        <nav className="bg-white shadow-sm">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex justify-between h-16">
              <div className="flex">
                <Link to="/" className="flex items-center">
                  <span className="text-xl font-bold text-blue-600">CodeShift</span>
                  <span className="ml-2 text-gray-500">AI代码迁移助手</span>
                </Link>
                <div className="ml-10 flex space-x-8">
                  <NavLink to="/">项目列表</NavLink>
                  <NavLink to="/analysis">代码分析</NavLink>
                  <NavLink to="/migration">迁移任务</NavLink>
                </div>
              </div>
            </div>
          </div>
        </nav>

        {/* 主内容 */}
        <main className="max-w-7xl mx-auto py-6 sm:px-6 lg:px-8">
          <Routes>
            <Route path="/" element={<ProjectsPage />} />
            <Route path="/analysis" element={<AnalysisPage />} />
            <Route path="/migration" element={<MigrationPage />} />
            <Route path="*" element={
              <div className="text-center py-20">
                <h2 className="text-2xl font-bold text-gray-700 mb-2">404</h2>
                <p className="text-gray-500">页面不存在</p>
                <Link to="/" className="mt-4 inline-block text-blue-600 hover:underline">返回首页</Link>
              </div>
            } />
          </Routes>
        </main>
      </div>
    </Router>
  );
}

export default App;
