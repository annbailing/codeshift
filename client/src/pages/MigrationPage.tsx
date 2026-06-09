import { useState, useEffect } from 'react';
import axios from 'axios';

interface Project {
  id: string;
  name: string;
  status: string;
}

function MigrationPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState('');
  const [type, setType] = useState('js-to-ts');
  const [migrating, setMigrating] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchProjects();
  }, []);

  const fetchProjects = async () => {
    setLoading(true);
    try {
      const res = await axios.get('/api/projects');
      const list = res.data?.data;
      setProjects(Array.isArray(list) ? list.filter((p: Project) => p.status === 'ready') : []);
    } catch (error) {
      console.error('获取项目列表失败:', error);
      setError('获取项目列表失败，请检查后端服务是否启动');
    } finally {
      setLoading(false);
    }
  };

  const handleMigrate = async () => {
    if (!projectId) return;

    setMigrating(true);
    try {
      // 创建迁移任务
      const createRes = await axios.post('/api/migrate', { projectId, type });
      const migrationId = createRes.data.data.id;

      // 开始迁移
      await axios.post(`/api/migrate/${migrationId}/start`);

      // 获取报告
      const reportRes = await axios.get(`/api/migrate/${migrationId}/report`);
      setResult(reportRes.data.data);
    } catch (error: any) {
      console.error('迁移失败:', error);
      setResult({ error: error.response?.data?.error?.message || '迁移失败' });
    } finally {
      setMigrating(false);
    }
  };

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">代码迁移</h1>

      {/* 错误提示 */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6">
          <p className="text-red-600">{error}</p>
        </div>
      )}

      {/* 迁移表单 */}
      <div className="bg-white shadow rounded-lg p-6 mb-6">
        <h2 className="text-lg font-medium mb-4">开始迁移</h2>
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700">选择项目</label>
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm p-2"
            >
              <option value="">选择项目</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
            {projects.length === 0 && !loading && (
              <p className="mt-1 text-sm text-gray-500">请先在"项目列表"添加项目</p>
            )}
            {loading && (
              <p className="mt-1 text-sm text-gray-500">加载中...</p>
            )}
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">迁移类型</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm p-2"
            >
              <option value="js-to-ts">JavaScript → TypeScript（完整转换）</option>
              <option value="jsx-to-tsx">JSX → TSX（仅类型标注）</option>
              <option value="commonjs-to-esm">CommonJS → ES Modules</option>
              <option value="ai-assisted">AI辅助转换</option>
            </select>
          </div>
          <button
            onClick={handleMigrate}
            disabled={migrating || !projectId}
            className="bg-green-600 text-white px-4 py-2 rounded-md hover:bg-green-700 disabled:opacity-50"
          >
            {migrating ? '迁移中...' : '开始迁移'}
          </button>
        </div>
      </div>

      {/* 错误提示 */}
      {result?.error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6">
          <p className="text-red-600">{result.error}</p>
        </div>
      )}

      {/* 迁移结果 */}
      {result && !result.error && (
        <div className="bg-white shadow rounded-lg p-6">
          <h2 className="text-lg font-medium mb-4">迁移报告</h2>
          <div className="grid grid-cols-4 gap-4 mb-4">
            <div className="bg-gray-50 p-4 rounded text-center">
              <div className="text-sm text-gray-500">总计</div>
              <div className="text-2xl font-bold">{result.summary?.total ?? 0}</div>
            </div>
            <div className="bg-green-50 p-4 rounded text-center">
              <div className="text-sm text-green-600">成功</div>
              <div className="text-2xl font-bold text-green-600">{result.summary?.success ?? 0}</div>
            </div>
            <div className="bg-red-50 p-4 rounded text-center">
              <div className="text-sm text-red-600">失败</div>
              <div className="text-2xl font-bold text-red-600">{result.summary?.failed ?? 0}</div>
            </div>
            <div className="bg-yellow-50 p-4 rounded text-center">
              <div className="text-sm text-yellow-600">跳过</div>
              <div className="text-2xl font-bold text-yellow-600">{result.summary?.skipped ?? 0}</div>
            </div>
          </div>

          {/* 转换统计 */}
          {Array.isArray(result.results) && result.results.length > 0 && (
            <div className="bg-blue-50 p-4 rounded mb-4">
              <h3 className="font-medium mb-2">转换统计</h3>
              <div className="grid grid-cols-4 gap-4 text-sm">
                <div>
                  <span className="text-gray-500">函数转换：</span>
                  <span className="font-medium">{result.results.reduce((sum: number, r: any) => sum + (r.stats?.functionsConverted || 0), 0)}</span>
                </div>
                <div>
                  <span className="text-gray-500">变量类型化：</span>
                  <span className="font-medium">{result.results.reduce((sum: number, r: any) => sum + (r.stats?.variablesTyped || 0), 0)}</span>
                </div>
                <div>
                  <span className="text-gray-500">接口生成：</span>
                  <span className="font-medium">{result.results.reduce((sum: number, r: any) => sum + (r.stats?.interfacesGenerated || 0), 0)}</span>
                </div>
                <div>
                  <span className="text-gray-500">导入转换：</span>
                  <span className="font-medium">{result.results.reduce((sum: number, r: any) => sum + (r.stats?.importsConverted || 0), 0)}</span>
                </div>
              </div>
            </div>
          )}

          {/* 文件列表 */}
          <div className="mt-4">
            <h3 className="font-medium mb-2">文件迁移详情</h3>
            <div className="max-h-96 overflow-y-auto">
              {Array.isArray(result.results) && result.results.map((r: any, i: number) => (
                <div
                  key={i}
                  className={`p-3 border-b ${
                    r.status === 'success'
                      ? 'bg-green-50'
                      : r.status === 'failed'
                      ? 'bg-red-50'
                      : 'bg-gray-50'
                  }`}
                >
                  <div className="flex justify-between items-center">
                    <span className="font-mono text-sm">{r.filePath}</span>
                    <span className={`px-2 py-1 text-xs rounded ${
                      r.status === 'success'
                        ? 'bg-green-200 text-green-800'
                        : r.status === 'failed'
                        ? 'bg-red-200 text-red-800'
                        : 'bg-gray-200 text-gray-800'
                    }`}>
                      {r.status === 'success' ? '成功' : r.status === 'failed' ? '失败' : '跳过'}
                    </span>
                  </div>
                  {r.errors && r.errors.length > 0 && (
                    <div className="mt-2 text-sm text-red-600">
                      {r.errors.join(', ')}
                    </div>
                  )}
                  {r.changes && r.changes.length > 0 && (
                    <div className="mt-2 text-sm text-blue-600">
                      {r.changes.map((c: any, ci: number) => (
                        <div key={ci}>• {c.description}</div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default MigrationPage;
