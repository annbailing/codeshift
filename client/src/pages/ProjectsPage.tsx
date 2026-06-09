import { useState, useEffect } from 'react';
import axios from 'axios';

interface Project {
  id: string;
  name: string;
  repoUrl: string;
  type: string;
  status: string;
  createdAt: string;
}

function ProjectsPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [name, setName] = useState('');
  const [repoUrl, setRepoUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [inputType, setInputType] = useState<'github' | 'local'>('local');
  const [error, setError] = useState('');

  useEffect(() => {
    fetchProjects();
  }, []);

  const fetchProjects = async () => {
    try {
      const res = await axios.get('/api/projects');
      const list = res.data?.data;
      setProjects(Array.isArray(list) ? list : []);
    } catch (error) {
      console.error('获取项目列表失败:', error);
      setError('获取项目列表失败，请检查后端服务是否启动');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !repoUrl) return;

    setLoading(true);
    setError('');
    try {
      await axios.post('/api/projects', { name, repoUrl });
      setName('');
      setRepoUrl('');
      fetchProjects();
    } catch (error: any) {
      console.error('创建项目失败:', error);
      setError(error.response?.data?.error?.message || '创建项目失败');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('确定删除该项目？')) return;
    if (deleting) return; // 防止重复点击
    setDeleting(id);
    try {
      await axios.delete(`/api/projects/${id}`);
      fetchProjects();
    } catch (error) {
      console.error('删除项目失败:', error);
    } finally {
      setDeleting(null);
    }
  };

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">项目列表</h1>

      {/* 错误提示 */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6">
          <p className="text-red-600">{error}</p>
        </div>
      )}

      {/* 创建项目表单 */}
      <div className="bg-white shadow rounded-lg p-6 mb-6">
        <h2 className="text-lg font-medium mb-4">添加新项目</h2>
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700">项目名称</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm p-2"
              placeholder="my-project"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">项目来源</label>
            <div className="flex space-x-4 mb-2">
              <label className="flex items-center">
                <input
                  type="radio"
                  value="local"
                  checked={inputType === 'local'}
                  onChange={(e) => setInputType(e.target.value as 'local')}
                  className="mr-2"
                />
                本地目录
              </label>
              <label className="flex items-center">
                <input
                  type="radio"
                  value="github"
                  checked={inputType === 'github'}
                  onChange={(e) => setInputType(e.target.value as 'github')}
                  className="mr-2"
                />
                GitHub仓库
              </label>
            </div>
            <input
              type="text"
              value={repoUrl}
              onChange={(e) => setRepoUrl(e.target.value)}
              className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm p-2"
              placeholder={inputType === 'local' ? 'D:\\trae-work\\mistake-hunter' : 'https://github.com/user/repo'}
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 disabled:opacity-50"
          >
            {loading ? '添加中...' : '添加项目'}
          </button>
        </form>
      </div>

      {/* 项目列表 */}
      <div className="bg-white shadow rounded-lg">
        {projects.length === 0 ? (
          <div className="p-6 text-center text-gray-500">暂无项目</div>
        ) : (
          <ul className="divide-y divide-gray-200">
            {projects.map((project) => (
              <li key={project.id} className="p-4 flex justify-between items-center">
                <div>
                  <h3 className="font-medium">{project.name}</h3>
                  <p className="text-sm text-gray-500 truncate max-w-md">{project.repoUrl}</p>
                  <div className="flex space-x-2 mt-1">
                    <span className={`px-2 py-1 text-xs rounded-full ${
                      project.status === 'ready'
                        ? 'bg-green-100 text-green-800'
                        : project.status === 'cloning'
                        ? 'bg-yellow-100 text-yellow-800'
                        : project.status === 'error'
                        ? 'bg-red-100 text-red-800'
                        : 'bg-gray-100 text-gray-800'
                    }`}>
                      {project.status === 'ready' ? '就绪' : project.status === 'cloning' ? '克隆中' : project.status === 'error' ? '错误' : '待处理'}
                    </span>
                    <span className="px-2 py-1 text-xs rounded-full bg-blue-100 text-blue-800">
                      {project.repoUrl.startsWith('http') ? 'GitHub' : '本地'}
                    </span>
                  </div>
                </div>
                <button
                  onClick={() => handleDelete(project.id)}
                  disabled={deleting === project.id}
                  className="text-red-600 hover:text-red-800 disabled:opacity-50"
                >
                  {deleting === project.id ? '删除中...' : '删除'}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export default ProjectsPage;
