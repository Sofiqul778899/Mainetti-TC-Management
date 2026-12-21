import React, { useState, useMemo, useEffect, useRef } from 'react';
import { PIData, FilterState, TCStatus, UploadedFileInfo, computeAutomatedTcStatus, isCancelledStatus, isCancelledOrder, isCancelledPi } from './types/tc';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { FilterBar } from './components/FilterBar';
import { KpiCardGrid } from './components/KpiCardGrid';
import { StatusOverviewChart } from './components/StatusOverviewChart';
import { MonthlyCostTrendChart } from './components/MonthlyCostTrendChart';
import { OrderDeliverySnapshot } from './components/OrderDeliverySnapshot';
import { PendingAttentionTable } from './components/PendingAttentionTable';
import { PiDetailDrawer } from './components/PiDetailDrawer';
import { TcSummaryPageView } from './components/TcSummaryPageView';
import { DocumentsView } from './components/DocumentsView';
import { CommercialFollowUpView } from './components/CommercialFollowUpView';
import { CsFollowUpView } from './components/CsFollowUpView';
import { TcLeadTimeView } from './components/TcLeadTimeView';
import { ExcelUploadView } from './components/ExcelUploadView';
import { CommercialDocReaderView } from './components/CommercialDocReaderView';
import { DeclarationView } from './components/DeclarationView';
import { MassBalancePage } from './components/MassBalancePage';
import { AppSettingsView } from './components/AppSettingsView';
import { SampleCustomersView } from './components/SampleCustomersView';
import { SampleInvoiceView } from './components/SampleInvoiceView';
import { SampleInvoicePrintView } from './components/SampleInvoicePrintView';
import { SampleRegisterView } from './components/SampleRegisterView';
import { LoginView } from './components/LoginView';
import { SqlServerModal } from './components/SqlServerModal';
import {
  loadFromPersistentStorage,
  saveToPersistentStorage,
  clearPersistentStorage,
} from './utils/excelParser';
import {
  SqlHealthStatus,
  AuthUser,
  AuthStatusInfo,
  fetchAuthStatus,
  verifySessionApi,
  setApiAuthToken,
  getApiAuthToken,
  logoutSessionApi,
  fetchSqlHealth,
  initSqlConnection,
  fetchPisFromSql,
  replaceAllPisInSql,
  replaceAllPisInSqlDetailed,
  updateSinglePiInSql,
  batchUpdatePisInSql,
  clearPisInSql,
  fetchAppSettingsFromSql,
  saveAppSettingsToSql,
  fetchTableLayoutsFromServer,
  saveTableLayoutToServer,
  saveAllTableLayoutsToServer,
  resetTableLayoutsOnServer,
} from './utils/sqlApiClient';
import {
  AppControlSettings,
  loadAppSettings,
  saveAppSettings,
  resetAppSettings,
  resolveInitialTab,
  normalizeAppSettings,
} from './utils/appSettings';
import {
  DEFAULT_TABLE_COLUMN_ORDERS,
  GlobalTableLayouts,
  TableColumnLayout,
  TableLayoutKey,
  clearGlobalTableLayouts,
  loadGlobalTableLayouts,
  normalizeTableLayout,
  resolveTableLayout,
  saveGlobalTableLayouts,
} from './utils/tableColumnLayouts';
import {
  AppAppearanceSettings,
  applyAppearanceToDocument,
} from './utils/themeEngine';
import {
  loadAuthSession,
  saveAuthSession,
  clearAuthSession,
} from './utils/authSessionStorage';
import {
  APP_TITLE_SUFFIX,
  getDocumentTitleForTab,
  getPathForTab,
  getTabFromPathname,
  normalizeRoutePathname,
} from './utils/appRoutes';
import {
  canUserAccessTab,
  canUserWriteTab,
} from './utils/userPermissions';
import { UploadCloud, FileSpreadsheet, PlusCircle } from 'lucide-react';

