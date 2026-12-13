import React from 'react';
import {
  Menu,
  Calendar,
  ShieldCheck,
  Download,
  RefreshCw,
  Layers,
  FileSpreadsheet,
  ExternalLink,
  Zap,
  Check,
  Loader2,
  CloudCheck,
  PanelLeftClose,
  PanelLeftOpen,
  Database,
  LogOut,
  User,
} from 'lucide-react';
import { LinkedSheetConfig } from '../utils/googleSheetsService';
import type { AuthUser } from '../utils/sqlApiClient';

interface HeaderProps {
  onToggleSidebar: () => void;
  isSidebarCollapsed?: boolean;
  onRefresh?: () => void;
  onExport?: () => void;
  onOpenGoogleSheetsSync?: () => void;
  onOpenSqlModal?: () => void;
  sqlConnected?: boolean;
  linkedSheet?: LinkedSheetConfig | null;
  syncStatus?: 'idle' | 'syncing' | 'synced' | 'error';
  lastAutoSyncTime?: string | null;
  isGoogleSignedIn?: boolean;
  filteredCount: number;
  totalCount: number;
  activeTab: string;
  fiscalPeriodLabel?: string;
  authUser?: AuthUser | null;
  onSignOut?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  onToggleSidebar,
  isSidebarCollapsed = false,
  onRefresh,
  onExport,
  onOpenGoogleSheetsSync,
  onOpenSqlModal,
  sqlConnected = false,
  linkedSheet,
  syncStatus = 'idle',
  lastAutoSyncTime,
  isGoogleSignedIn = false,
  filteredCount,
  totalCount,
  activeTab,
  fiscalPeriodLabel = 'FY 2026 · Q3',
  authUser,
  onSignOut,
}) => {
  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-xs">
      <div className="px-3 sm:px-4 lg:px-6">
        <div className="flex items-center justify-between h-10">
          {/* Left: Sidebar Toggle Button + Breadcrumbs */}
          <div className="flex items-center gap-2 shrink-0 min-w-0">
            <button
              type="button"
              onClick={onToggleSidebar}
              className="p-1 px-1.5 text-slate-700 hover:text-[#0b1b3d] hover:bg-slate-100 rounded-sm border border-slate-300 transition-colors cursor-pointer flex items-center gap-1.5 shadow-2xs whitespace-nowrap shrink-0"
              aria-label={isSidebarCollapsed ? 'Show Sidebar' : 'Hide Sidebar'}
              title={isSidebarCollapsed ? 'Show Sidebar' : 'Hide Sidebar'}
            >
              {isSidebarCollapsed ? (
                <PanelLeftOpen className="w-4 h-4 text-[#1e3a8a]" />
              ) : (
                <PanelLeftClose className="w-4 h-4 text-slate-600" />
              )}
              <span className="text-[11px] font-semibold text-slate-700 hidden sm:inline whitespace-nowrap">
                {isSidebarCollapsed ? 'Show Sidebar' : 'Hide Sidebar'}
              </span>
            </button>

            {/* Breadcrumb Trail */}
            <div className="flex items-center gap-1.5 text-xs pl-1.5 border-l border-slate-200 whitespace-nowrap min-w-0">
              <span className="font-semibold text-slate-500 uppercase tracking-wide hidden 2xl:inline">
                Mainetti Operations
              </span>
              <span className="text-slate-300 hidden 2xl:inline">/</span>
              <span className="font-bold text-[#0b1b3d] font-mono uppercase tracking-tight truncate max-w-[180px]">
                {activeTab}
              </span>
            </div>
          </div>

          {/* Right: Operational Date Stamp & Quick Stats */}
          <div className="flex items-center gap-1.5 shrink-0 ml-auto">
            <div className="hidden 2xl:flex items-center gap-1.5 text-xs text-slate-500 bg-slate-50 border border-slate-200 px-2 py-1 rounded-sm whitespace-nowrap shrink-0">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              <span className="font-mono text-[11px] text-slate-700">
                {fiscalPeriodLabel}
              </span>
            </div>

            <div className="flex items-center gap-1.5 px-2 py-1 bg-slate-100 border border-slate-200 text-[11px] font-mono text-slate-700 rounded-sm whitespace-nowrap shrink-0">
              <span className="w-2 h-2 rounded-full bg-emerald-600" />
              <span>
                <strong>{filteredCount}</strong>/{totalCount} <span className="hidden xl:inline">Records</span>
              </span>
            </div>

            {/* SQL Server Express Local Database Button */}
            {onOpenSqlModal && (
              <button
                type="button"
                onClick={onOpenSqlModal}
                className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-sm transition-all cursor-pointer shadow-2xs border ${
                  sqlConnected
                    ? 'text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border-emerald-400'
                    : 'text-slate-700 bg-white hover:bg-slate-100 border-slate-300'
                }`}
                title={
                  sqlConnected
                    ? 'Connected to local SQL Server Express'
                    : 'SQL Server Express Connection & Setup Guide'
                }
              >
                <Database className={`w-3.5 h-3.5 ${sqlConnected ? 'text-emerald-700' : 'text-[#0b1b3d]'}`} />
                <span className="hidden sm:inline font-mono text-[11px]">
                  {sqlConnected ? 'SQL Connected' : 'SQL Server'}
                </span>
              </button>
            )}

            {/* Real-time Google Sheet Auto-Save Status / Button */}
            {onOpenGoogleSheetsSync && (
              <button
                type="button"
                onClick={onOpenGoogleSheetsSync}
                className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-sm transition-all cursor-pointer shadow-2xs ${
                  syncStatus === 'syncing'
                    ? 'text-blue-900 bg-blue-100 border border-blue-400 animate-pulse'
                    : linkedSheet
                    ? 'text-emerald-900 bg-emerald-100/90 hover:bg-emerald-200 border border-emerald-400'
                    : isGoogleSignedIn
                    ? 'text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-300'
                    : 'text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300'
                }`}
                title={
                  syncStatus === 'syncing'
                    ? 'Auto-saving data to Google Sheet...'
                    : linkedSheet
                    ? `Auto-Saved to: ${linkedSheet.title} (Auto-sync active)`
                    : 'Save & Auto-Sync to Google Sheets'
                }
              >
                {syncStatus === 'syncing' ? (
                  <Loader2 className="w-3.5 h-3.5 text-blue-700 animate-spin" />
                ) : linkedSheet ? (
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                ) : (
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                )}

                <span className="hidden sm:inline font-mono text-[11px]">
                  {syncStatus === 'syncing'
                    ? 'Auto-Saving to Sheet...'
                    : linkedSheet
                    ? lastAutoSyncTime
                      ? `Auto-Saved (${lastAutoSyncTime})`
                      : 'Auto-Saved to Sheet'
                    : 'Auto-Sync Google Sheet'}
                </span>

                {linkedSheet && syncStatus !== 'syncing' && (
                  <span className="w-2 h-2 rounded-full bg-emerald-600" />
                )}
              </button>
            )}

            {onExport && (
              <button
                type="button"
                onClick={onExport}
                className="hidden md:flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 hover:text-[#0b1b3d] bg-white border border-slate-300 hover:bg-slate-50 rounded-sm transition-colors cursor-pointer"
                title="Export current view to CSV"
              >
                <Download className="w-3.5 h-3.5 text-slate-500" />
                <span>CSV</span>
              </button>
            )}

            {onRefresh && (
              <button
                type="button"
                onClick={onRefresh}
                className="flex items-center gap-1.5 px-2 py-1 text-xs font-medium text-slate-700 hover:text-[#0b1b3d] bg-white border border-slate-300 hover:bg-slate-50 rounded-sm transition-colors cursor-pointer whitespace-nowrap shrink-0"
                title="Reload latest data from Local / SQL Database"
              >
                <RefreshCw className="w-3.5 h-3.5 text-slate-600" />
                <span className="hidden lg:inline font-mono text-[11px]">Sync</span>
              </button>
            )}

            {authUser && (
              <div className="flex items-center gap-1.5 pl-1.5 border-l border-slate-200 shrink-0">
                <div
                  className="hidden sm:flex items-center gap-1.5 px-2 py-1 bg-slate-50 border border-slate-200 rounded-sm text-[11px] text-slate-700 whitespace-nowrap shrink-0"
                  title={`Signed in as ${authUser.username} (${authUser.role})`}
                >
                  <User className="w-3.5 h-3.5 text-[#0b1b3d]" />
                  <span className="font-semibold text-slate-800 max-w-[110px] truncate">
                    {authUser.displayName}
                  </span>
                </div>
                {onSignOut && (
                  <button
                    type="button"
                    onClick={onSignOut}
                    aria-label="Sign Out"
                    title="Sign Out"
                    className="flex items-center gap-1 px-2 py-1 text-xs font-semibold text-slate-700 hover:text-red-800 bg-white hover:bg-red-50 border border-slate-300 hover:border-red-300 rounded-sm transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span className="hidden md:inline text-[11px]">Sign Out</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};

