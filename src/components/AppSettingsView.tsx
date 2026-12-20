import React, { useState, useRef } from 'react';
import {
  Settings,
  Sliders,
  Database,
  Image as ImageIcon,
  HardDriveDownload,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  UploadCloud,
  Download,
  RotateCcw,
  Trash2,
  Copy,
  Check,
  Eye,
  EyeOff,
  Save,
  Users,
  Shield,
  KeyRound,
  LogOut,
  UserPlus,
  Palette,
} from 'lucide-react';
import { ThemeCustomizerSection } from './ThemeCustomizerSection';
import {
  AppAppearanceSettings,
  DEFAULT_APPEARANCE_SETTINGS,
} from '../utils/themeEngine';
import type { PIData, UploadedFileInfo } from '../types/tc';
import type { SqlHealthStatus, AuthUser } from '../utils/sqlApiClient';
import {
  saveAppSettingsToSql,
  fetchAppSettingsFromSql,
  saveMassBalanceToSql,
  fetchAuthUsersApi,
  createAuthUserApi,
  updateAuthUserPermissionsApi,
  deleteAuthUserApi,
  changeMyPasswordApi,
} from '../utils/sqlApiClient';
import {
  AppControlSettings,
  DEFAULT_APP_SETTINGS,
  ALL_OPTIONAL_NAV_TABS,
  VALID_STARTUP_TABS,
  TABLE_COLUMN_STORAGE_KEYS,
  normalizeAppSettings,
  resetAllTableColumnLayouts,
  buildFullBackupPayload,
  parseBackupPayload,
} from '../utils/appSettings';
import {
  ModulePermission,
  PERMISSION_PAGES,
  applyModulePermissionChange,
  buildPermissionsFromModules,
  createFullAccessModules,
  createNoAccessModules,
  createReadOnlyModules,
  getModulePermissionStatus,
  resolveUserModuleMap,
  summarizeUserPermissions,
} from '../utils/userPermissions';
import type { SlaSettings } from './TcLeadTimeView';
import {
  getMainettiLogo,
  saveMainettiLogo,
  resetMainettiLogo,
} from '../assets/mainettiLogoData';
import {
  getMainettiSealSignature,
  saveMainettiSealSignature,
  resetMainettiSealSignature,
} from '../assets/signatureData';
import { clearSavedDeliveryReport } from '../utils/deliveryReportParser';

const SLA_STORAGE_KEY = 'mainetti_custom_tc_sla_settings';
const DEFAULT_SLA: SlaSettings = {
  totalSlaDays: 20,
  warningDays: 14,
  s1Target: 4,
  s2Target: 5,
  s3Target: 3,
  s4Target: 3,
  s5Target: 5,
};

const ENV_TEMPLATE = `MSSQL_SERVER=localhost\\SQLEXPRESS
MSSQL_DATABASE=mainetti_tc_db
MSSQL_USER=sa
MSSQL_PASSWORD=YOUR_SQL_PASSWORD
MSSQL_TRUST_SERVER_CERTIFICATE=true
MSSQL_ENCRYPT=false
APP_ADMIN_USERNAME=Sofiqul Islam
APP_ADMIN_PASSCODE=YOUR_ADMIN_PASSWORD`;

type SettingsSection = 'general' | 'appearance' | 'workflow' | 'database' | 'security' | 'branding' | 'backup';

interface AppSettingsViewProps {
  settings: AppControlSettings;
  onSaveSettings: (next: AppControlSettings) => void;
  onResetSettings: () => void;
  onPreviewAppearance?: (appearance: AppAppearanceSettings | null) => void;
  isSidebarCollapsed: boolean;
  onToggleSidebar: () => void;
  piData: PIData[];
  activeFileInfo: UploadedFileInfo | null;
  onRestorePiData: (data: PIData[], fileInfo: UploadedFileInfo | null) => void;
  onClearAllPiData: () => void;
  sqlHealth: SqlHealthStatus | null;
  onRetrySqlConnect: () => Promise<SqlHealthStatus | null>;
  onPushLocalToSql: () => Promise<boolean>;
  onPullFromSql: () => Promise<boolean>;
  onNavigateTab: (tab: string) => void;
  authUser?: AuthUser | null;
  onSignOut?: () => void;
  onResetAllTableLayouts?: () => Promise<void> | void;
}