export default function App() {
  // Initialize state with persistent storage if available (strictly excluding cancelled PIs)
  const [piList, setPiList] = useState<PIData[]>(() => {
    const saved = loadFromPersistentStorage();
    if (saved.data && saved.data.length > 0) {
      return saved.data
        .filter((item) => !isCancelledOrder(item) && !isCancelledPi(item.piNumber))
        .map((item) => ({
          ...item,
          invoiceNumber: item.invoiceNumber || '',
          contactPerson: item.contactPerson || 'System',
          tcStatus: computeAutomatedTcStatus(item),
        }));
    }
    return [];
  });

  const [activeFileInfo, setActiveFileInfo] = useState<UploadedFileInfo | null>(() => {
    const saved = loadFromPersistentStorage();
    return saved.fileInfo;
  });

  // Self-healing effect: immediately clean persistent storage if any cancelled PIs linger
  useEffect(() => {
    const saved = loadFromPersistentStorage();
    if (saved.data && saved.data.length > 0) {
      const purged = saved.data.filter((item) => !isCancelledOrder(item) && !isCancelledPi(item.piNumber));
      if (purged.length !== saved.data.length) {
        saveToPersistentStorage(purged, saved.fileInfo);
        setPiList(purged);
      }
    }
  }, []);

  const [appSettings, setAppSettings] = useState<AppControlSettings>(() => loadAppSettings());
  const [previewAppearance, setPreviewAppearance] = useState<AppAppearanceSettings | null>(null);
  const activeAppearance = previewAppearance ?? appSettings.appearance;

  useEffect(() => {
    applyAppearanceToDocument(activeAppearance);
  }, [activeAppearance]);

  const [selectedPi, setSelectedPi] = useState<PIData | null>(null);
  const [selectedSampleInvoiceId, setSelectedSampleInvoiceId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const routeTab = getTabFromPathname(window.location.pathname);
      if (routeTab) return routeTab;
    }
    const saved = loadFromPersistentStorage();
    const initialSettings = loadAppSettings();
    return resolveInitialTab(initialSettings, Boolean(saved.data && saved.data.length > 0));
  });
  const hasSyncedInitialRouteRef = useRef(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState<boolean>(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    return localStorage.getItem('mainetti_sidebar_collapsed') === 'true';
  });

  const handleToggleSidebar = () => {
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setIsMobileSidebarOpen((prev) => !prev);
    } else {
      setIsSidebarCollapsed((prev) => {
        const next = !prev;
        localStorage.setItem('mainetti_sidebar_collapsed', String(next));
        return next;
      });
    }
  };

  const [authUser, setAuthUser] = useState<AuthUser | null>(() => {
    const session = loadAuthSession();
    if (session) {
      setApiAuthToken(session.token);
      return session.user;
    }
    return null;
  });
  const [authStatus, setAuthStatus] = useState<AuthStatusInfo | null>(null);
  const [sqlHealth, setSqlHealth] = useState<SqlHealthStatus | null>(null);
  const [isSqlModalOpen, setIsSqlModalOpen] = useState<boolean>(false);
  const [tableLayouts, setTableLayouts] = useState<GlobalTableLayouts>(() => loadGlobalTableLayouts());
  const isAdmin = authUser?.role === 'Admin';

  // Public bootstrap check: authentication setup status + SQL Express health
  useEffect(() => {
    let cancelled = false;
    async function checkBootstrapStatus() {
      const [status, health] = await Promise.all([
        fetchAuthStatus(),
        fetchSqlHealth(),
      ]);
      if (cancelled) return;
      if (status) setAuthStatus(status);
      if (health) setSqlHealth(health);
    }
    checkBootstrapStatus();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleAuthenticated = ({ token, user }: { token: string; user: AuthUser }) => {
    setApiAuthToken(token);
    setAuthUser(user);
    saveAuthSession(token, user);
    setAuthStatus((prev) =>
      prev
        ? { ...prev, initialized: true, userCount: Math.max(1, prev.userCount) }
        : {
            initialized: true,
            envConfigured: false,
            userCount: 1,
            storageMode: sqlHealth?.connected ? 'sql' : 'memory',
          }
    );
  };

  const handleSignOut = async () => {
    await logoutSessionApi();
    setAuthUser(null);
    setSelectedPi(null);
    clearAuthSession();
    const refreshedStatus = await fetchAuthStatus();
    if (refreshedStatus) setAuthStatus(refreshedStatus);
  };

  // Protected synchronization: SQL Server Express (runs only after user signs in)
  useEffect(() => {
    if (!authUser) return;
    const currentUser = authUser;
    let cancelled = false;

    async function initLocalDatabaseSync() {
      // Verify the in-memory/cached Bearer token is still valid on the backend
      const sessionCheck = await verifySessionApi();
      if (cancelled) return;
      if (!sessionCheck.ok && sessionCheck.status === 401) {
        setApiAuthToken(null);
        setAuthUser(null);
        clearAuthSession();
        const refreshedStatus = await fetchAuthStatus();
        if (!cancelled && refreshedStatus) setAuthStatus(refreshedStatus);
        return;
      }
      if (sessionCheck.ok && sessionCheck.user) {
        const activeToken = getApiAuthToken();
        setAuthUser(sessionCheck.user);
        if (activeToken) {
          saveAuthSession(activeToken, sessionCheck.user);
        }
      }

      const remoteLayouts = await fetchTableLayoutsFromServer();
      if (cancelled) return;
      if (remoteLayouts) {
        if (Object.keys(remoteLayouts).length > 0) {
          setTableLayouts(remoteLayouts);
          saveGlobalTableLayouts(remoteLayouts);
        } else if (currentUser.role === 'Admin') {
          const localLayouts = loadGlobalTableLayouts();
          if (Object.keys(localLayouts).length > 0) {
            const pushed = await saveAllTableLayoutsToServer(localLayouts);
            if (!cancelled && pushed.ok && pushed.layouts) {
              setTableLayouts(pushed.layouts);
              saveGlobalTableLayouts(pushed.layouts);
            }
          }
        } else {
          setTableLayouts({});
          clearGlobalTableLayouts();
        }
      }

      const health = await fetchSqlHealth();
      if (cancelled || !health) return;
      setSqlHealth(health);
      if (health.connected) {
        const remoteSettings = await fetchAppSettingsFromSql();
        if (cancelled) return;
        if (remoteSettings) {
          const synced = saveAppSettings(normalizeAppSettings(remoteSettings));
          setAppSettings(synced);
        } else {
          await saveAppSettingsToSql(
            loadAppSettings() as unknown as Record<string, unknown>
          );
        }

        const sqlRes = await fetchPisFromSql();
        if (cancelled) return;
        if (sqlRes && sqlRes.ok) {
          if (sqlRes.data.length > 0) {
            const cleanedSql = sqlRes.data
              .filter((item) => !isCancelledOrder(item) && !isCancelledPi(item.piNumber))
              .map((item) => ({
                ...item,
                invoiceNumber: item.invoiceNumber || '',
                contactPerson: item.contactPerson || 'System',
                tcStatus: computeAutomatedTcStatus(item),
              }));
            setPiList(cleanedSql);
            if (sqlRes.fileInfo) setActiveFileInfo(sqlRes.fileInfo);
            saveToPersistentStorage(cleanedSql, sqlRes.fileInfo);
            if (
              cleanedSql.length > 0 &&
              loadAppSettings().defaultStartupTab === 'Auto' &&
              getTabFromPathname(window.location.pathname) === null
            ) {
              setActiveTab('Dashboard');
            }
            return;
          } else {
            // First-run auto-migration: if SQL Server is empty and browser has saved PIs, push them
            const localSaved = loadFromPersistentStorage();
            if (localSaved.data && localSaved.data.length > 0) {
              await replaceAllPisInSql(localSaved.data, localSaved.fileInfo);
            }
          }
        }
      }
    }

    initLocalDatabaseSync();
    return () => {
      cancelled = true;
    };
  }, [authUser?.id]);

  // Keep global table layouts synchronized across Admin & Users on tab switch / focus
  useEffect(() => {
    if (!authUser) return;
    let cancelled = false;
    const syncLayouts = async () => {
      const remoteLayouts = await fetchTableLayoutsFromServer();
      if (!cancelled && remoteLayouts) {
        setTableLayouts(remoteLayouts);
        saveGlobalTableLayouts(remoteLayouts);
      }
    };
    syncLayouts();
    window.addEventListener('focus', syncLayouts);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', syncLayouts);
    };
  }, [authUser?.id, activeTab]);

  const handleUpdateTableLayout = async (tableKey: TableLayoutKey, nextLayout: TableColumnLayout) => {
    if (!isAdmin) return;
    const normalized = normalizeTableLayout(nextLayout, DEFAULT_TABLE_COLUMN_ORDERS[tableKey]);
    setTableLayouts((prev) => {
      const updated = { ...prev, [tableKey]: normalized };
      saveGlobalTableLayouts(updated);
      return updated;
    });
    const res = await saveTableLayoutToServer(tableKey, normalized);
    if (res.ok && res.layouts) {
      setTableLayouts(res.layouts);
      saveGlobalTableLayouts(res.layouts);
    }
  };

  const handleResetTableLayout = async (tableKey: TableLayoutKey) => {
    if (!isAdmin) return;
    await handleUpdateTableLayout(tableKey, {
      order: [...DEFAULT_TABLE_COLUMN_ORDERS[tableKey]],
      hidden: [],
    });
  };

  const handleResetAllTableLayouts = async () => {
    if (!isAdmin) return;
    setTableLayouts({});
    clearGlobalTableLayouts();
    await resetTableLayoutsOnServer();
  };

  // Keep SQL connection state synchronized automatically based on configured interval
  useEffect(() => {
    const checkSqlHealthLive = async () => {
      const health = await fetchSqlHealth();
      if (health) {
        setSqlHealth(health);
      }
    };

    const intervalMs =
      appSettings.sqlPollIntervalSeconds > 0
        ? appSettings.sqlPollIntervalSeconds * 1000
        : 0;
    const healthInterval = intervalMs > 0 ? setInterval(checkSqlHealthLive, intervalMs) : null;
    window.addEventListener('focus', checkSqlHealthLive);
    window.addEventListener('online', checkSqlHealthLive);

    return () => {
      if (healthInterval) clearInterval(healthInterval);
      window.removeEventListener('focus', checkSqlHealthLive);
      window.removeEventListener('online', checkSqlHealthLive);
    };
  }, [appSettings.sqlPollIntervalSeconds]);

  // Real-time synchronization listener: Update UI automatically whenever persistent storage updates
  useEffect(() => {
    const handleStorageChange = () => {
      const saved = loadFromPersistentStorage();
      if (saved.data) {
        setPiList(
          saved.data
            .filter((item) => !isCancelledOrder(item) && !isCancelledPi(item.piNumber))
            .map((item) => ({
              ...item,
              invoiceNumber: item.invoiceNumber || '',
              contactPerson: item.contactPerson || 'System',
              tcStatus: computeAutomatedTcStatus(item),
            }))
        );
        setActiveFileInfo(saved.fileInfo);
      }
    };

    window.addEventListener('storage', handleStorageChange);
    window.addEventListener('pi_data_updated', handleStorageChange);

    return () => {
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('pi_data_updated', handleStorageChange);
    };
  }, []);

  // Background Google Sheet auto-sync is turned off.

  // Filters State
  const [filters, setFilters] = useState<FilterState>({
    dateRange: 'all',
    customer: 'All Customers',
    buyer: 'All Buyers',
    tcStatus: 'All Statuses',
    deliveryStatus: 'All Delivery Statuses',
    searchQuery: '',
  });

  const handleFilterChange = (newFilters: Partial<FilterState>) => {
    setFilters((prev) => ({ ...prev, ...newFilters }));
  };

  const handleResetFilters = () => {
    setFilters({
      dateRange: 'all',
      customer: 'All Customers',
      buyer: 'All Buyers',
      tcStatus: 'All Statuses',
      deliveryStatus: 'All Delivery Statuses',
      searchQuery: '',
    });
  };

  const isReadOnly = authUser ? !canUserWriteTab(authUser, activeTab) : false;

  useEffect(() => {
    if (authUser && !canUserAccessTab(authUser, activeTab)) {
      const firstAllowed = authUser.permissions?.allowedTabs?.find((t) => canUserAccessTab(authUser, t));
      setActiveTab(firstAllowed || 'Dashboard');
    }
  }, [authUser, activeTab]);

  // Keep browser URL bar and tab title synchronized with the active page
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!authUser) {
      document.title = `Sign In — ${APP_TITLE_SUFFIX}`;
      return;
    }

    const targetPath = getPathForTab(activeTab);
    const currentPath = normalizeRoutePathname(window.location.pathname);
    document.title = getDocumentTitleForTab(activeTab);

    if (currentPath !== targetPath) {
      if (!hasSyncedInitialRouteRef.current || currentPath === '/') {
        window.history.replaceState({ tab: activeTab }, '', targetPath);
      } else {
        window.history.pushState({ tab: activeTab }, '', targetPath);
      }
    }
    hasSyncedInitialRouteRef.current = true;
  }, [authUser, activeTab]);

  // Support browser Back / Forward navigation across pages
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      const routeTab = getTabFromPathname(window.location.pathname);
      if (routeTab) {
        setActiveTab(routeTab);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  // Handle Excel file import with merged database records and await SQL Server commit
  const handleDataImported = async (
    mergedData: PIData[],
    fileInfo: UploadedFileInfo | null
  ): Promise<{
    sqlConfigured: boolean;
    sqlConnected: boolean;
    sqlSynced: boolean;
    sqlError?: string;
    savedCount?: number;
  }> => {
    if (isReadOnly) {
      alert('Your account has Read-Only permissions. Data import is restricted.');
      return {
        sqlConfigured: Boolean(sqlHealth?.configured),
        sqlConnected: Boolean(sqlHealth?.connected),
        sqlSynced: false,
        sqlError: 'Your account has Read-Only permissions. Data import is restricted.',
      };
    }

    setPiList(mergedData);
    setActiveFileInfo(fileInfo);
    saveToPersistentStorage(mergedData, fileInfo);
    // Reset filters so all data is visible
    handleResetFilters();

    let liveHealth = sqlHealth;
    if (!liveHealth?.connected) {
      const checked = await fetchSqlHealth();
      if (checked) {
        liveHealth = checked;
        setSqlHealth(checked);
      }
    }

    if (liveHealth?.connected) {
      const sqlResult = await replaceAllPisInSqlDetailed(mergedData, fileInfo);
      if (!sqlResult.ok) {
        return {
          sqlConfigured: Boolean(liveHealth.configured),
          sqlConnected: true,
          sqlSynced: false,
          sqlError: sqlResult.error || 'Failed to update SQL Server.',
        };
      }
      return {
        sqlConfigured: Boolean(liveHealth.configured),
        sqlConnected: true,
        sqlSynced: true,
        savedCount: sqlResult.count ?? mergedData.length,
      };
    }

    return {
      sqlConfigured: Boolean(liveHealth?.configured),
      sqlConnected: false,
      sqlSynced: false,
      sqlError: liveHealth?.configured
        ? liveHealth.message || 'SQL Server Express is currently unreachable.'
        : undefined,
    };
  };

  // Clear all data
  const handleClearAllData = async () => {
    if (isReadOnly) {
      alert('Your account has Read-Only permissions. Clearing data is restricted.');
      return;
    }
    clearPersistentStorage();
    let liveHealth = sqlHealth;
    if (!liveHealth?.connected) {
      const checked = await fetchSqlHealth();
      if (checked) {
        liveHealth = checked;
        setSqlHealth(checked);
      }
    }
    if (liveHealth?.connected) {
      await clearPisInSql();
    }
    setPiList([]);
    setActiveFileInfo(null);
    handleResetFilters();
  };

  // Dynamic lists from current active dataset
  const availableCustomers = useMemo(() => {
    const set = new Set<string>();
    piList.forEach((p) => {
      if (p.customer) set.add(p.customer);
    });
    return ['All Customers', ...Array.from(set).sort()];
  }, [piList]);

  const availableBuyers = useMemo(() => {
    const set = new Set<string>();
    piList.forEach((p) => {
      if (p.buyer) set.add(p.buyer);
    });
    return ['All Buyers', ...Array.from(set).sort()];
  }, [piList]);

  // Filtered dataset
  const filteredData = useMemo(() => {
    return piList.filter((item) => {
      // Exclude Cancelled orders from TC List
      if (
        isCancelledOrder(item) ||
        isCancelledPi(item.piNumber) ||
        isCancelledStatus(item.orderStatus) ||
        isCancelledStatus(item.deliveryStatus) ||
        isCancelledStatus(item.tcStatus)
      ) {
        return false;
      }

      // Filter tab context
      if (activeTab === 'Audit Pipeline') {
        if (item.tcStatus !== 'Pending' && item.tcStatus !== 'Under Review') return false;
      } else if (activeTab === 'Compliance') {
        if (item.tcStatus !== 'Overdue') return false;
      }

      // Date filter
      if (filters.dateRange === '30days' && item.piAgeDays > 30) return false;
      if (filters.dateRange === '60days' && item.piAgeDays > 60) return false;
      if (filters.dateRange === '90days' && item.piAgeDays > 90) return false;
      if (filters.dateRange === 'aug2026' && !item.orderDate.startsWith('2026-08')) return false;
      if (filters.dateRange === 'sep2026' && !item.orderDate.startsWith('2026-09')) return false;

      // Customer filter
      if (
        filters.customer !== 'All Customers' &&
        item.customer !== filters.customer
      ) {
        return false;
      }

      // Buyer filter
      if (filters.buyer !== 'All Buyers' && item.buyer !== filters.buyer) {
        return false;
      }

      // TC Status filter
      if (filters.tcStatus !== 'All Statuses') {
        const computed = computeAutomatedTcStatus(item);
        const actualStatus = computed !== 'Not Requested' ? computed : (item.tcStatus || 'Not Requested');

        if (filters.tcStatus === 'Pending') {
          if (
            actualStatus === 'Not Requested' ||
            actualStatus === 'Final TC Received' ||
            actualStatus === 'Issued'
          ) {
            return false;
          }
        } else if (filters.tcStatus === 'Issued') {
          if (actualStatus !== 'Final TC Received' && actualStatus !== 'Issued') {
            return false;
          }
        } else if (filters.tcStatus === 'Required') {
          if (actualStatus !== 'Not Requested' && actualStatus !== 'Required') {
            return false;
          }
        } else {
          if (
            actualStatus !== filters.tcStatus &&
            item.tcStatus !== filters.tcStatus &&
            computed !== filters.tcStatus
          ) {
            return false;
          }
        }
      }

      // Delivery Status filter
      if (
        filters.deliveryStatus &&
        filters.deliveryStatus !== 'All Statuses' &&
        filters.deliveryStatus !== 'All Delivery Statuses'
      ) {
        if (item.deliveryStatus !== filters.deliveryStatus) {
          return false;
        }
      }

      // Global search
      if (filters.searchQuery.trim() !== '') {
        const query = filters.searchQuery.toLowerCase().trim();
        const matches =
          (item.piNumber && item.piNumber.toLowerCase().includes(query)) ||
          (item.invoiceNumber && item.invoiceNumber.toLowerCase().includes(query)) ||
          (item.tcNumber && item.tcNumber.toLowerCase().includes(query)) ||
          (item.buyer && item.buyer.toLowerCase().includes(query)) ||
          (item.customer && item.customer.toLowerCase().includes(query)) ||
          (item.contactPerson && item.contactPerson.toLowerCase().includes(query)) ||
          (item.standard && item.standard.toLowerCase().includes(query)) ||
          (item.certBody && item.certBody.toLowerCase().includes(query)) ||
          (item.poReference && item.poReference.toLowerCase().includes(query)) ||
          (item.deliveryStatus && item.deliveryStatus.toLowerCase().includes(query)) ||
          (item.productDescription && item.productDescription.toLowerCase().includes(query)) ||
          (item.orderDate && item.orderDate.toLowerCase().includes(query)) ||
          (item.tcRequestDate && item.tcRequestDate.toLowerCase().includes(query)) ||
          (item.receivedCommercialDocDate && item.receivedCommercialDocDate.toLowerCase().includes(query)) ||
          (item.draftTcDate && item.draftTcDate.toLowerCase().includes(query)) ||
          (item.draftConfirmationDate && item.draftConfirmationDate.toLowerCase().includes(query)) ||
          (item.finalTcApplyDate && item.finalTcApplyDate.toLowerCase().includes(query)) ||
          (item.finalTcReceivedDate && item.finalTcReceivedDate.toLowerCase().includes(query)) ||
          computeAutomatedTcStatus(item).toLowerCase().includes(query);
        if (!matches) return false;
      }

      return true;
    });
  }, [piList, filters, activeTab]);

  // KPI Calculations
  const stats = useMemo(() => {
    const totalPi = filteredData.length;
    const tcRequired = filteredData.filter((i) => {
      const st = computeAutomatedTcStatus(i);
      const actual = st !== 'Not Requested' ? st : i.tcStatus;
      return actual === 'Not Requested' || actual === 'Required';
    }).length;
    const tcPending = filteredData.filter((i) => {
      const st = computeAutomatedTcStatus(i);
      const actual = st !== 'Not Requested' ? st : i.tcStatus;
      return (
        actual === 'TC Requested' ||
        actual === 'Commercial Doc Received' ||
        actual === 'Draft TC Received' ||
        actual === 'Draft Confirmed' ||
        actual === 'Revision' ||
        actual === 'Final TC Applied' ||
        actual === 'Pending' ||
        actual === 'Under Review'
      );
    }).length;
    const tcIssued = filteredData.filter((i) => {
      const st = computeAutomatedTcStatus(i);
      const actual = st !== 'Not Requested' ? st : i.tcStatus;
      return actual === 'Final TC Received' || actual === 'Issued';
    }).length;
    const totalTcCost = filteredData.reduce((acc, curr) => acc + curr.tcCost, 0);
    const overdue = filteredData.filter((i) => computeAutomatedTcStatus(i) === 'Overdue' || i.tcStatus === 'Overdue').length;

    return {
      totalPi,
      tcRequired,
      tcPending,
      tcIssued,
      totalTcCost,
      overdue,
    };
  }, [filteredData]);

  // Update Status in local state, persistence, and SQL Server
  const handleUpdateStatus = (piId: string, newStatus: TCStatus) => {
    if (isReadOnly) {
      alert('Your account has Read-Only permissions. Status updates are restricted.');
      return;
    }
    let targetUpdated: PIData | null = null;
    const updated = piList.map((item) => {
      if (item.id === piId) {
        targetUpdated = { ...item, tcStatus: newStatus };
        return targetUpdated;
      }
      return item;
    });
    setPiList(updated);
    saveToPersistentStorage(updated, activeFileInfo);
    if (sqlHealth?.connected && targetUpdated) {
      updateSinglePiInSql(targetUpdated);
    }

    if (selectedPi && selectedPi.id === piId) {
      setSelectedPi((prev) => (prev ? { ...prev, tcStatus: newStatus } : null));
    }
  };

  // Full PI Update (e.g. notes, status, etc.) with instant SQL Server Auto-Save
  const handleUpdatePI = (updatedPI: PIData) => {
    if (isReadOnly) {
      alert('Your account has Read-Only permissions. Record edits are restricted.');
      return;
    }
    const stampedPI: PIData = {
      ...updatedPI,
      updatedBy:
        updatedPI.updatedBy || authUser?.displayName || appSettings.operatorName,
    };
    const updated = piList.map((item) =>
      item.id === stampedPI.id ? stampedPI : item
    );
    setPiList(updated);
    setSelectedPi(stampedPI);
    saveToPersistentStorage(updated, activeFileInfo);
    if (sqlHealth?.connected) {
      updateSinglePiInSql(stampedPI);
    }
  };

  // Reload / Sync data from SQL Server Express and persistent storage
  const handleReloadData = async () => {
    // 0. If SQL Server Express is connected, pull latest directly from SQL Server
    const health = await fetchSqlHealth();
    if (health) setSqlHealth(health);
    if (health?.connected) {
      const sqlRes = await fetchPisFromSql();
      if (sqlRes && sqlRes.ok && sqlRes.data.length > 0) {
        const refreshedSql = sqlRes.data.map((item) => ({
          ...item,
          tcStatus: computeAutomatedTcStatus(item),
        }));
        setPiList(refreshedSql);
        if (sqlRes.fileInfo) setActiveFileInfo(sqlRes.fileInfo);
        saveToPersistentStorage(refreshedSql, sqlRes.fileInfo);
        return;
      }
    }

    // 1. Reload from localStorage
    const saved = loadFromPersistentStorage();
    if (saved.data) {
      const refreshed = saved.data.map((item) => ({
        ...item,
        tcStatus: computeAutomatedTcStatus(item),
      }));
      setPiList(refreshed);
      if (saved.fileInfo) setActiveFileInfo(saved.fileInfo);
    }
  };

  // Batch Update multiple PIs at once (e.g. shared Invoice Number, TC Dates, etc.)
  const handleBatchUpdatePIs = (ids: string[], updates: Partial<PIData>) => {
    if (isReadOnly) {
      alert('Your account has Read-Only permissions. Batch updates are restricted.');
      return;
    }
    const updated = piList.map((item) => {
      if (!ids.includes(item.id)) return item;
      const merged = { ...item };

      if (updates.invoiceNumber !== undefined) merged.invoiceNumber = updates.invoiceNumber;
      if (updates.tcRequestDate !== undefined) merged.tcRequestDate = updates.tcRequestDate;
      if (updates.receivedCommercialDocDate !== undefined) merged.receivedCommercialDocDate = updates.receivedCommercialDocDate;
      if (updates.draftTcDate !== undefined) merged.draftTcDate = updates.draftTcDate;
      if (updates.draftConfirmationDate !== undefined) merged.draftConfirmationDate = updates.draftConfirmationDate;
      if (updates.revisionQty !== undefined) merged.revisionQty = updates.revisionQty;
      if (updates.finalTcApplyDate !== undefined) merged.finalTcApplyDate = updates.finalTcApplyDate;
      if (updates.finalTcReceivedDate !== undefined) merged.finalTcReceivedDate = updates.finalTcReceivedDate;
      if (updates.tcNumber !== undefined) merged.tcNumber = updates.tcNumber;
      if (updates.paymentStatus !== undefined) merged.paymentStatus = updates.paymentStatus;
      if (updates.deliveryStatus !== undefined) merged.deliveryStatus = updates.deliveryStatus;

      merged.tcStatus = computeAutomatedTcStatus(merged);
      return merged;
    });

    setPiList(updated);
    saveToPersistentStorage(updated, activeFileInfo);
    if (sqlHealth?.connected) {
      const changed = updated.filter((p) => ids.includes(p.id));
      batchUpdatePisInSql(changed);
    }

    if (selectedPi && ids.includes(selectedPi.id)) {
      const refreshed = updated.find((p) => p.id === selectedPi.id);
      if (refreshed) setSelectedPi(refreshed);
    }
  };

  // Calculate Overdue Orders for Declaration Letter using configured threshold
  const declarationCount = useMemo(() => {
    const today = new Date().getTime();
    const threshold = appSettings.declarationThresholdDays || 90;
    return piList.filter((item) => {
      const autoSt = computeAutomatedTcStatus(item);
      const effectiveSt = autoSt !== 'Not Requested' ? autoSt : (item.tcStatus || 'Not Requested');
      const isFinalIssued =
        effectiveSt === 'Final TC Received' ||
        effectiveSt === 'Issued' ||
        Boolean(item.finalTcReceivedDate);
      if (isFinalIssued) return false;

      // STRICT RULE: Only consider Invoice Date (not Order Date)
      if (!item.invoiceDate) return false;
      const dTime = new Date(item.invoiceDate).getTime();
      if (isNaN(dTime)) return false;
      const days = Math.floor((today - dTime) / (1000 * 60 * 60 * 24));
      return days > threshold;
    }).length;
  }, [piList, appSettings.declarationThresholdDays]);

  // Calculate Draft TC pending confirmation count for CS Team Follow-up
  const csDraftPendingCount = useMemo(() => {
    return piList.filter((item) => {
      if (isCancelledOrder(item) || isCancelledPi(item.piNumber)) return false;
      const hasDraftTc = Boolean(
        item.draftTcDate && item.draftTcDate.trim() && item.draftTcDate.trim() !== '-'
      );
      const hasDraftConf = Boolean(
        item.draftConfirmationDate &&
          item.draftConfirmationDate.trim() &&
          item.draftConfirmationDate.trim() !== '-'
      );
      return hasDraftTc && !hasDraftConf;
    }).length;
  }, [piList]);

  // CSV Export utility
  const handleExportCSV = () => {
    if (filteredData.length === 0) return;
    const headers = [
      'Order Date',
      'PI Number',
      'Invoice Number',
      'Invoice Date',
      'Challan Number',
      'Model',
      'Buyer',
      'Customer',
      'Contact Person',
      'Order Qty',
      'Delivery Qty',
      'Balance Qty',
      'Delivery Status',
      'TC Request Date',
      'Received Commercial Doc Date',
      'Draft TC Date',
      'Draft Confirmation Date',
      'Revision Qty',
      'Final TC Apply Date',
      'Final TC Received Date',
      'TC Number',
      'TC Status',
      'TC Cost (USD)',
      'PI Age (Days)',
      'Standard',
      'Cert Body',
    ];

    const rows = filteredData.map((d) => {
      const rawO = d.orderQuantity ?? d.quantityPcs ?? 0;
      let orderQ = rawO <= 1 ? 0 : rawO;
      const delivQ =
        orderQ === 0
          ? 0
          : d.deliveryQuantity !== undefined && d.deliveryQuantity > 1
          ? d.deliveryQuantity
          : d.deliveryStatus === 'Delivered'
          ? orderQ
          : d.deliveryStatus === 'In Transit'
          ? Math.floor(orderQ * 0.8)
          : 0;
      if (orderQ > 0 && orderQ - delivQ === 1) {
        orderQ = orderQ - 1;
      }
      const balQ = Math.max(0, orderQ - delivQ);
      const autoSt = computeAutomatedTcStatus(d);
      const currentSt = autoSt !== 'Not Requested' ? autoSt : (d.tcStatus || 'Not Requested');

      return [
        d.orderDate,
        `"${d.piNumber}"`,
        `"${d.invoiceNumber || ''}"`,
        `"${d.invoiceDate || ''}"`,
        `"${d.lastChallanNumber || ''}"`,
        `"${d.model || (d.productItems && d.productItems[0]?.modelProduct) || (d.productDescription !== 'TRANSACTION CERTIFICATE COST' ? d.productDescription : 'POLYBAGS')}"`,
        `"${d.buyer}"`,
        `"${d.customer}"`,
        `"${d.contactPerson || 'System'}"`,
        orderQ,
        delivQ,
        balQ,
        `"${d.deliveryStatus}"`,
        d.tcRequestDate || '',
        d.receivedCommercialDocDate || '',
        d.draftTcDate || '',
        d.draftConfirmationDate || '',
        d.revisionQty || '',
        d.finalTcApplyDate || '',
        d.finalTcReceivedDate || '',
        d.tcNumber || '',
        `"${currentSt}"`,
        d.tcCost,
        d.piAgeDays,
        `"${d.standard}"`,
        `"${d.certBody}"`,
      ];
    });

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute(
      'download',
      `Mainetti_TC_Report_${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (!authUser) {
    return (
      <LoginView
        authStatus={authStatus}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  return (
    <div id="app-shell-root" className="min-h-screen bg-[#f1f4f8] text-slate-900 flex font-sans">
      {/* Left Sidebar Navigation */}
      <Sidebar
        activeTab={activeTab}
        onSelectTab={(tab) => {
          if (tab === 'Sample Invoice') {
            setSelectedSampleInvoiceId(null);
          }
          setActiveTab(tab);
        }}
        filteredCount={filteredData.length}
        totalCount={piList.length}
        overdueCount={stats.overdue}
        pendingCount={stats.tcPending}
        declarationCount={declarationCount}
        csFollowUpCount={csDraftPendingCount}
        activeFileInfo={activeFileInfo}
        onRefresh={handleReloadData}
        onExport={handleExportCSV}
        isOpenMobile={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={handleToggleSidebar}
        hiddenNavTabs={appSettings.hiddenNavTabs}
        authUser={authUser}
      />

      {/* Main Content Viewport */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        {/* Workspace Top Header */}
        <Header
          onToggleSidebar={handleToggleSidebar}
          isSidebarCollapsed={isSidebarCollapsed}
          onRefresh={handleReloadData}
          onExport={handleExportCSV}
          onOpenSqlModal={() => setIsSqlModalOpen(true)}
          sqlConnected={Boolean(sqlHealth?.connected)}
          filteredCount={filteredData.length}
          totalCount={piList.length}
          activeTab={activeTab}
          fiscalPeriodLabel={appSettings.fiscalPeriodLabel}
          authUser={authUser}
          onSignOut={handleSignOut}
        />

        <main className="flex-1 p-2 sm:p-2.5 lg:p-3 space-y-2 w-full min-w-0">
          {/* View Routing */}
          {activeTab === 'Commercial Doc Reader' ? (
            <CommercialDocReaderView />
          ) : activeTab === 'Excel Upload' ? (
            <ExcelUploadView
              currentData={piList}
              activeFileInfo={activeFileInfo}
              onDataImported={handleDataImported}
              onClearAllData={handleClearAllData}
              onNavigateToDashboard={() => setActiveTab('Dashboard')}
            />
          ) : activeTab === 'Executive Summary' ? (
            <TcSummaryPageView
              data={filteredData}
              onSelectPI={(pi) => setSelectedPi(pi)}
              onSelectBuyer={(buyer) => handleFilterChange({ buyer })}
              onSelectCustomer={(customer) => handleFilterChange({ customer })}
            />
          ) : activeTab === 'Declaration' ? (
            <DeclarationView
              data={piList}
              onSelectPI={(pi) => setSelectedPi(pi)}
              onUpdatePI={handleUpdatePI}
            />
          ) : activeTab === 'Document' || activeTab === 'Documents' ? (
            <DocumentsView
              data={piList}
              onSelectPI={(pi) => setSelectedPi(pi)}
            />
          ) : activeTab === 'TC Master' ? (
            /* Dedicated TC Master Page: Just Filter Bar + PI Table */
            <div className="space-y-1.5 flex flex-col">
              <FilterBar
                filters={filters}
                onFilterChange={handleFilterChange}
                onReset={handleResetFilters}
                totalResults={filteredData.length}
                customers={availableCustomers}
                buyers={availableBuyers}
              />
              <PendingAttentionTable
                data={filteredData}
                onSelectPI={(pi) => setSelectedPi(pi)}
                selectedPiId={selectedPi?.id}
                onExport={handleExportCSV}
                onBatchUpdatePIs={handleBatchUpdatePIs}
                isFullPage={true}
                isAdmin={isAdmin}
                tableLayout={resolveTableLayout(tableLayouts, 'tc_master')}
                onUpdateTableLayout={(next) => handleUpdateTableLayout('tc_master', next)}
                onResetTableLayout={() => handleResetTableLayout('tc_master')}
              />
            </div>
          ) : activeTab === 'Commercial Follow-up' ? (
            /* Dedicated Commercial Follow-up Page */
            <CommercialFollowUpView
              data={filteredData}
              filters={filters}
              onFilterChange={handleFilterChange}
              onResetFilters={handleResetFilters}
              availableCustomers={availableCustomers}
              availableBuyers={availableBuyers}
              onSelectPI={(pi) => setSelectedPi(pi)}
              selectedPiId={selectedPi?.id}
              onExportCSV={handleExportCSV}
              onBatchUpdatePIs={handleBatchUpdatePIs}
              onUpdatePI={handleUpdatePI}
              isAdmin={isAdmin}
              tableLayout={resolveTableLayout(tableLayouts, 'commercial_followup')}
              onUpdateTableLayout={(next) => handleUpdateTableLayout('commercial_followup', next)}
              onResetTableLayout={() => handleResetTableLayout('commercial_followup')}
            />
          ) : activeTab === 'CS Team Follow-up' ? (
            /* Dedicated CS Team Follow-up Page (Draft TC Confirmed Waiting) */
            <CsFollowUpView
              data={piList}
              filters={filters}
              onFilterChange={handleFilterChange}
              availableCustomers={availableCustomers}
              availableBuyers={availableBuyers}
              onSelectPI={(pi) => setSelectedPi(pi)}
              selectedPiId={selectedPi?.id}
              onExportCSV={handleExportCSV}
              onBatchUpdatePIs={handleBatchUpdatePIs}
              onUpdatePI={handleUpdatePI}
              isAdmin={isAdmin}
              tableLayout={resolveTableLayout(tableLayouts, 'cs_followup')}
              onUpdateTableLayout={(next) => handleUpdateTableLayout('cs_followup', next)}
              onResetTableLayout={() => handleResetTableLayout('cs_followup')}
            />
          ) : activeTab === 'TC Lead Time' ? (
            /* Dedicated TC Lead Time Analysis Page */
            <TcLeadTimeView
              data={filteredData}
              filters={filters}
              onFilterChange={handleFilterChange}
              onResetFilters={handleResetFilters}
              availableCustomers={availableCustomers}
              availableBuyers={availableBuyers}
              onSelectPI={(pi) => setSelectedPi(pi)}
              selectedPiId={selectedPi?.id}
              isAdmin={isAdmin}
              tableLayout={resolveTableLayout(tableLayouts, 'tc_leadtime')}
              onUpdateTableLayout={(next) => handleUpdateTableLayout('tc_leadtime', next)}
              onResetTableLayout={() => handleResetTableLayout('tc_leadtime')}
            />
          ) : activeTab === 'Mass Balance' ? (
            <MassBalancePage
              databaseTcList={piList}
            />
          ) : activeTab === 'App Setting' ? (
            <AppSettingsView
              settings={appSettings}
              onSaveSettings={(next) => {
                setPreviewAppearance(null);
                setAppSettings(saveAppSettings(next));
              }}
              onResetSettings={() => {
                setPreviewAppearance(null);
                setAppSettings(resetAppSettings());
              }}
              onPreviewAppearance={(appearance) => setPreviewAppearance(appearance)}
              isSidebarCollapsed={isSidebarCollapsed}
              onToggleSidebar={handleToggleSidebar}
              piData={piList}
              activeFileInfo={activeFileInfo}
              onRestorePiData={async (restoredData, restoredFileInfo) => {
                await handleDataImported(restoredData, restoredFileInfo);
              }}
              onClearAllPiData={handleClearAllData}
              sqlHealth={sqlHealth}
              onRetrySqlConnect={async () => {
                const res = await initSqlConnection();
                if (res) setSqlHealth(res);
                return res;
              }}
              onPushLocalToSql={async () => {
                return await replaceAllPisInSql(piList, activeFileInfo);
              }}
              onPullFromSql={async () => {
                const sqlRes = await fetchPisFromSql();
                if (sqlRes && sqlRes.ok && sqlRes.data.length > 0) {
                  const cleaned = sqlRes.data
                    .filter((item) => !isCancelledOrder(item) && !isCancelledPi(item.piNumber))
                    .map((item) => ({
                      ...item,
                      invoiceNumber: item.invoiceNumber || '',
                      contactPerson: item.contactPerson || 'System',
                      tcStatus: computeAutomatedTcStatus(item),
                    }));
                  setPiList(cleaned);
                  if (sqlRes.fileInfo) setActiveFileInfo(sqlRes.fileInfo);
                  saveToPersistentStorage(cleaned, sqlRes.fileInfo);
                  return true;
                }
                return false;
              }}
              onNavigateTab={setActiveTab}
              authUser={authUser}
              onSignOut={handleSignOut}
              onResetAllTableLayouts={handleResetAllTableLayouts}
            />
          ) : activeTab === 'Sample Customers' ? (
            <SampleCustomersView
              isReadOnly={isReadOnly}
              authUser={authUser}
            />
          ) : activeTab === 'Sample Invoice' ? (
            <SampleInvoiceView
              isReadOnly={isReadOnly}
              authUser={authUser}
              selectedInvoiceId={selectedSampleInvoiceId}
              onClearSelectedInvoice={() => setSelectedSampleInvoiceId(null)}
              onNavigateToCustomers={() => setActiveTab('Sample Customers')}
              onPrintInvoice={(invoiceId) => {
                setSelectedSampleInvoiceId(invoiceId);
                setActiveTab('Sample Invoice Print');
              }}
              onOpenRegister={() => setActiveTab('Sample Register')}
            />
          ) : activeTab === 'Sample Invoice Print' ? (
            <SampleInvoicePrintView
              selectedInvoiceId={selectedSampleInvoiceId}
              onSelectInvoice={(invoiceId) => setSelectedSampleInvoiceId(invoiceId)}
              onEditInvoice={(invoiceId) => {
                setSelectedSampleInvoiceId(invoiceId);
                setActiveTab('Sample Invoice');
              }}
              onOpenRegister={() => setActiveTab('Sample Register')}
              onCreateInvoice={() => {
                setSelectedSampleInvoiceId(null);
                setActiveTab('Sample Invoice');
              }}
            />
          ) : activeTab === 'Sample Register' ? (
            <SampleRegisterView
              isReadOnly={isReadOnly}
              onCreateInvoice={() => {
                setSelectedSampleInvoiceId(null);
                setActiveTab('Sample Invoice');
              }}
              onEditInvoice={(invoiceId) => {
                setSelectedSampleInvoiceId(invoiceId);
                setActiveTab('Sample Invoice');
              }}
              onPrintInvoice={(invoiceId) => {
                setSelectedSampleInvoiceId(invoiceId);
                setActiveTab('Sample Invoice Print');
              }}
            />
          ) : piList.length === 0 ? (
            /* Empty State when no data has been uploaded yet */
            <div className="bg-white border border-slate-200 rounded-sm p-12 text-center shadow-xs my-8 max-w-2xl mx-auto space-y-4">
              <div className="w-16 h-16 bg-blue-50 text-[#0b1b3d] rounded-full flex items-center justify-center mx-auto border border-blue-200">
                <UploadCloud className="w-8 h-8" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-[#0b1b3d] uppercase tracking-wide">
                  No Excel Data Loaded
                </h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                  All dummy records have been removed. Upload your Excel spreadsheet (.xlsx, .xls, .csv) to extract only the orders where <strong>TC Cost</strong> is present.
                </p>
              </div>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('Excel Upload')}
                  className="px-5 py-2.5 bg-[#0b1b3d] hover:bg-[#162d59] text-white text-xs font-bold uppercase tracking-wider rounded-sm transition-colors cursor-pointer inline-flex items-center gap-2"
                >
                  <FileSpreadsheet className="w-4 h-4 text-blue-300" />
                  <span>Go to Excel Upload Page</span>
                </button>
              </div>
            </div>
          ) : (
            /* Main Dashboard View with Real Extracted Data */
            <>
              {/* Compact Filters Strip */}
              <FilterBar
                filters={filters}
                onFilterChange={handleFilterChange}
                onReset={handleResetFilters}
                totalResults={filteredData.length}
                customers={availableCustomers}
                buyers={availableBuyers}
              />

              {/* 6 Core KPIs */}
              <KpiCardGrid
                stats={stats}
                currentStatusFilter={filters.tcStatus}
                onSelectStatusFilter={(status) =>
                  handleFilterChange({ tcStatus: status })
                }
              />

              {/* Middle Analytics Strip (TC Status Overview, Monthly TC Cost Trend, Order & Delivery Snapshot) */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                {/* TC Status Overview Chart */}
                <StatusOverviewChart
                  data={filteredData}
                  onSelectStatus={(status) =>
                    handleFilterChange({ tcStatus: status })
                  }
                />

                {/* Monthly TC Cost Trend */}
                <MonthlyCostTrendChart data={filteredData} />

                {/* Order & Delivery Snapshot */}
                <OrderDeliverySnapshot
                  data={piList}
                  onFilterDelivery={(status) =>
                    handleFilterChange({
                      deliveryStatus:
                        filters.deliveryStatus === status ? 'All Delivery Statuses' : status,
                    })
                  }
                  activeDeliveryFilter={filters.deliveryStatus}
                />
              </div>

              {/* TC Pending Attention Table */}
              <div>
                <PendingAttentionTable
                  data={filteredData}
                  onSelectPI={(pi) => setSelectedPi(pi)}
                  selectedPiId={selectedPi?.id}
                  onExport={handleExportCSV}
                  onBatchUpdatePIs={handleBatchUpdatePIs}
                  isAdmin={isAdmin}
                  tableLayout={resolveTableLayout(tableLayouts, 'tc_master')}
                  onUpdateTableLayout={(next) => handleUpdateTableLayout('tc_master', next)}
                  onResetTableLayout={() => handleResetTableLayout('tc_master')}
                />
              </div>
            </>
          )}
        </main>
      </div>

      {/* SQL Server Express Connection & Setup Modal */}
      <SqlServerModal
        isOpen={isSqlModalOpen}
        onClose={() => setIsSqlModalOpen(false)}
        sqlHealth={sqlHealth}
        localPiCount={piList.length}
        onRetryConnect={async () => {
          const res = await initSqlConnection();
          if (res) setSqlHealth(res);
          return res;
        }}
        onPushLocalToSql={async () => {
          return replaceAllPisInSql(piList, activeFileInfo);
        }}
        onPullFromSql={async () => {
          const sqlRes = await fetchPisFromSql();
          if (sqlRes && sqlRes.ok && sqlRes.data.length > 0) {
            const refreshedSql = sqlRes.data.map((item) => ({
              ...item,
              tcStatus: computeAutomatedTcStatus(item),
            }));
            setPiList(refreshedSql);
            if (sqlRes.fileInfo) setActiveFileInfo(sqlRes.fileInfo);
            saveToPersistentStorage(refreshedSql, sqlRes.fileInfo);
            return true;
          }
          return false;
        }}
      />

      {/* PI Detail Modal / Drawer */}
      <PiDetailDrawer
        pi={selectedPi}
        onClose={() => setSelectedPi(null)}
        onUpdateStatus={handleUpdateStatus}
        onUpdatePI={handleUpdatePI}
      />
    </div>
  );
}
