import { useState, useEffect } from 'react';
import axios from 'axios';

interface Project {
  id: string;
  name: string;
  status: string;
}

function AnalysisPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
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

  const handleAnalyze = async () => {
    if (!projectId) return;

    setAnalyzing(true);
    try {
      const res = await axios.post('/api/analyze', { projectId });
      setResult(res.data.data);
    } catch (error: any) {
      console.error('分析失败:', error);
      setResult({ error: error.response?.data?.error?.message || '分析失败，请检查项目是否已就绪' });
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">代码分析</h1>

      {/* 错误提示 */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6">
          <p className="text-red-600">{error}</p>
        </div>
      )}

      {/* 分析表单 */}
      <div className="bg-white shadow rounded-lg p-6 mb-6">
        <h2 className="text-lg font-medium mb-4">分析项目</h2>
        <div className="flex space-x-4">
          <select
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            className="flex-1 border border-gray-300 rounded-md shadow-sm p-2"
          >
            <option value="">选择项目</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
          <button
            onClick={handleAnalyze}
            disabled={analyzing || !projectId}
            className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 disabled:opacity-50"
          >
            {analyzing ? '分析中...' : '开始分析'}
          </button>
        </div>
        {projects.length === 0 && !loading && (
          <p className="mt-2 text-sm text-gray-500">请先在"项目列表"添加项目</p>
        )}
        {loading && (
          <p className="mt-2 text-sm text-gray-500">加载中...</p>
        )}
      </div>

      {/* 错误提示 */}
      {result?.error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6">
          <p className="text-red-600">{result.error}</p>
        </div>
      )}

      {/* 分析结果 */}
      {result && !result.error && (
        <div className="bg-white shadow rounded-lg p-6">
          <h2 className="text-lg font-medium mb-4">分析结果</h2>
          <div className="grid grid-cols-2 gap-4 mb-4">
            <div className="bg-gray-50 p-4 rounded">
              <div className="text-sm text-gray-500">文件总数</div>
              <div className="text-2xl font-bold">{result.totalFiles}</div>
            </div>
            <div className="bg-gray-50 p-4 rounded">
              <div className="text-sm text-gray-500">JS文件</div>
              <div className="text-2xl font-bold text-orange-600">{result.jsFiles}</div>
            </div>
            <div className="bg-gray-50 p-4 rounded">
              <div className="text-sm text-gray-500">TS文件</div>
              <div className="text-2xl font-bold text-blue-600">{result.tsFiles}</div>
            </div>
            <div className="bg-gray-50 p-4 rounded">
              <div className="text-sm text-gray-500">迁移难度</div>
              <div className={`text-2xl font-bold ${
                result.difficulty === 'none'
                  ? 'text-gray-400'
                  : result.difficulty === 'easy'
                  ? 'text-green-600'
                  : result.difficulty === 'medium'
                  ? 'text-yellow-600'
                  : 'text-red-600'
              }`}>
                {result.difficulty === 'none' ? '无需迁移' : result.difficulty === 'easy' ? '简单' : result.difficulty === 'medium' ? '中等' : '困难'}
              </div>
            </div>
          </div>
          {result.aiSummary && (
            <div className="bg-blue-50 p-4 rounded">
              <h3 className="font-medium mb-2">AI分析摘要</h3>
              <p className="text-gray-700">{result.aiSummary}</p>
            </div>
          )}
          {result.suggestions?.length > 0 && (
            <div className="bg-green-50 p-4 rounded mt-4">
              <h3 className="font-medium mb-2">迁移建议</h3>
              <ul className="list-disc list-inside text-gray-700 space-y-1">
                {result.suggestions.map((s: string, i: number) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </div>
          )}
          {result.risks?.length > 0 && (
            <div className="bg-yellow-50 p-4 rounded mt-4">
              <h3 className="font-medium mb-2">风险评估</h3>
              <ul className="list-disc list-inside text-gray-700 space-y-1">
                {result.risks.map((r: string, i: number) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </div>
          )}
          {result.estimatedTime && (
            <div className="bg-purple-50 p-4 rounded mt-4">
              <h3 className="font-medium mb-2">预计耗时</h3>
              <p className="text-gray-700">{result.estimatedTime}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default AnalysisPage;
