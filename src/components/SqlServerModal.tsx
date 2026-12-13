import React, { useState } from 'react';
import {
  Database,
  X,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  UploadCloud,
  Download,
  Copy,
  Check,
  Terminal,
} from 'lucide-react';
import type { SqlHealthStatus } from '../utils/sqlApiClient';

interface SqlServerModalProps {
  isOpen: boolean;
  onClose: () => void;
  sqlHealth: SqlHealthStatus | null;
  localPiCount: number;
  onRetryConnect: () => Promise<SqlHealthStatus | null>;
  onPushLocalToSql: () => Promise<boolean>;
  onPullFromSql: () => Promise<boolean>;
}

const ENV_SAMPLE = `MSSQL_SERVER=localhost\\SQLEXPRESS
MSSQL_DATABASE=mainetti_tc_db
MSSQL_USER=sa
MSSQL_PASSWORD=YOUR_SQL_PASSWORD
MSSQL_TRUST_SERVER_CERTIFICATE=true
MSSQL_ENCRYPT=false`;

export const SqlServerModal: React.FC<SqlServerModalProps> = ({
  isOpen,
  onClose,
  sqlHealth,
  localPiCount,
  onRetryConnect,
  onPushLocalToSql,
  onPullFromSql,
}) => {
  const [isBusy, setIsBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; isError?: boolean } | null>(null);
  const [copiedEnv, setCopiedEnv] = useState(false);

  if (!isOpen) return null;

  const isConnected = Boolean(sqlHealth?.connected);

  const handleTest = async () => {
    setIsBusy(true);
    setFeedback(null);
    const res = await onRetryConnect();
    setIsBusy(false);
    if (res?.connected) {
      setFeedback({ text: `Connected to ${res.database} on ${res.server}! Tables verified.` });
    } else {
      setFeedback({
        text: res?.message || 'Could not connect to SQL Server Express. Check .env and SQL service.',
        isError: true,
      });
    }
  };

  const handlePush = async () => {
    setIsBusy(true);
    setFeedback(null);
    const ok = await onPushLocalToSql();
    setIsBusy(false);
    setFeedback(
      ok
        ? { text: `Successfully synced ${localPiCount} PI records to SQL Server Express!` }
        : { text: 'Failed to push data. Make sure SQL Server Express is connected.', isError: true }
    );
  };

  const handlePull = async () => {
    setIsBusy(true);
    setFeedback(null);
    const ok = await onPullFromSql();
    setIsBusy(false);
    setFeedback(
      ok
        ? { text: 'Latest records loaded from SQL Server Express!' }
        : { text: 'No records found or SQL Server Express is not connected.', isError: true }
    );
  };

  const handleCopyEnv = () => {
    navigator.clipboard.writeText(ENV_SAMPLE);
    setCopiedEnv(true);
    setTimeout(() => setCopiedEnv(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-2xs flex items-center justify-center p-3 animate-in fade-in duration-150">
      <div className="bg-white rounded-md border border-slate-300 shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="bg-[#0b1b3d] text-white px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Database className="w-5 h-5 text-amber-300" />
            <div>
              <h2 className="text-sm font-bold tracking-wide">
                SQL Server Express Local Database Connection
              </h2>
              <p className="text-[11px] text-blue-200">
                Connects via server-side Express API using parameterized T-SQL queries
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-300 hover:text-white p-1 rounded-xs hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 overflow-y-auto space-y-4 text-xs">
          {/* Connection Status Card */}
          <div
            className={`p-3 rounded-sm border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              isConnected
                ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                : 'bg-amber-50 border-amber-300 text-amber-950'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {isConnected ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              )}
              <div>
                <div className="font-bold text-xs">
                  {isConnected
                    ? 'Connected to SQL Server Express'
                    : sqlHealth?.configured
                    ? 'SQL Server Express Unreachable (Using Browser Fallback)'
                    : 'Local SQL Server Express Not Configured (Using Browser Fallback)'}
                </div>
                <div className="text-[11px] opacity-85 mt-0.5 font-mono">
                  {sqlHealth?.server
                    ? `Server: ${sqlHealth.server}${sqlHealth.instanceName ? `\\${sqlHealth.instanceName}` : ''} | DB: ${sqlHealth.database || '-'}`
                    : sqlHealth?.message || 'Configure .env on your local computer to activate SQL Server.'}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleTest}
              disabled={isBusy}
              className="px-3 py-1.5 bg-[#0b1b3d] hover:bg-[#162d59] text-white font-semibold rounded-xs transition-colors cursor-pointer flex items-center gap-1.5 shrink-0 disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isBusy ? 'animate-spin' : ''}`} />
              <span>Test & Init Tables</span>
            </button>
          </div>

          {feedback && (
            <div
              className={`px-3 py-2 rounded-xs border text-xs font-medium ${
                feedback.isError
                  ? 'bg-red-50 border-red-300 text-red-800'
                  : 'bg-emerald-50 border-emerald-300 text-emerald-800'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {/* Sync Actions when connected */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handlePush}
              disabled={!isConnected || isBusy || localPiCount === 0}
              className="p-2.5 border border-slate-300 hover:border-blue-500 hover:bg-blue-50/50 rounded-sm text-left transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2.5"
            >
              <UploadCloud className="w-4 h-4 text-blue-700 shrink-0" />
              <div>
                <div className="font-bold text-slate-800">Push Local Data to SQL</div>
                <div className="text-[11px] text-slate-500">
                  Save current {localPiCount} PI records into SQL Server Express
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={handlePull}
              disabled={!isConnected || isBusy}
              className="p-2.5 border border-slate-300 hover:border-emerald-500 hover:bg-emerald-50/50 rounded-sm text-left transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2.5"
            >
              <Download className="w-4 h-4 text-emerald-700 shrink-0" />
              <div>
                <div className="font-bold text-slate-800">Pull Data from SQL Server</div>
                <div className="text-[11px] text-slate-500">
                  Refresh app view from dbo.proforma_invoices
                </div>
              </div>
            </button>
          </div>

          {/* Local Computer Setup Instructions */}
          <div className="bg-slate-50 border border-slate-200 rounded-sm p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 font-bold text-[#0b1b3d] text-xs uppercase tracking-wide">
                <Terminal className="w-4 h-4 text-blue-700" />
                <span>Local PC Setup Guide (SQL Server Express)</span>
              </div>
              <button
                type="button"
                onClick={handleCopyEnv}
                className="flex items-center gap-1 px-2 py-0.5 bg-white border border-slate-300 hover:bg-slate-100 rounded-xs text-[11px] font-semibold text-slate-700 cursor-pointer"
              >
                {copiedEnv ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                <span>{copiedEnv ? 'Copied .env' : 'Copy .env template'}</span>
              </button>
            </div>

            <ol className="list-decimal pl-4 space-y-1.5 text-slate-700 text-[11px] leading-relaxed">
              <li>
                Install <strong>Node.js (v20+)</strong> and <strong>SQL Server Express</strong> (+ SSMS) on your Windows PC.
              </li>
              <li>
                Open <strong>SQL Server Configuration Manager</strong> → Enable <strong>TCP/IP</strong> under SQL Server Network Configuration, and make sure <strong>SQL Server Browser</strong> service is running (Automatic).
              </li>
              <li>
                In <strong>SSMS</strong>, enable <strong>SQL Server and Windows Authentication mode</strong>. You do <strong>NOT</strong> need to run any SQL queries — the app automatically creates <code className="bg-slate-200 px-1 rounded">mainetti_tc_db</code>, all tables, and any new columns when started.
              </li>
              <li>
                Create a <code className="bg-slate-200 px-1 rounded">.env</code> file in the project root folder with these settings:
                <pre className="mt-1.5 bg-slate-900 text-emerald-300 p-2 rounded-xs font-mono text-[11px] overflow-x-auto">
                  {ENV_SAMPLE}
                </pre>
              </li>
              <li>
                In VS Code terminal run <code className="bg-slate-200 px-1 rounded font-mono">npm install</code> then{' '}
                <code className="bg-slate-200 px-1 rounded font-mono">npm run dev</code> and open{' '}
                <code className="bg-slate-200 px-1 rounded font-mono">http://localhost:3000</code>. Connection keep-alive & auto-reconnect stay active automatically!
              </li>
            </ol>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 bg-slate-100 border-t border-slate-200 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 bg-white hover:bg-slate-200 text-slate-800 border border-slate-300 rounded-xs text-xs font-semibold cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
