import React, { useState } from 'react';
import {
  Layers,
  LayoutDashboard,
  UploadCloud,
  BarChart3,
  Table,
  FolderClock,
  Timer,
  Download,
  RefreshCw,
  PanelLeftClose,
  FileText,
  FileSpreadsheet,
  FileCheck2,
  Scale,
  Headphones,
  Settings,
  Users,
  ClipboardList,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';
import type { UploadedFileInfo } from '../types/tc';
import type { AuthUser } from '../utils/sqlApiClient';
import { PROTECTED_NAV_TABS } from '../utils/appSettings';
import { canUserAccessTab } from '../utils/userPermissions';

interface SidebarProps {
  activeTab: string;
  onSelectTab: (tab: string) => void;
  filteredCount: number;
  totalCount: number;
  overdueCount: number;
  pendingCount: number;
  declarationCount?: number;
  csFollowUpCount?: number;
  activeFileInfo: UploadedFileInfo | null;
  onRefresh?: () => void;
  onExport?: () => void;
  isOpenMobile?: boolean;
  onCloseMobile?: () => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  hiddenNavTabs?: string[];
  authUser?: AuthUser | null;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  filteredCount,
  totalCount,
  overdueCount,
  pendingCount,
  declarationCount = 0,
  csFollowUpCount = 0,
  activeFileInfo,
  onRefresh,
  onExport,
  isOpenMobile = false,
  onCloseMobile,
  isCollapsed = false,
  onToggleCollapse,
  hiddenNavTabs = [],
  authUser,
}) => {
  const [isSampleGroupCollapsed, setIsSampleGroupCollapsed] = useState<boolean>(() => {
    if (typeof localStorage === 'undefined') return false;
    try {
      return localStorage.getItem('MAINETTI_SAMPLE_MENU_COLLAPSED_V1') === '1';
    } catch {
      return false;
    }
  });

  const handleToggleSampleGroup = () => {
    setIsSampleGroupCollapsed((prev) => {
      const next = !prev;
      if (typeof localStorage !== 'undefined') {
        try {
          localStorage.setItem('MAINETTI_SAMPLE_MENU_COLLAPSED_V1', next ? '1' : '0');
        } catch {
          // ignore storage errors
        }
      }
      return next;
    });
  };

  const navItems = [
    {
      id: 'Dashboard',
      label: 'Dashboard',
      icon: LayoutDashboard,
      badge: null,
    },
    {
      id: 'TC Master',
      label: 'TC Master',
      icon: Table,
      badge: `${totalCount}`,
      badgeColor: 'bg-blue-500/20 text-blue-300 border-blue-500/30 font-semibold',
    },
    {
      id: 'Commercial Follow-up',
      label: 'Commercial Follow-up',
      icon: FolderClock,
      badge: null,
    },
    {
      id: 'CS Team Follow-up',
      label: 'CS Team Follow-up',
      icon: Headphones,
      badge: csFollowUpCount > 0 ? `${csFollowUpCount}` : null,
      badgeColor: 'bg-amber-500/25 text-amber-300 border-amber-500/40 font-bold',
    },
    {
      id: 'TC Lead Time',
      label: 'TC Lead Time',
      icon: Timer,
      badge: null,
    },
    {
      id: 'Executive Summary',
      label: 'Executive Summary',
      icon: BarChart3,
      badge: null,
    },
    {
      id: 'Declaration',
      label: 'Declaration (90 / 180 Days)',
      icon: FileCheck2,
      badge: declarationCount > 0 ? `${declarationCount}` : 'Letter',
      badgeColor: declarationCount > 0
        ? 'bg-amber-500/25 text-amber-300 border-amber-500/40 font-bold'
        : 'bg-blue-500/20 text-blue-300 border-blue-500/30 font-semibold',
    },
    {
      id: 'Document',
      label: 'Document',
      icon: FileText,
      badge: 'PDF',
      badgeColor: 'bg-blue-500/20 text-blue-300 border-blue-500/30 font-semibold',
    },
    {
      id: 'Excel Upload',
      label: 'Excel Import / Upload',
      icon: UploadCloud,
      badge: activeFileInfo ? 'Active File' : 'Import',
      badgeColor: activeFileInfo
        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30 font-semibold'
        : 'bg-blue-500/20 text-blue-300 border-blue-500/30',
    },
    {
      id: 'Commercial Doc Reader',
      label: 'Commercial Doc Reader',
      icon: FileSpreadsheet,
      badge: '5 Sheets',
      badgeColor: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30 font-semibold',
    },
    {
      id: 'Mass Balance',
      label: 'Mass Balance',
      icon: Scale,
      badge: 'New',
      badgeColor: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30 font-semibold',
    },
    {
      id: 'App Setting',
      label: 'App Setting',
      icon: Settings,
      badge: null,
    },
  ];

  const visibleNavItems = navItems.filter((item) => {
    const isHiddenBySettings = !PROTECTED_NAV_TABS.has(item.id) && hiddenNavTabs.includes(item.id);
    if (isHiddenBySettings) return false;
    if (authUser && !canUserAccessTab(authUser, item.id)) return false;
    return true;
  });

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpenMobile && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 bg-slate-900/60 z-40 lg:hidden backdrop-blur-xs"
        />
      )}

      {/* Sidebar Main Container */}
      <aside
        style={{
          backgroundColor: 'var(--app-sidebar-bg)',
          color: 'var(--app-sidebar-text)',
          borderColor: 'var(--app-sidebar-border)',
        }}
        className={`fixed lg:static top-0 bottom-0 left-0 z-50 flex flex-col border-r transition-all duration-300 ease-in-out shrink-0 overflow-hidden ${
          isOpenMobile ? 'translate-x-0 w-64' : '-translate-x-full lg:translate-x-0'
        } ${
          isCollapsed
            ? 'lg:w-0 lg:opacity-0 lg:pointer-events-none lg:border-r-0'
            : 'lg:w-64 lg:opacity-100'
        }`}
      >
        <div className="w-64 flex flex-col h-full shrink-0">
          {/* Brand Header */}
          <div
            style={{
              backgroundColor: 'var(--app-sidebar-header)',
              borderColor: 'var(--app-sidebar-border)',
            }}
            className="p-3.5 border-b"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  style={{
                    backgroundColor: 'var(--app-primary)',
                    color: 'var(--app-primary-fg)',
                  }}
                  className="p-1.5 rounded-sm border border-white/20 flex items-center justify-center shadow-inner shrink-0"
                >
                  <Layers className="w-5 h-5" />
                </div>
                <div className="flex flex-col min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      style={{ color: 'var(--app-sidebar-active-fg)' }}
                      className="text-base font-black tracking-widest font-mono uppercase"
                    >
                      MAINETTI
                    </span>
                    <span
                      style={{ color: 'var(--app-accent)' }}
                      className="font-bold text-xs"
                    >
                      ●
                    </span>
                  </div>
                  <span
                    style={{ color: 'var(--app-sidebar-muted)' }}
                    className="text-[11px] font-semibold uppercase tracking-tight truncate"
                  >
                    TC Management Console
                  </span>
                </div>
              </div>

              {/* Hide / Collapse Sidebar Button */}
              <button
                type="button"
                onClick={() => {
                  if (isOpenMobile && onCloseMobile) {
                    onCloseMobile();
                  } else if (onToggleCollapse) {
                    onToggleCollapse();
                  }
                }}
                style={{ color: 'var(--app-sidebar-muted)' }}
                className="p-1.5 hover:bg-white/10 rounded-sm transition-colors cursor-pointer ml-1 shrink-0"
                title="Hide Sidebar"
                aria-label="Hide Sidebar"
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Navigation Options List */}
          <div className="flex-1 overflow-y-auto py-2 px-2 space-y-1">
            <div
              style={{ color: 'var(--app-sidebar-muted)' }}
              className="px-3 pb-1 text-[10px] font-bold font-mono uppercase tracking-wider"
            >
              Main Operations
            </div>

            {visibleNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectTab(item.id);
                    if (onCloseMobile) onCloseMobile();
                  }}
                  style={
                    isActive
                      ? {
                          backgroundColor: 'var(--app-sidebar-active-bg)',
                          color: 'var(--app-sidebar-active-fg)',
                          borderLeftColor: 'var(--app-accent)',
                        }
                      : {
                          color: 'var(--app-sidebar-text)',
                        }
                  }
                  className={`w-full flex items-center justify-between px-3 py-2 text-xs font-medium rounded-sm transition-all cursor-pointer ${
                    isActive
                      ? 'font-semibold border-l-4 shadow-xs'
                      : 'hover:bg-white/10'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      style={{
                        color: isActive ? 'var(--app-sidebar-active-fg)' : 'var(--app-sidebar-muted)',
                      }}
                      className="w-4 h-4 shrink-0"
                    />
                    <span className="truncate">{item.label}</span>
                  </div>
                </button>
              );
            })}

            {/* Sample Delivery Menu Group */}
            {(() => {
              const sampleItems = [
                { id: 'Sample Customers', label: 'Customers', icon: Users },
                { id: 'Sample Invoice', label: 'Sample Invoice', icon: FileText },
                { id: 'Sample Register', label: 'Register', icon: ClipboardList },
              ].filter((item) => {
                if (hiddenNavTabs.includes(item.id)) return false;
                if (authUser && !canUserAccessTab(authUser, item.id)) return false;
                return true;
              });

              if (sampleItems.length === 0) return null;

              return (
                <div className="pt-3 mt-2 border-t space-y-1" style={{ borderColor: 'var(--app-sidebar-border)' }}>
                  <button
                    type="button"
                    onClick={handleToggleSampleGroup}
                    aria-expanded={!isSampleGroupCollapsed}
                    style={{ color: 'var(--app-sidebar-muted)' }}
                    className="w-full flex items-center justify-between px-3 py-1 text-[10px] font-bold font-mono uppercase tracking-wider hover:text-white rounded-sm hover:bg-white/5 transition-colors cursor-pointer"
                    title={isSampleGroupCollapsed ? 'Show Sample Delivery menu' : 'Hide Sample Delivery menu'}
                  >
                    <span>Sample Delivery</span>
                    {isSampleGroupCollapsed ? (
                      <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                    )}
                  </button>
                  {!isSampleGroupCollapsed &&
                    sampleItems.map((item) => {
                      const Icon = item.icon;
                      const isActive = activeTab === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            onSelectTab(item.id);
                            if (onCloseMobile) onCloseMobile();
                          }}
                          style={
                            isActive
                              ? {
                                  backgroundColor: 'var(--app-sidebar-active-bg)',
                                  color: 'var(--app-sidebar-active-fg)',
                                  borderLeftColor: 'var(--app-accent)',
                                }
                              : {
                                  color: 'var(--app-sidebar-text)',
                                }
                          }
                          className={`w-full flex items-center justify-between px-3 py-2 text-xs font-medium rounded-sm transition-all cursor-pointer ${
                            isActive ? 'font-semibold border-l-4 shadow-xs' : 'hover:bg-white/10'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Icon
                              style={{
                                color: isActive ? 'var(--app-sidebar-active-fg)' : 'var(--app-sidebar-muted)',
                              }}
                              className="w-4 h-4 shrink-0"
                            />
                            <span className="truncate">{item.label}</span>
                          </div>
                        </button>
                      );
                    })}
                </div>
              );
            })()}
          </div>

          {/* Bottom System Status & Actions */}
          <div
            style={{
              backgroundColor: 'var(--app-sidebar-header)',
              borderColor: 'var(--app-sidebar-border)',
            }}
            className="p-3 border-t space-y-2"
          >
            {/* Live System Indicator */}
            <div
              style={{
                backgroundColor: 'var(--app-sidebar-bg)',
                borderColor: 'var(--app-sidebar-border)',
                color: 'var(--app-sidebar-text)',
              }}
              className="flex items-center justify-between px-2.5 py-1.5 border text-[11px] font-mono rounded-sm"
            >
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span style={{ color: 'var(--app-sidebar-active-fg)' }} className="font-semibold">
                  LIVE SYSTEM
                </span>
              </div>
              <span style={{ color: 'var(--app-sidebar-muted)' }}>
                {filteredCount}/{totalCount} PIs
              </span>
            </div>

            {/* Action Buttons */}
            <div className="grid grid-cols-2 gap-1.5">
              {onExport && (
                <button
                  type="button"
                  onClick={onExport}
                  style={{
                    backgroundColor: 'var(--app-sidebar-btn-bg)',
                    borderColor: 'var(--app-sidebar-btn-border)',
                    color: 'var(--app-sidebar-active-fg)',
                  }}
                  className="flex items-center justify-center gap-1 px-2 py-1.5 text-xs font-medium hover:opacity-90 border rounded-sm transition-opacity cursor-pointer"
                  title="Export report to CSV"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>
              )}

              {onRefresh && (
                <button
                  type="button"
                  onClick={onRefresh}
                  style={{
                    backgroundColor: 'var(--app-sidebar-btn-bg)',
                    borderColor: 'var(--app-sidebar-btn-border)',
                    color: 'var(--app-sidebar-active-fg)',
                  }}
                  className="flex items-center justify-center gap-1 px-2 py-1.5 text-xs font-medium hover:opacity-90 border rounded-sm transition-opacity cursor-pointer"
                  title="Sync and refresh data"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Refresh</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </aside>
    </>
  );
};