export const AppSettingsView: React.FC<AppSettingsViewProps> = ({
  settings,
  onSaveSettings,
  onResetSettings,
  onPreviewAppearance,
  isSidebarCollapsed,
  onToggleSidebar,
  piData,
  activeFileInfo,
  onRestorePiData,
  onClearAllPiData,
  sqlHealth,
  onRetrySqlConnect,
  onPushLocalToSql,
  onPullFromSql,
  onNavigateTab,
  authUser,
  onSignOut,
  onResetAllTableLayouts,
}) => {
  const [activeSection, setActiveSection] = useState<SettingsSection>('general');
  const [draft, setDraft] = useState<AppControlSettings>(settings);
  const [slaDraft, setSlaDraft] = useState<SlaSettings>(() => {
    try {
      const raw = localStorage.getItem(SLA_STORAGE_KEY);
      if (raw) return { ...DEFAULT_SLA, ...JSON.parse(raw) };
    } catch {
      // ignore parse error
    }
    return DEFAULT_SLA;
  });

  const [logoPreview, setLogoPreview] = useState<string>(() => getMainettiLogo());
  const [sealPreview, setSealPreview] = useState<string>(() => getMainettiSealSignature());

  const [feedback, setFeedback] = useState<{ text: string; isError?: boolean } | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [copiedEnv, setCopiedEnv] = useState(false);
  const [confirmAction, setConfirmAction] = useState<'reset_settings' | 'clear_pis' | null>(null);

  // Account & Team Security State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);

  const [teamUsers, setTeamUsers] = useState<AuthUser[]>([]);
  const [isLoadingUsers, setIsLoadingUsers] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newUserRole, setNewUserRole] = useState<'Admin' | 'Manager' | 'Operator'>('Operator');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [isCreatingUser, setIsCreatingUser] = useState(false);
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(null);

  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [editingModules, setEditingModules] = useState<Record<string, ModulePermission>>(() =>
    createNoAccessModules()
  );
  const [hasUnsavedPermissionChanges, setHasUnsavedPermissionChanges] = useState(false);
  const [isSavingPermissions, setIsSavingPermissions] = useState(false);
  const [newlyCreatedBannerUserId, setNewlyCreatedBannerUserId] = useState<string | null>(null);

  const logoInputRef = useRef<HTMLInputElement>(null);
  const sealInputRef = useRef<HTMLInputElement>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);

  const showNotice = (text: string, isError = false) => {
    setFeedback({ text, isError });
  };

  const selectedUser = React.useMemo(
    () => teamUsers.find((u) => u.id === selectedUserId) ?? null,
    [teamUsers, selectedUserId]
  );

  const selectUserForPermissions = (user: AuthUser, fromNewCreation = false) => {
    setSelectedUserId(user.id);
    setEditingModules(resolveUserModuleMap(user.permissions, user.role));
    setHasUnsavedPermissionChanges(false);
    setNewlyCreatedBannerUserId(fromNewCreation && user.role !== 'Admin' ? user.id : null);
  };

  React.useEffect(() => {
    if (activeSection !== 'security' || authUser?.role !== 'Admin') return;
    let cancelled = false;
    async function loadUsers() {
      setIsLoadingUsers(true);
      const res = await fetchAuthUsersApi();
      if (!cancelled) {
        setIsLoadingUsers(false);
        if (res.ok) {
          setTeamUsers(res.users);
          setSelectedUserId((prevId) => {
            const existing = res.users.find((u) => u.id === prevId);
            const fallback = existing ?? res.users.find((u) => u.role !== 'Admin') ?? res.users[0] ?? null;
            if (fallback) {
              setEditingModules(resolveUserModuleMap(fallback.permissions, fallback.role));
              setHasUnsavedPermissionChanges(false);
              return fallback.id;
            }
            return null;
          });
        } else {
          showNotice(res.error, true);
        }
      }
    }
    loadUsers();
    return () => {
      cancelled = true;
    };
  }, [activeSection, authUser?.role]);

  const handleChangeMyPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isUpdatingPassword) return;
    if (!currentPassword) {
      showNotice('Enter your current password.', true);
      return;
    }
    if (newPassword.length < 6) {
      showNotice('New password must be at least 6 characters.', true);
      return;
    }
    if (newPassword !== confirmNewPassword) {
      showNotice('New password and confirmation do not match.', true);
      return;
    }
    setIsUpdatingPassword(true);
    const res = await changeMyPasswordApi({ currentPassword, newPassword });
    setIsUpdatingPassword(false);
    if (!res.ok) {
      showNotice(res.error, true);
      return;
    }
    setCurrentPassword('');
    setNewPassword('');
    setConfirmNewPassword('');
    showNotice('Password updated successfully.');
  };

  const handleCreateTeamUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCreatingUser) return;
    const uname = newUsername.trim();
    if (!uname) {
      showNotice('Enter a username for the new team account.', true);
      return;
    }
    if (newUserPassword.length < 6) {
      showNotice('User password must be at least 6 characters.', true);
      return;
    }
    const initialPermissions =
      newUserRole === 'Admin'
        ? buildPermissionsFromModules(createFullAccessModules())
        : buildPermissionsFromModules(createNoAccessModules());

    setIsCreatingUser(true);
    const res = await createAuthUserApi({
      username: uname,
      displayName: newDisplayName.trim() || uname,
      role: newUserRole,
      password: newUserPassword,
      permissions: initialPermissions,
    });
    setIsCreatingUser(false);
    if (!res.ok) {
      showNotice(res.error, true);
      return;
    }
    setTeamUsers((prev) => [...prev, res.user]);
    selectUserForPermissions(res.user, true);
    setNewUsername('');
    setNewDisplayName('');
    setNewUserRole('Operator');
    setNewUserPassword('');
    showNotice(
      res.user.role === 'Admin'
        ? `Created Admin account "${res.user.displayName}" with Full Access.`
        : `User "${res.user.displayName}" created. Now choose page permissions on the right and click Save Permissions.`
    );
  };

  const handleToggleModulePermission = (
    pageId: string,
    field: keyof ModulePermission,
    checked: boolean
  ) => {
    if (!selectedUser || selectedUser.role === 'Admin') return;
    setEditingModules((prev) => ({
      ...prev,
      [pageId]: applyModulePermissionChange(
        prev[pageId] || { access: false, read: false, write: false },
        field,
        checked
      ),
    }));
    setHasUnsavedPermissionChanges(true);
  };

  const handleApplyPermissionPreset = (preset: 'full' | 'readonly' | 'none') => {
    if (!selectedUser || selectedUser.role === 'Admin') return;
    if (preset === 'full') setEditingModules(createFullAccessModules());
    else if (preset === 'readonly') setEditingModules(createReadOnlyModules());
    else setEditingModules(createNoAccessModules());
    setHasUnsavedPermissionChanges(true);
  };

  const handleSaveSelectedUserPermissions = async () => {
    if (!selectedUser || selectedUser.role === 'Admin' || isSavingPermissions) return;
    const payload = buildPermissionsFromModules(editingModules);
    setIsSavingPermissions(true);
    const res = await updateAuthUserPermissionsApi(selectedUser.id, payload);
    setIsSavingPermissions(false);
    if (!res.ok) {
      showNotice(res.error, true);
      return;
    }
    setTeamUsers((prev) => prev.map((u) => (u.id === res.user.id ? res.user : u)));
    setEditingModules(resolveUserModuleMap(res.user.permissions, res.user.role));
    setHasUnsavedPermissionChanges(false);
    setNewlyCreatedBannerUserId(null);
    showNotice(
      `Saved page permissions for "${res.user.displayName}" (${summarizeUserPermissions(res.user)}).`
    );
  };

  const handleConfirmDeleteTeamUser = async (userId: string) => {
    const res = await deleteAuthUserApi(userId);
    setConfirmDeleteUserId(null);
    if (!res.ok) {
      showNotice(res.error, true);
      return;
    }
    setTeamUsers((prev) => {
      const remaining = prev.filter((u) => u.id !== userId);
      if (selectedUserId === userId) {
        const nextUser = remaining.find((u) => u.role !== 'Admin') ?? remaining[0] ?? null;
        if (nextUser) {
          setSelectedUserId(nextUser.id);
          setEditingModules(resolveUserModuleMap(nextUser.permissions, nextUser.role));
        } else {
          setSelectedUserId(null);
          setEditingModules(createNoAccessModules());
        }
        setHasUnsavedPermissionChanges(false);
        setNewlyCreatedBannerUserId(null);
      }
      return remaining;
    });
    showNotice('User account removed.');
  };

  const handleSaveAll = async () => {
    const normalized = normalizeAppSettings(draft);
    onSaveSettings(normalized);
    onPreviewAppearance?.(null);
    setDraft(normalized);

    try {
      localStorage.setItem(SLA_STORAGE_KEY, JSON.stringify(slaDraft));
    } catch {
      // ignore storage quota errors
    }

    if (sqlHealth?.connected) {
      await saveAppSettingsToSql(normalized as unknown as Record<string, unknown>);
    }

    showNotice('App settings, theme, and workflow rules saved.');
  };

  const handleAppearanceDraftChange = (nextAppearance: AppAppearanceSettings) => {
    setDraft((prev) => ({ ...prev, appearance: nextAppearance }));
    onPreviewAppearance?.(nextAppearance);
  };

  const handleSaveThemeOnly = async () => {
    const normalized = normalizeAppSettings({
      ...settings,
      appearance: draft.appearance,
    });
    onSaveSettings(normalized);
    onPreviewAppearance?.(null);
    setDraft((prev) => ({ ...prev, appearance: normalized.appearance }));
    if (sqlHealth?.connected) {
      await saveAppSettingsToSql(normalized as unknown as Record<string, unknown>);
    }
    showNotice('Theme colors and font settings saved across the entire app.');
  };

  const handleResetThemeOnly = async () => {
    const defaultAppearance = { ...DEFAULT_APPEARANCE_SETTINGS };
    const normalized = normalizeAppSettings({
      ...settings,
      appearance: defaultAppearance,
    });
    setDraft((prev) => ({ ...prev, appearance: defaultAppearance }));
    onPreviewAppearance?.(null);
    onSaveSettings(normalized);
    if (sqlHealth?.connected) {
      await saveAppSettingsToSql(normalized as unknown as Record<string, unknown>);
    }
    showNotice('Theme and typography restored to Mainetti Classic defaults.');
  };

  const handleToggleModuleVisibility = (tabId: string) => {
    setDraft((prev) => {
      const isHidden = prev.hiddenNavTabs.includes(tabId);
      const nextHidden = isHidden
        ? prev.hiddenNavTabs.filter((t) => t !== tabId)
        : [...prev.hiddenNavTabs, tabId];
      return { ...prev, hiddenNavTabs: nextHidden };
    });
  };

  const handleShowAllModules = () => {
    setDraft((prev) => ({ ...prev, hiddenNavTabs: [] }));
  };

  const handleTestSql = async () => {
    setIsBusy(true);
    setFeedback(null);
    const res = await onRetrySqlConnect();
    setIsBusy(false);
    if (res?.connected) {
      showNotice(`Connected to SQL Server (${res.database} on ${res.server}).`);
    } else {
      showNotice(
        res?.message || 'SQL Server Express is unreachable. Verify .env and SQL Browser service.',
        true
      );
    }
  };

  const handlePushSql = async () => {
    setIsBusy(true);
    const ok = await onPushLocalToSql();
    setIsBusy(false);
    showNotice(
      ok
        ? `Synced ${piData.length} PI records to SQL Server Express.`
        : 'Failed to push data to SQL Server Express.',
      !ok
    );
  };

  const handlePullSql = async () => {
    setIsBusy(true);
    const ok = await onPullFromSql();
    setIsBusy(false);
    showNotice(
      ok
        ? 'Pulled latest PI dataset from SQL Server Express.'
        : 'No records returned or SQL Server is disconnected.',
      !ok
    );
  };

  const handleSyncSettingsToSql = async () => {
    setIsBusy(true);
    const normalized = normalizeAppSettings(draft);
    const ok = await saveAppSettingsToSql(normalized as unknown as Record<string, unknown>);
    setIsBusy(false);
    showNotice(
      ok
        ? 'Saved App Settings to SQL Server (dbo.app_settings).'
        : 'Could not save settings to SQL Server.',
      !ok
    );
  };

  const handleLoadSettingsFromSql = async () => {
    setIsBusy(true);
    const remote = await fetchAppSettingsFromSql();
    setIsBusy(false);
    if (!remote) {
      showNotice('No saved app settings found in SQL Server yet.', true);
      return;
    }
    const normalized = normalizeAppSettings(remote);
    setDraft(normalized);
    onSaveSettings(normalized);
    showNotice('Loaded App Settings from SQL Server.');
  };

  const handleUploadAsset = (
    file: File | undefined,
    kind: 'logo' | 'seal'
  ) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showNotice('Please select a PNG or JPG image file.', true);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      if (kind === 'logo') {
        saveMainettiLogo(dataUrl);
        setLogoPreview(dataUrl);
        showNotice('Company logo updated for Declaration & Documents.');
      } else {
        saveMainettiSealSignature(dataUrl);
        setSealPreview(dataUrl);
        showNotice('Authorized seal & signature updated.');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleResetAsset = (kind: 'logo' | 'seal') => {
    if (kind === 'logo') {
      const def = resetMainettiLogo();
      setLogoPreview(def);
      showNotice('Company logo restored to default.');
    } else {
      const def = resetMainettiSealSignature();
      setSealPreview(def);
      showNotice('Seal & signature restored to default.');
    }
  };

  const handleDownloadBackup = () => {
    let mbPurchases: unknown[] = [];
    let mbLedger: unknown[] = [];
    try {
      const rawP = localStorage.getItem('mainetti_mass_balance_purchases_v1');
      const rawL = localStorage.getItem('mainetti_mass_balance_ledger_v1');
      if (rawP) mbPurchases = JSON.parse(rawP);
      if (rawL) mbLedger = JSON.parse(rawL);
    } catch {
      // ignore
    }

    const payload = buildFullBackupPayload({
      appSettings: draft,
      piData,
      fileInfo: activeFileInfo,
      massBalancePurchases: mbPurchases,
      massBalanceLedger: mbLedger,
    });

    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Mainetti_TC_Backup_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showNotice('Full application backup exported (.json).');
  };

  const handleRestoreBackupFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseBackupPayload(text);
      if (!parsed.ok) {
        showNotice(parsed.error, true);
        return;
      }

      const { payload } = parsed;
      onSaveSettings(payload.appSettings);
      setDraft(payload.appSettings);

      onRestorePiData(
        payload.piData as PIData[],
        (payload.fileInfo as UploadedFileInfo | null) ?? null
      );

      if (payload.massBalancePurchases.length > 0 || payload.massBalanceLedger.length > 0) {
        localStorage.setItem(
          'mainetti_mass_balance_purchases_v1',
          JSON.stringify(payload.massBalancePurchases)
        );
        localStorage.setItem(
          'mainetti_mass_balance_ledger_v1',
          JSON.stringify(payload.massBalanceLedger)
        );
        if (sqlHealth?.connected) {
          await saveMassBalanceToSql(
            payload.massBalancePurchases as never[],
            payload.massBalanceLedger as never[],
            payload.appSettings.defaultLossRatePercent
          );
        }
      }

      if (sqlHealth?.connected) {
        await saveAppSettingsToSql(
          payload.appSettings as unknown as Record<string, unknown>
        );
      }

      showNotice(
        `Restored ${payload.piData.length} PI records and app settings from backup.`
      );
    } catch {
      showNotice('Failed to read backup file.', true);
    }
  };

  const isAdmin = authUser?.role === 'Admin';

  const handleResetColumns = async () => {
    if (!isAdmin) {
      showNotice('Only Admin can reset table column layouts.', true);
      return;
    }
    if (onResetAllTableLayouts) {
      await onResetAllTableLayouts();
      showNotice('All table column layouts reset to default for every user.');
      return;
    }
    const count = resetAllTableColumnLayouts();
    showNotice(
      count > 0
        ? `Reset ${count} custom table column layout(s) to default order.`
        : 'All table columns are already in their default order.'
    );
  };

  const handleClearDeliveryCache = () => {
    clearSavedDeliveryReport();
    showNotice('Delivery report challan cache cleared.');
  };

  const handleConfirmResetSettings = async () => {
    onResetSettings();
    setDraft(DEFAULT_APP_SETTINGS);
    setSlaDraft(DEFAULT_SLA);
    localStorage.removeItem(SLA_STORAGE_KEY);
    if (sqlHealth?.connected) {
      await saveAppSettingsToSql(
        DEFAULT_APP_SETTINGS as unknown as Record<string, unknown>
      );
    }
    setConfirmAction(null);
    showNotice('All App Settings restored to factory defaults.');
  };

  const handleConfirmClearPis = () => {
    onClearAllPiData();
    setConfirmAction(null);
    showNotice('All PI records cleared from local storage and connected database.');
  };

  const savedColumnLayoutCount =
    typeof localStorage === 'undefined'
      ? 0
      : TABLE_COLUMN_STORAGE_KEYS.filter((k) => localStorage.getItem(k) !== null).length;

  const mbCounts = (() => {
    try {
      const p = JSON.parse(localStorage.getItem('mainetti_mass_balance_purchases_v1') || '[]');
      const l = JSON.parse(localStorage.getItem('mainetti_mass_balance_ledger_v1') || '[]');
      return {
        purchases: Array.isArray(p) ? p.length : 0,
        ledger: Array.isArray(l) ? l.length : 0,
      };
    } catch {
      return { purchases: 0, ledger: 0 };
    }
  })();

  const sections: Array<{ id: SettingsSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'general', label: 'General & Modules', icon: Settings },
    { id: 'appearance', label: 'Theme & Fonts', icon: Palette },
    { id: 'workflow', label: 'Workflow & SLA', icon: Sliders },
    { id: 'database', label: 'SQL Database', icon: Database },
    { id: 'security', label: 'Users & Security', icon: Users },
    { id: 'branding', label: 'Branding & Assets', icon: ImageIcon },
    { id: 'backup', label: 'Backup & Reset', icon: HardDriveDownload },
  ];

  return (
    <div className="w-full min-w-0 space-y-3 font-sans">
      {/* Top Control Header */}
      <div className="bg-white border border-slate-200 rounded-sm p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-base sm:text-lg font-bold text-[#0b1b3d] tracking-tight">
            App Setting
          </h1>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {confirmAction === 'reset_settings' ? (
            <div className="flex items-center gap-1.5 bg-amber-50 border border-amber-300 px-2.5 py-1 rounded-sm">
              <span className="text-xs font-medium text-amber-900">Reset all settings?</span>
              <button
                type="button"
                onClick={handleConfirmResetSettings}
                className="px-2 py-1 text-xs font-semibold bg-amber-700 hover:bg-amber-800 text-white rounded-xs cursor-pointer whitespace-nowrap"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="px-2 py-1 text-xs font-medium bg-white border border-slate-300 text-slate-700 rounded-xs cursor-pointer whitespace-nowrap"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmAction('reset_settings')}
              className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-sm transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
              <span>Reset Defaults</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleSaveAll}
            className="px-4 py-1.5 text-xs font-semibold text-white bg-[#0b1b3d] hover:bg-[#162d59] rounded-sm transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save Settings</span>
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`px-3.5 py-2.5 rounded-sm border text-xs font-medium flex items-center justify-between gap-2 ${
            feedback.isError
              ? 'bg-red-50 border-red-300 text-red-900'
              : 'bg-emerald-50 border-emerald-300 text-emerald-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.isError ? (
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs underline opacity-75 hover:opacity-100 cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Segmented Section Tabs */}
      <div className="bg-white border border-slate-200 rounded-sm p-1 flex items-center gap-1 overflow-x-auto">
        {sections.map((sec) => {
          const Icon = sec.icon;
          const active = activeSection === sec.id;
          return (
            <button
              key={sec.id}
              type="button"
              onClick={() => setActiveSection(sec.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-xs transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#0b1b3d] text-white'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{sec.label}</span>
            </button>
          );
        })}
      </div>

      {/* Section 1: General & Navigation Modules */}
      {activeSection === 'general' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 items-start">
          {/* Workspace Preferences */}
          <div className="bg-white border border-slate-200 rounded-sm p-4 space-y-4">
            <div className="border-b border-slate-100 pb-2.5">
              <h2 className="text-sm font-bold text-slate-900">Workspace Preferences</h2>
            </div>

            <div className="space-y-3">
              <div>
                <label
                  htmlFor="setting-fiscal-label"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Header Fiscal Period Label
                </label>
                <input
                  id="setting-fiscal-label"
                  type="text"
                  value={draft.fiscalPeriodLabel}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, fiscalPeriodLabel: e.target.value }))
                  }
                  placeholder="FY 2026 · Q3"
                  className="w-full text-xs px-3 py-2 bg-white border border-slate-300 rounded-sm focus:outline-none focus:ring-1 focus:ring-[#0b1b3d] font-mono"
                />
              </div>

              <div>
                <label
                  htmlFor="setting-startup-tab"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Default Startup Page
                </label>
                <select
                  id="setting-startup-tab"
                  value={draft.defaultStartupTab}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, defaultStartupTab: e.target.value }))
                  }
                  className="w-full text-xs px-3 py-2 bg-white border border-slate-300 rounded-sm focus:outline-none focus:ring-1 focus:ring-[#0b1b3d]"
                >
                  {VALID_STARTUP_TABS.map((tab) => (
                    <option key={tab} value={tab}>
                      {tab === 'Auto' ? 'Auto (Dashboard if data exists, else Excel Upload)' : tab}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="setting-operator-name"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Operator / Audit Name
                </label>
                <input
                  id="setting-operator-name"
                  type="text"
                  value={draft.operatorName}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, operatorName: e.target.value }))
                  }
                  placeholder="Mainetti Operations"
                  className="w-full text-xs px-3 py-2 bg-white border border-slate-300 rounded-sm focus:outline-none focus:ring-1 focus:ring-[#0b1b3d]"
                />
              </div>

              <div className="pt-1 flex items-center justify-between border-t border-slate-100">
                <div>
                  <div className="text-xs font-semibold text-slate-800">Sidebar Layout</div>
                  <div className="text-[11px] text-slate-500">
                    Currently {isSidebarCollapsed ? 'Collapsed' : 'Expanded'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onToggleSidebar}
                  className="px-3 py-1.5 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 rounded-sm transition-colors cursor-pointer whitespace-nowrap"
                >
                  {isSidebarCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
                </button>
              </div>
            </div>
          </div>

          {/* Sidebar Module Visibility Control */}
          <div className="bg-white border border-slate-200 rounded-sm p-4 space-y-3">
            <div className="border-b border-slate-100 pb-2.5 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Sidebar Module Visibility</h2>
              </div>
              <button
                type="button"
                onClick={handleShowAllModules}
                className="px-2.5 py-1 text-xs font-semibold text-[#0b1b3d] bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-xs cursor-pointer whitespace-nowrap shrink-0"
              >
                Show All
              </button>
            </div>

            <div className="divide-y divide-slate-100">
              {ALL_OPTIONAL_NAV_TABS.map((tab) => {
                const isVisible = !draft.hiddenNavTabs.includes(tab.id);
                return (
                  <div
                    key={tab.id}
                    className="py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-medium text-slate-800 truncate">{tab.label}</span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onNavigateTab(tab.id)}
                        className="px-2 py-1 text-[11px] font-medium text-slate-600 hover:text-[#0b1b3d] hover:bg-slate-100 rounded-xs cursor-pointer whitespace-nowrap"
                      >
                        Open
                      </button>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={isVisible}
                        aria-label={`Toggle ${tab.label} visibility`}
                        onClick={() => handleToggleModuleVisibility(tab.id)}
                        className={`px-2.5 py-1 text-[11px] font-semibold rounded-xs border transition-colors cursor-pointer flex items-center gap-1 whitespace-nowrap ${
                          isVisible
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                            : 'bg-slate-100 text-slate-500 border-slate-300 hover:bg-slate-200'
                        }`}
                      >
                        {isVisible ? (
                          <>
                            <Eye className="w-3 h-3" />
                            <span>Visible</span>
                          </>
                        ) : (
                          <>
                            <EyeOff className="w-3 h-3" />
                            <span>Hidden</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="text-[11px] text-slate-500 pt-1">
              Dashboard, TC Master, and App Setting remain pinned so core navigation is always accessible.
            </div>
          </div>
        </div>
      )}

      {/* Section 2: Theme & Fonts */}
      {activeSection === 'appearance' && (
        <ThemeCustomizerSection
          appearance={draft.appearance}
          hasUnsavedChanges={
            JSON.stringify(draft.appearance) !== JSON.stringify(settings.appearance)
          }
          onChangeAppearance={handleAppearanceDraftChange}
          onSaveTheme={handleSaveThemeOnly}
          onResetTheme={handleResetThemeOnly}
        />
      )}

      {/* Section 3: Workflow & SLA Rules */}
      {activeSection === 'workflow' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 items-start">
          {/* Declaration & Mass Balance Rules */}
          <div className="bg-white border border-slate-200 rounded-sm p-4 space-y-4">
            <div className="border-b border-slate-100 pb-2.5">
              <h2 className="text-sm font-bold text-slate-900">Compliance & Mass Balance Rules</h2>
            </div>

            <div className="space-y-3">
              <div>
                <label
                  htmlFor="setting-decl-days"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Declaration Overdue Alert Threshold (Days after Invoice Date)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="setting-decl-days"
                    type="number"
                    min={15}
                    max={365}
                    value={draft.declarationThresholdDays}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        declarationThresholdDays: Math.max(
                          15,
                          Math.min(365, Math.trunc(Number(e.target.value) || 90))
                        ),
                      }))
                    }
                    className="w-28 text-xs px-3 py-2 bg-white border border-slate-300 rounded-sm font-mono tabular-nums focus:outline-none focus:ring-1 focus:ring-[#0b1b3d]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({ ...prev, declarationThresholdDays: 90 }))
                    }
                    className={`px-2.5 py-1.5 text-xs font-semibold border rounded-xs cursor-pointer ${
                      draft.declarationThresholdDays === 90
                        ? 'bg-[#0b1b3d] text-white border-[#0b1b3d]'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    90 Days
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({ ...prev, declarationThresholdDays: 180 }))
                    }
                    className={`px-2.5 py-1.5 text-xs font-semibold border rounded-xs cursor-pointer ${
                      draft.declarationThresholdDays === 180
                        ? 'bg-[#0b1b3d] text-white border-[#0b1b3d]'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    180 Days
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="setting-loss-rate"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Mass Balance Standard Process Loss (%)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="setting-loss-rate"
                    type="number"
                    min={0}
                    max={40}
                    step={0.5}
                    value={draft.defaultLossRatePercent}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        defaultLossRatePercent: Math.max(
                          0,
                          Math.min(40, Number(e.target.value) || 0)
                        ),
                      }))
                    }
                    className="w-28 text-xs px-3 py-2 bg-white border border-slate-300 rounded-sm font-mono tabular-nums focus:outline-none focus:ring-1 focus:ring-[#0b1b3d]"
                  />
                  <span className="text-xs text-slate-500 font-mono">%</span>
                </div>
              </div>
            </div>
          </div>

          {/* TC Lead Time SLA Targets */}
          <div className="bg-white border border-slate-200 rounded-sm p-4 space-y-4">
            <div className="border-b border-slate-100 pb-2.5 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900">TC Lead Time SLA Thresholds</h2>
              </div>
              <button
                type="button"
                onClick={() => setSlaDraft(DEFAULT_SLA)}
                className="px-2.5 py-1 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-xs cursor-pointer whitespace-nowrap"
              >
                Reset SLA
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {[
                { key: 'totalSlaDays', label: 'Total SLA (Days)' },
                { key: 'warningDays', label: 'Warning (Days)' },
                { key: 's1Target', label: 'S1: Request → Doc' },
                { key: 's2Target', label: 'S2: Doc → Draft' },
                { key: 's3Target', label: 'S3: Draft → Confirm' },
                { key: 's4Target', label: 'S4: Confirm → Apply' },
                { key: 's5Target', label: 'S5: Apply → Final' },
              ].map((field) => (
                <div key={field.key}>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    {field.label}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={180}
                    value={slaDraft[field.key as keyof SlaSettings]}
                    onChange={(e) =>
                      setSlaDraft((prev) => ({
                        ...prev,
                        [field.key]: Math.max(1, Math.trunc(Number(e.target.value) || 1)),
                      }))
                    }
                    className="w-full text-xs px-2.5 py-1.5 bg-white border border-slate-300 rounded-sm font-mono tabular-nums focus:outline-none focus:ring-1 focus:ring-[#0b1b3d]"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Section 3: SQL Server Express & Sync */}
      {activeSection === 'database' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 items-start">
          <div className="bg-white border border-slate-200 rounded-sm p-4 space-y-4">
            <div className="border-b border-slate-100 pb-2.5 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900">SQL Server Express Connection</h2>
              </div>
              <button
                type="button"
                onClick={handleTestSql}
                disabled={isBusy}
                className="px-3 py-1.5 text-xs font-semibold bg-[#0b1b3d] hover:bg-[#162d59] text-white rounded-sm transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-60 whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isBusy ? 'animate-spin' : ''}`} />
                <span>Test & Init DB</span>
              </button>
            </div>

            <div
              className={`p-3 rounded-sm border text-xs ${
                sqlHealth?.connected
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                  : 'bg-amber-50 border-amber-300 text-amber-950'
              }`}
            >
              <div className="font-bold">
                {sqlHealth?.connected
                  ? 'Connected to SQL Server Express'
                  : sqlHealth?.configured
                  ? 'SQL Server Unreachable (Using Browser Fallback)'
                  : 'SQL Server Not Configured (Using Browser Storage)'}
              </div>
            </div>

            <div>
              <label
                htmlFor="setting-poll-interval"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                SQL Connection Keep-Alive Check Interval
              </label>
              <select
                id="setting-poll-interval"
                value={draft.sqlPollIntervalSeconds}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    sqlPollIntervalSeconds: Number(e.target.value),
                  }))
                }
                className="w-full text-xs px-3 py-2 bg-white border border-slate-300 rounded-sm focus:outline-none focus:ring-1 focus:ring-[#0b1b3d]"
              >
                <option value={15}>Every 15 seconds</option>
                <option value={30}>Every 30 seconds (Recommended)</option>
                <option value={60}>Every 60 seconds</option>
                <option value={120}>Every 120 seconds</option>
                <option value={0}>Manual Check Only</option>
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handlePushSql}
                disabled={!sqlHealth?.connected || isBusy || piData.length === 0}
                className="p-2.5 border border-slate-300 hover:border-blue-500 hover:bg-blue-50/40 rounded-sm text-left transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                <UploadCloud className="w-4 h-4 text-blue-700 shrink-0" />
                <div>
                  <div className="text-xs font-bold text-slate-800">Push Local → SQL</div>
                  <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                    {piData.length} PI records
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={handlePullSql}
                disabled={!sqlHealth?.connected || isBusy}
                className="p-2.5 border border-slate-300 hover:border-emerald-500 hover:bg-emerald-50/40 rounded-sm text-left transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                <Download className="w-4 h-4 text-emerald-700 shrink-0" />
                <div>
                  <div className="text-xs font-bold text-slate-800">Pull SQL → App</div>
                  <div className="text-[11px] text-slate-500">Refresh from SQL Server</div>
                </div>
              </button>

              <button
                type="button"
                onClick={handleSyncSettingsToSql}
                disabled={!sqlHealth?.connected || isBusy}
                className="p-2 border border-slate-300 hover:bg-slate-50 rounded-sm text-xs font-semibold text-slate-700 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Save App Settings → SQL
              </button>

              <button
                type="button"
                onClick={handleLoadSettingsFromSql}
                disabled={!sqlHealth?.connected || isBusy}
                className="p-2 border border-slate-300 hover:bg-slate-50 rounded-sm text-xs font-semibold text-slate-700 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Load App Settings ← SQL
              </button>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-sm p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Local PC .env Configuration</h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(ENV_TEMPLATE);
                  setCopiedEnv(true);
                  setTimeout(() => setCopiedEnv(false), 2000);
                }}
                className="px-2.5 py-1 text-xs font-semibold bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-xs cursor-pointer flex items-center gap-1 whitespace-nowrap"
              >
                {copiedEnv ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedEnv ? 'Copied' : 'Copy .env'}</span>
              </button>
            </div>

            <pre className="bg-slate-900 text-emerald-300 p-3 rounded-sm font-mono text-xs overflow-x-auto leading-relaxed">
              {ENV_TEMPLATE}
            </pre>

          </div>
        </div>
      )}

      {/* Section 4: Users & Security */}
      {activeSection === 'security' && (
        <div className="space-y-4">
          {/* Top Admin Summary Metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-white border border-slate-200 rounded-sm p-4 space-y-1">
              <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider flex items-center justify-between">
                <span>Total ERP Users</span>
                <Users className="w-4 h-4 text-[#0b1b3d]" />
              </div>
              <div className="text-2xl font-bold text-[#0b1b3d] font-mono">
                {teamUsers.length || 1} <span className="text-xs font-semibold text-emerald-600 font-sans">Active</span>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-sm p-4 space-y-1">
              <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider flex items-center justify-between">
                <span>Write-Enabled Users</span>
                <Shield className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="text-2xl font-bold text-emerald-700 font-mono">
                {teamUsers.length > 0
                  ? teamUsers.filter((u) => u.role === 'Admin' || u.permissions?.canWrite !== false).length
                  : 1}{' '}
                <span className="text-xs font-semibold text-slate-500 font-sans">Managed</span>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-sm p-4 space-y-1">
              <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider flex items-center justify-between">
                <span>Login Gate Status</span>
                <KeyRound className="w-4 h-4 text-amber-600" />
              </div>
              <div className="text-sm font-bold text-slate-900 pt-1">
                Active Session Secured
              </div>
            </div>
          </div>

          {/* Main Administration Grid: Left User Directory, Right Selected User & Permission Table */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Left Column: User Directory List & Add User */}
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-sm p-4 space-y-4">
              <div className="border-b border-slate-100 pb-2.5 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-[#0b1b3d]" />
                    <span>User Directory</span>
                  </h2>
                </div>
              </div>

              {/* Add Team Login Form (Admin Only) */}
              {authUser?.role === 'Admin' && (
                <form
                  onSubmit={handleCreateTeamUser}
                  className="p-3 bg-slate-50 border border-slate-200 rounded-sm space-y-2.5"
                  noValidate
                >
                  <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <UserPlus className="w-3.5 h-3.5 text-[#0b1b3d]" />
                    <span>+ New User Account</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label htmlFor="new-team-username" className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Username / Email
                      </label>
                      <input
                        id="new-team-username"
                        type="text"
                        value={newUsername}
                        onChange={(e) => setNewUsername(e.target.value)}
                        placeholder="operator.name"
                        className="w-full text-xs px-2.5 py-1.5 bg-white border border-slate-300 rounded-sm focus:outline-none focus:ring-1 focus:ring-[#0b1b3d]"
                      />
                    </div>
                    <div>
                      <label htmlFor="new-team-displayname" className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Display Name
                      </label>
                      <input
                        id="new-team-displayname"
                        type="text"
                        value={newDisplayName}
                        onChange={(e) => setNewDisplayName(e.target.value)}
                        placeholder="Full Name"
                        className="w-full text-xs px-2.5 py-1.5 bg-white border border-slate-300 rounded-sm focus:outline-none focus:ring-1 focus:ring-[#0b1b3d]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label htmlFor="new-team-role" className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Role
                      </label>
                      <select
                        id="new-team-role"
                        value={newUserRole}
                        onChange={(e) => setNewUserRole(e.target.value as 'Admin' | 'Manager' | 'Operator')}
                        className="w-full text-xs px-2.5 py-1.5 bg-white border border-slate-300 rounded-sm focus:outline-none focus:ring-1 focus:ring-[#0b1b3d]"
                      >
                        <option value="Operator">Operator</option>
                        <option value="Manager">Manager</option>
                        <option value="Admin">Admin</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="new-team-password" className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Password
                      </label>
                      <input
                        id="new-team-password"
                        type="password"
                        autoComplete="new-password"
                        value={newUserPassword}
                        onChange={(e) => setNewUserPassword(e.target.value)}
                        placeholder="Min 6 characters"
                        className="w-full text-xs px-2.5 py-1.5 bg-white border border-slate-300 rounded-sm focus:outline-none focus:ring-1 focus:ring-[#0b1b3d]"
                      />
                    </div>
                  </div>

                  <div className="text-[11px] text-slate-500 bg-white border border-slate-200 rounded-sm px-2.5 py-1.5">
                    Step 1: Create the user here. Right after creating, the user will be selected automatically so you can assign page permissions on the right.
                  </div>

                  <div className="pt-1">
                    <button
                      type="submit"
                      disabled={isCreatingUser}
                      className="w-full py-1.5 text-xs font-semibold bg-[#0b1b3d] hover:bg-[#162d59] text-white rounded-sm cursor-pointer disabled:opacity-60 flex items-center justify-center gap-1.5"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>{isCreatingUser ? 'Creating...' : 'Create User'}</span>
                    </button>
                  </div>
                </form>
              )}

              {/* User List Directory */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold text-slate-700 uppercase tracking-wide flex items-center justify-between">
                  <span>Select a User to Manage Access</span>
                  <span className="font-mono text-slate-500">{teamUsers.length}</span>
                </div>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-sm overflow-hidden">
                  {isLoadingUsers ? (
                    <div className="p-4 text-xs text-slate-500 text-center">Loading directory...</div>
                  ) : teamUsers.length === 0 ? (
                    <div className="p-4 text-xs text-slate-500 text-center">No user accounts found.</div>
                  ) : (
                    teamUsers.map((u) => {
                      const isSelf = authUser?.id === u.id;
                      const isSelected = selectedUserId === u.id;
                      return (
                        <div
                          key={u.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => selectUserForPermissions(u)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              selectUserForPermissions(u);
                            }
                          }}
                          className={`p-3 flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer border-l-4 ${
                            isSelected
                              ? 'bg-blue-50 border-l-[#0b1b3d]'
                              : 'border-l-transparent hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className={`w-8 h-8 rounded-full font-bold flex items-center justify-center text-xs shrink-0 ${
                                isSelected ? 'bg-[#0b1b3d] text-white' : 'bg-slate-200 text-slate-800'
                              }`}
                            >
                              {u.displayName.slice(0, 2).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <div className="font-bold text-slate-900 truncate flex items-center gap-1.5">
                                <span>{u.displayName}</span>
                                {isSelected && (
                                  <span className="px-1.5 py-0.5 bg-[#0b1b3d] text-white text-[10px] font-semibold rounded-xs">
                                    Selected
                                  </span>
                                )}
                                <span className="px-1.5 py-0.5 bg-emerald-100 text-emerald-800 text-[10px] font-semibold rounded-xs">
                                  Active
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500 truncate">
                                {u.username} · <strong className="text-[#0b1b3d]">{u.role}</strong>
                              </div>
                              <div className="text-[10px] text-slate-500 mt-0.5 font-medium">
                                {summarizeUserPermissions(u)}
                              </div>
                            </div>
                          </div>

                          {!isSelf && authUser?.role === 'Admin' && (
                            confirmDeleteUserId === u.id ? (
                              <div
                                className="flex items-center gap-1 shrink-0"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  onClick={() => handleConfirmDeleteTeamUser(u.id)}
                                  className="px-2 py-1 text-[10px] font-semibold bg-red-700 text-white rounded-xs cursor-pointer"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteUserId(null)}
                                  className="px-2 py-1 text-[10px] bg-white border text-slate-700 rounded-xs cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setConfirmDeleteUserId(u.id);
                                }}
                                className="px-2 py-1 text-[11px] text-red-700 hover:bg-red-50 rounded-xs border border-red-200 shrink-0 cursor-pointer"
                              >
                                Remove
                              </button>
                            )
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            {/* Right Column: Selected User Page Permission Manager & Active Session */}
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-sm p-4 space-y-4">
              <div className="border-b border-slate-100 pb-2.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <Shield className="w-4 h-4 text-[#0b1b3d]" />
                    <span>Selected User Page Permissions</span>
                  </h2>
                </div>
                {hasUnsavedPermissionChanges && selectedUser?.role !== 'Admin' && (
                  <span className="px-2 py-0.5 bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold rounded-xs">
                    Unsaved Changes
                  </span>
                )}
              </div>

              {/* Selected User Access Assignment Panel (Admin Only) */}
              {authUser?.role === 'Admin' && (
                <div className="space-y-3">
                  {!selectedUser ? (
                    <div className="p-6 bg-slate-50 border border-dashed border-slate-300 rounded-sm text-center text-xs text-slate-500">
                      Create or select a user from the User Directory to assign page permissions.
                    </div>
                  ) : (
                    <>
                      {newlyCreatedBannerUserId === selectedUser.id && (
                        <div className="p-2.5 bg-blue-50 border border-blue-300 rounded-sm text-xs font-semibold text-blue-900 flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-blue-700 shrink-0" />
                          <span>
                            Step 2: User &ldquo;{selectedUser.displayName}&rdquo; is created and selected below. Check the pages this user should access and click Save Permissions.
                          </span>
                        </div>
                      )}

                      <div className="bg-slate-50 border border-slate-200 rounded-sm p-3 flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                            Editing Permissions For
                          </div>
                          <div className="text-sm font-bold text-slate-900 flex flex-wrap items-center gap-1.5">
                            <span>{selectedUser.displayName}</span>
                            <span className="font-mono text-xs font-normal text-slate-500">
                              ({selectedUser.username})
                            </span>
                            <span className="px-1.5 py-0.5 bg-[#0b1b3d] text-white text-[10px] font-semibold rounded-xs">
                              {selectedUser.role}
                            </span>
                          </div>
                        </div>

                        {selectedUser.role !== 'Admin' ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleApplyPermissionPreset('full')}
                              className="px-2 py-1 text-[11px] font-semibold bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-300 rounded-xs cursor-pointer"
                            >
                              All Read &amp; Write
                            </button>
                            <button
                              type="button"
                              onClick={() => handleApplyPermissionPreset('readonly')}
                              className="px-2 py-1 text-[11px] font-semibold bg-white hover:bg-blue-50 text-blue-800 border border-blue-300 rounded-xs cursor-pointer"
                            >
                              All Read Only
                            </button>
                            <button
                              type="button"
                              onClick={() => handleApplyPermissionPreset('none')}
                              className="px-2 py-1 text-[11px] font-semibold bg-white hover:bg-red-50 text-red-700 border border-red-200 rounded-xs cursor-pointer"
                            >
                              Hide All
                            </button>
                          </div>
                        ) : (
                          <div className="flex flex-col items-end gap-0.5">
                            <span className="px-2.5 py-1 bg-emerald-100 text-emerald-900 border border-emerald-300 text-[11px] font-bold rounded-xs">
                              Full Access (Admin)
                            </span>
                            <span className="text-[10px] text-slate-500">
                              Select an Operator or Manager to change View / Hide.
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="border border-slate-200 rounded-sm overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-[#0b1b3d] text-white font-semibold">
                            <tr>
                              <th className="p-2.5 w-10">#</th>
                              <th className="p-2.5">ERP Page Name &amp; Module</th>
                              <th className="p-2.5 text-center w-28">View / Hide</th>
                              <th className="p-2.5 text-center w-16">Access</th>
                              <th className="p-2.5 text-center w-16">Read</th>
                              <th className="p-2.5 text-center w-16">Write</th>
                              <th className="p-2.5 text-center w-28">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 bg-white">
                            {PERMISSION_PAGES.map((page, idx) => {
                              const isLockedAdmin = selectedUser.role === 'Admin';
                              const perm: ModulePermission = isLockedAdmin
                                ? { visible: true, access: true, read: true, write: true }
                                : editingModules[page.id] || {
                                    visible: false,
                                    access: false,
                                    read: false,
                                    write: false,
                                  };
                              const isVisible = perm.visible !== false && perm.access && perm.read;
                              const status = getModulePermissionStatus(perm);
                              return (
                                <tr key={page.id} className="hover:bg-slate-50">
                                  <td className="p-2 font-mono text-slate-400">
                                    {String(idx + 1).padStart(2, '0')}
                                  </td>
                                  <td className="p-2 font-medium text-slate-800">{page.label}</td>
                                  <td className="p-2 text-center">
                                    <button
                                      type="button"
                                      disabled={isLockedAdmin}
                                      aria-label={`${page.label} ${isVisible ? 'Visible - click to Hide' : 'Hidden - click to View'}`}
                                      aria-pressed={isVisible}
                                      onClick={() =>
                                        handleToggleModulePermission(page.id, 'visible', !isVisible)
                                      }
                                      className={`inline-flex items-center justify-center gap-1 min-w-[76px] px-2 py-0.5 rounded-xs border text-[11px] font-semibold transition-colors ${
                                        isVisible
                                          ? 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                                          : 'bg-slate-100 text-slate-600 border-slate-300 hover:bg-slate-200'
                                      } ${isLockedAdmin ? 'opacity-65 cursor-not-allowed' : 'cursor-pointer'}`}
                                    >
                                      {isVisible ? (
                                        <>
                                          <Eye className="w-3 h-3 shrink-0" />
                                          <span>View</span>
                                        </>
                                      ) : (
                                        <>
                                          <EyeOff className="w-3 h-3 shrink-0" />
                                          <span>Hidden</span>
                                        </>
                                      )}
                                    </button>
                                  </td>
                                  <td className="p-2 text-center">
                                    <input
                                      type="checkbox"
                                      aria-label={`${page.label} Access`}
                                      checked={perm.access}
                                      disabled={isLockedAdmin}
                                      onChange={(e) =>
                                        handleToggleModulePermission(page.id, 'access', e.target.checked)
                                      }
                                      className="rounded border-slate-300 text-[#0b1b3d] focus:ring-[#0b1b3d] cursor-pointer disabled:opacity-60"
                                    />
                                  </td>
                                  <td className="p-2 text-center">
                                    <input
                                      type="checkbox"
                                      aria-label={`${page.label} Read`}
                                      checked={perm.read}
                                      disabled={isLockedAdmin}
                                      onChange={(e) =>
                                        handleToggleModulePermission(page.id, 'read', e.target.checked)
                                      }
                                      className="rounded border-slate-300 text-[#0b1b3d] focus:ring-[#0b1b3d] cursor-pointer disabled:opacity-60"
                                    />
                                  </td>
                                  <td className="p-2 text-center">
                                    <input
                                      type="checkbox"
                                      aria-label={`${page.label} Write`}
                                      checked={perm.write}
                                      disabled={isLockedAdmin}
                                      onChange={(e) =>
                                        handleToggleModulePermission(page.id, 'write', e.target.checked)
                                      }
                                      className="rounded border-slate-300 text-[#0b1b3d] focus:ring-[#0b1b3d] cursor-pointer disabled:opacity-60"
                                    />
                                  </td>
                                  <td className="p-2 text-center">
                                    {status === 'read_write' ? (
                                      <span className="px-2 py-0.5 bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold rounded-xs whitespace-nowrap">
                                        Read &amp; Write
                                      </span>
                                    ) : status === 'read_only' ? (
                                      <span className="px-2 py-0.5 bg-blue-50 text-blue-800 border border-blue-200 text-[10px] font-bold rounded-xs whitespace-nowrap">
                                        Read Only
                                      </span>
                                    ) : (
                                      <span className="px-2 py-0.5 bg-slate-100 text-slate-600 border border-slate-200 text-[10px] font-bold rounded-xs whitespace-nowrap">
                                        Hidden
                                      </span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                            <tr className="bg-slate-50/70">
                              <td className="p-2 font-mono text-slate-400">
                                {String(PERMISSION_PAGES.length + 1).padStart(2, '0')}
                              </td>
                              <td className="p-2 font-medium text-slate-600">Dashboard (Home)</td>
                              <td className="p-2 text-center">
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-slate-200/80 text-slate-700 text-[10px] font-semibold rounded-xs whitespace-nowrap">
                                  <Eye className="w-3 h-3 shrink-0" />
                                  <span>Always View</span>
                                </span>
                              </td>
                              <td className="p-2 text-center text-slate-400">✓</td>
                              <td className="p-2 text-center text-slate-400">✓</td>
                              <td className="p-2 text-center text-slate-400">—</td>
                              <td className="p-2 text-center">
                                <span className="px-2 py-0.5 bg-slate-200 text-slate-700 text-[10px] font-semibold rounded-xs whitespace-nowrap">
                                  Always On
                                </span>
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>

                      {selectedUser.role !== 'Admin' && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <span className="text-[11px] text-slate-500">
                            Changes apply to <strong>{selectedUser.displayName}</strong> on login or page refresh.
                          </span>
                          <button
                            type="button"
                            onClick={handleSaveSelectedUserPermissions}
                            disabled={isSavingPermissions || !hasUnsavedPermissionChanges}
                            className="px-4 py-1.5 text-xs font-bold bg-[#0b1b3d] hover:bg-[#162d59] text-white rounded-sm cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>
                              {isSavingPermissions
                                ? 'Saving...'
                                : `Save Permissions for ${selectedUser.displayName}`}
                            </span>
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* Active Session Card */}
              <div className="bg-slate-50 border border-slate-200 rounded-sm p-3 space-y-2">
                <div className="text-xs font-bold text-slate-800 flex items-center justify-between">
                  <span>Current Active Session</span>
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="px-2.5 py-1 text-xs font-semibold text-red-700 bg-white hover:bg-red-50 border border-red-300 rounded-xs cursor-pointer flex items-center gap-1"
                  >
                    <LogOut className="w-3 h-3" />
                    <span>Sign Out</span>
                  </button>
                </div>
                {authUser && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    <div>
                      <div className="text-[10px] text-slate-500">Name</div>
                      <div className="font-semibold text-slate-900 truncate">{authUser.displayName}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500">Username</div>
                      <div className="font-mono text-slate-800 truncate">{authUser.username}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500">Role</div>
                      <div className="font-semibold text-[#0b1b3d]">{authUser.role}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500">Permissions</div>
                      <div className="font-semibold text-emerald-700">
                        {summarizeUserPermissions(authUser)}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Password Change Form */}
              <form onSubmit={handleChangeMyPassword} className="bg-slate-50 border border-slate-200 rounded-sm p-3 space-y-3" noValidate>
                <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-[#0b1b3d]" />
                  <span>Update Password for Current Account</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="password"
                    placeholder="Current Password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="text-xs px-2.5 py-1.5 bg-white border border-slate-300 rounded-sm focus:outline-none focus:ring-1 focus:ring-[#0b1b3d]"
                  />
                  <input
                    type="password"
                    placeholder="New Password (min 6)"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="text-xs px-2.5 py-1.5 bg-white border border-slate-300 rounded-sm focus:outline-none focus:ring-1 focus:ring-[#0b1b3d]"
                  />
                  <input
                    type="password"
                    placeholder="Confirm Password"
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    className="text-xs px-2.5 py-1.5 bg-white border border-slate-300 rounded-sm focus:outline-none focus:ring-1 focus:ring-[#0b1b3d]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isUpdatingPassword}
                  className="px-3 py-1.5 text-xs font-semibold bg-[#0b1b3d] hover:bg-[#162d59] text-white rounded-sm cursor-pointer disabled:opacity-60"
                >
                  {isUpdatingPassword ? 'Updating...' : 'Update Password'}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Section 5: Company Branding & Document Assets */}
      {activeSection === 'branding' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 items-start">
          {/* Company Logo */}
          <div className="bg-white border border-slate-200 rounded-sm p-4 space-y-3">
            <div className="border-b border-slate-100 pb-2.5">
              <h2 className="text-sm font-bold text-slate-900">Company Logo</h2>
            </div>

            <div className="h-36 bg-slate-50 border border-slate-200 rounded-sm flex items-center justify-center p-3">
              {logoPreview ? (
                <img
                  src={logoPreview}
                  alt="Company Logo Preview"
                  className="max-h-full max-w-full object-contain"
                />
              ) : (
                <span className="text-xs text-slate-400">No logo loaded</span>
              )}
            </div>

            <input
              ref={logoInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                handleUploadAsset(e.target.files?.[0], 'logo');
                e.target.value = '';
              }}
            />

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => logoInputRef.current?.click()}
                className="px-3 py-1.5 text-xs font-semibold bg-[#0b1b3d] hover:bg-[#162d59] text-white rounded-sm cursor-pointer flex items-center gap-1.5"
              >
                <UploadCloud className="w-3.5 h-3.5" />
                <span>Upload Logo</span>
              </button>
              <button
                type="button"
                onClick={() => handleResetAsset('logo')}
                className="px-3 py-1.5 text-xs font-semibold bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-sm cursor-pointer flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Default</span>
              </button>
            </div>
          </div>

          {/* Seal & Signature */}
          <div className="bg-white border border-slate-200 rounded-sm p-4 space-y-3">
            <div className="border-b border-slate-100 pb-2.5">
              <h2 className="text-sm font-bold text-slate-900">Authorized Seal & Signature</h2>
            </div>

            <div className="h-36 bg-slate-50 border border-slate-200 rounded-sm flex items-center justify-center p-3">
              {sealPreview ? (
                <img
                  src={sealPreview}
                  alt="Authorized Seal and Signature Preview"
                  className="max-h-full max-w-full object-contain"
                />
              ) : (
                <span className="text-xs text-slate-400">No signature loaded</span>
              )}
            </div>

            <input
              ref={sealInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                handleUploadAsset(e.target.files?.[0], 'seal');
                e.target.value = '';
              }}
            />

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => sealInputRef.current?.click()}
                className="px-3 py-1.5 text-xs font-semibold bg-[#0b1b3d] hover:bg-[#162d59] text-white rounded-sm cursor-pointer flex items-center gap-1.5"
              >
                <UploadCloud className="w-3.5 h-3.5" />
                <span>Upload Seal / Sign</span>
              </button>
              <button
                type="button"
                onClick={() => handleResetAsset('seal')}
                className="px-3 py-1.5 text-xs font-semibold bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-sm cursor-pointer flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Default</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Section 5: Data Backup, Restore & Maintenance */}
      {activeSection === 'backup' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 items-start">
          <div className="bg-white border border-slate-200 rounded-sm p-4 space-y-4">
            <div className="border-b border-slate-100 pb-2.5">
              <h2 className="text-sm font-bold text-slate-900">Full App Backup & Restore</h2>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center border border-slate-200 rounded-sm p-2.5 bg-slate-50">
              <div>
                <div className="text-base font-bold font-mono tabular-nums text-slate-900">
                  {piData.length}
                </div>
                <div className="text-[11px] text-slate-500">PI Records</div>
              </div>
              <div>
                <div className="text-base font-bold font-mono tabular-nums text-slate-900">
                  {mbCounts.purchases}
                </div>
                <div className="text-[11px] text-slate-500">Purchase TCs</div>
              </div>
              <div>
                <div className="text-base font-bold font-mono tabular-nums text-slate-900">
                  {mbCounts.ledger}
                </div>
                <div className="text-[11px] text-slate-500">MB Entries</div>
              </div>
            </div>

            <input
              ref={backupInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                handleRestoreBackupFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadBackup}
                className="px-3.5 py-2 text-xs font-semibold bg-[#0b1b3d] hover:bg-[#162d59] text-white rounded-sm cursor-pointer flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Full Backup (.json)</span>
              </button>

              <button
                type="button"
                onClick={() => backupInputRef.current?.click()}
                className="px-3.5 py-2 text-xs font-semibold bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 rounded-sm cursor-pointer flex items-center gap-1.5"
              >
                <UploadCloud className="w-3.5 h-3.5 text-blue-700" />
                <span>Restore Backup (.json)</span>
              </button>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-sm p-4 space-y-3">
            <div className="border-b border-slate-100 pb-2.5">
              <h2 className="text-sm font-bold text-slate-900">Storage & Layout Maintenance</h2>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 py-1.5 border-b border-slate-100">
                <div>
                  <div className="text-xs font-semibold text-slate-800">
                    Reset Table Column Layouts
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {isAdmin
                      ? 'Applies default column order and visibility across all users.'
                      : 'Managed by Admin only.'}
                  </div>
                </div>
                {isAdmin ? (
                  <button
                    type="button"
                    onClick={handleResetColumns}
                    className="px-3 py-1.5 text-xs font-semibold bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-sm cursor-pointer whitespace-nowrap"
                  >
                    Reset Columns
                  </button>
                ) : (
                  <span className="px-2.5 py-1 text-[11px] font-semibold bg-slate-100 text-slate-500 border border-slate-200 rounded-sm">
                    Admin Only
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 py-1.5 border-b border-slate-100">
                <div>
                  <div className="text-xs font-semibold text-slate-800">
                    Clear Delivery Challan Cache
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleClearDeliveryCache}
                  className="px-3 py-1.5 text-xs font-semibold bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-sm cursor-pointer whitespace-nowrap"
                >
                  Clear Cache
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <div>
                  <div className="text-xs font-semibold text-red-800">
                    Clear All PI Records
                  </div>
                </div>

                {confirmAction === 'clear_pis' ? (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={handleConfirmClearPis}
                      className="px-2.5 py-1.5 text-xs font-semibold bg-red-700 hover:bg-red-800 text-white rounded-sm cursor-pointer whitespace-nowrap"
                    >
                      Confirm Clear
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmAction(null)}
                      className="px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 rounded-sm cursor-pointer whitespace-nowrap"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={piData.length === 0}
                    onClick={() => setConfirmAction('clear_pis')}
                    className="px-3 py-1.5 text-xs font-semibold bg-red-50 hover:bg-red-100 text-red-800 border border-red-300 rounded-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1 whitespace-nowrap shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Clear PIs</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
