import React, { useState, useEffect } from 'react';
import {
  Lock,
  User,
  Eye,
  EyeOff,
  AlertCircle,
  Loader2,
  Database,
  ShieldCheck,
  TrendingUp,
  FileText,
  MapPin,
  LogIn,
} from 'lucide-react';
import {
  AuthStatusInfo,
  AuthUser,
  SqlHealthStatus,
  loginWithCredentialsApi,
  setupInitialAdminApi,
} from '../utils/sqlApiClient';
import { getMainettiLogo } from '../assets/mainettiLogoData';

interface LoginViewProps {
  authStatus: AuthStatusInfo | null;
  sqlHealth: SqlHealthStatus | null;
  onAuthenticated: (result: { token: string; user: AuthUser }) => void;
}

interface MainettiMarkProps {
  logoSrc: string;
}

const MainettiMarkWhite: React.FC<MainettiMarkProps> = ({ logoSrc }) => (
  <div className="inline-flex flex-col items-start select-none">
    {logoSrc ? (
      <img
        src={logoSrc}
        alt="Mainetti"
        referrerPolicy="no-referrer"
        className="h-10 w-auto object-contain brightness-0 invert"
      />
    ) : (
      <svg
        viewBox="0 0 120 44"
        className="h-9 w-auto"
        aria-hidden="true"
      >
        <rect x="6" y="21" width="8" height="17" fill="#d81b28" />
        <rect x="33" y="4" width="8" height="34" fill="#d81b28" />
        <rect x="57" y="4" width="8" height="34" fill="#d81b28" />
        <polygon points="71,4 80,4 102,38 93,38" fill="#d81b28" />
      </svg>
    )}
    <span className="mt-1 text-xs font-semibold tracking-[0.42em] text-slate-200 uppercase">
      MAINETTI
    </span>
  </div>
);

const MainettiMarkDark: React.FC<MainettiMarkProps> = ({ logoSrc }) => (
  <div className="inline-flex flex-col items-center select-none">
    {logoSrc ? (
      <img
        src={logoSrc}
        alt="Mainetti"
        referrerPolicy="no-referrer"
        className="h-12 w-auto object-contain"
      />
    ) : (
      <svg
        viewBox="0 0 120 44"
        className="h-11 w-auto"
        aria-hidden="true"
      >
        <rect x="6" y="21" width="8" height="17" fill="#d81b28" />
        <rect x="33" y="4" width="8" height="34" fill="#d81b28" />
        <rect x="57" y="4" width="8" height="34" fill="#d81b28" />
        <polygon points="71,4 80,4 102,38 93,38" fill="#d81b28" />
      </svg>
    )}
  </div>
);

export const LoginView: React.FC<LoginViewProps> = ({
  authStatus,
  sqlHealth,
  onAuthenticated,
}) => {
  const isUninitialized = authStatus !== null && !authStatus.initialized;

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [logoSrc, setLogoSrc] = useState<string>(() => getMainettiLogo());

  useEffect(() => {
    const handleStorage = () => {
      setLogoSrc(getMainettiLogo());
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    setErrorMsg(null);
    const trimmedUser = username.trim();
    if (!trimmedUser) {
      setErrorMsg('Please enter your username.');
      return;
    }
    if (!password) {
      setErrorMsg('Please enter your password.');
      return;
    }

    setIsSubmitting(true);
    try {
      if (isUninitialized) {
        const res = await setupInitialAdminApi({
          username: trimmedUser,
          displayName: trimmedUser,
          password,
        });
        if (!res.ok) {
          setErrorMsg(res.error);
          return;
        }
        onAuthenticated({ token: res.token, user: res.user });
      } else {
        const res = await loginWithCredentialsApi({
          username: trimmedUser,
          password,
        });
        if (!res.ok) {
          setErrorMsg(res.error);
          return;
        }
        onAuthenticated({ token: res.token, user: res.user });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#eef2f8] text-slate-900 flex flex-col lg:flex-row font-sans">
      {/* Desktop Right-Side Architectural Diagonal Backdrop */}
      <div
        className="hidden lg:block absolute inset-y-0 right-0 w-[48%] overflow-hidden bg-gradient-to-br from-[#e7edf6] via-[#f4f7fb] to-[#e9eef6] pointer-events-none select-none"
        aria-hidden="true"
      >
        <div className="absolute -top-28 -right-12 w-72 h-[540px] bg-white/75 rotate-[38deg]" />
        <div className="absolute -top-32 right-24 w-14 h-[520px] bg-gradient-to-b from-[#c81624] via-[#ae101d] to-[#8f0b15] rotate-[38deg] shadow-md" />
        <div className="absolute -top-24 right-44 w-12 h-[480px] bg-[#dbe3f0]/80 rotate-[38deg]" />
        <div className="absolute -bottom-32 right-12 w-80 h-80 bg-white/50 rotate-[38deg]" />
      </div>

      {/* Desktop Center Factory, Film Rolls & Sustainability Scene (cropped safely before card edge) */}
      <div
        className="hidden lg:block absolute inset-y-0 left-0 w-[57.8%] min-[1380px]:w-[63%] 2xl:w-[58%] overflow-hidden pointer-events-none select-none"
        aria-hidden="true"
      >
        <img
          src="/assets/aistudio/image_93f34bd0.png"
          alt=""
          referrerPolicy="no-referrer"
          className="h-full w-screen max-w-none object-cover object-left"
        />
        <div className="absolute inset-y-0 right-0 w-10 bg-gradient-to-r from-transparent to-[#e9eef6]" />
      </div>

      {/* Desktop Left Navy Curved Brand Panel */}
      <aside className="relative z-10 hidden lg:flex lg:w-[46%] xl:w-[47%] min-h-screen flex-col justify-between px-10 xl:px-14 py-9 text-white shrink-0">
        {/* Sweeping Curved Navy Background + Red/White Swoosh */}
        <svg
          viewBox="0 0 1000 1000"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full pointer-events-none select-none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="mainettiNavyGrad" x1="0%" y1="0%" x2="90%" y2="100%">
              <stop offset="0%" stopColor="#071b4d" />
              <stop offset="55%" stopColor="#05143b" />
              <stop offset="100%" stopColor="#030d29" />
            </linearGradient>
            <linearGradient id="mainettiRibbonRed" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#d91b28" />
              <stop offset="100%" stopColor="#990d17" />
            </linearGradient>
          </defs>

          {/* Main Navy Curved Silhouette (covers 44% upper-mid, recesses cleanly for film rolls, sweeps out at bottom) */}
          <path
            d="M 0,0 L 760,0 C 985,205 975,455 770,665 C 635,805 695,910 960,1000 L 0,1000 Z"
            fill="url(#mainettiNavyGrad)"
          />

          {/* Subtle Concentric Light-Navy Arc Accent */}
          <path
            d="M 0,945 Q 340,880 730,975"
            fill="none"
            stroke="#1a3a7a"
            strokeOpacity="0.35"
            strokeWidth="3"
          />
          <path
            d="M 0,970 Q 370,910 820,992"
            fill="none"
            stroke="#244b96"
            strokeOpacity="0.25"
            strokeWidth="2"
          />

          {/* Bottom-Left Red & White Ribbon Swoosh */}
          <path
            d="M 0,765 C 180,795 360,855 570,930 C 370,890 190,855 0,835 Z"
            fill="url(#mainettiRibbonRed)"
          />
          <path
            d="M 0,835 C 190,855 370,890 570,930 C 350,905 170,892 0,890 Z"
            fill="#ffffff"
          />
        </svg>

        {/* Subtle World Map Silhouette in Lower-Center Navy Zone */}
        <svg
          viewBox="0 0 360 170"
          className="absolute bottom-14 right-[20%] w-64 h-32 text-blue-400/15 pointer-events-none select-none"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M28,44 L62,36 L82,52 L70,74 L48,80 L30,66 Z M76,84 L104,96 L96,136 L74,142 L68,112 Z M152,32 L195,26 L212,48 L184,64 L156,56 Z M162,72 L206,74 L214,116 L186,134 L164,104 Z M218,30 L302,24 L322,64 L288,88 L232,80 Z M280,104 L320,108 L324,136 L286,138 Z" />
        </svg>

        {/* Top & Middle Brand Copy */}
        <div className="relative z-10 max-w-md space-y-6">
          <MainettiMarkWhite logoSrc={logoSrc} />

          <div className="space-y-3 pt-2">
            <div>
              <div className="text-base xl:text-lg font-bold tracking-tight text-white">
                Mainetti Packaging Bangladesh Pvt. Ltd.
              </div>
              <div className="mt-1.5 h-0.5 w-16 bg-[#d81b28]" />
            </div>

            <h1 className="text-3xl xl:text-[34px] font-bold leading-tight tracking-tight text-white text-balance">
              <span className="text-[#ef2330]">TC</span> Management Console
            </h1>

            <p className="text-sm font-semibold text-slate-100 tracking-wide">
              Track <span className="mx-1.5 text-slate-400">•</span> Monitor{' '}
              <span className="mx-1.5 text-slate-400">•</span> Manage
            </p>

            <p className="text-xs xl:text-[13px] text-slate-200/90 leading-relaxed max-w-sm">
              Centralized workspace for PI certificate tracking, commercial and CS follow-up workflows, mass balance reconciliation, and declaration compliance.
            </p>
          </div>

          <ul className="space-y-3.5 pt-2 text-xs xl:text-[13px] text-slate-100">
            <li className="flex items-center gap-3.5">
              <span className="w-9 h-9 rounded-full bg-white/10 border border-white/25 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4 text-white" />
              </span>
              <span className="leading-snug">
                Automated TC workflow with SLA alerts
              </span>
            </li>
            <li className="flex items-center gap-3.5">
              <span className="w-9 h-9 rounded-full bg-white/10 border border-white/25 flex items-center justify-center shrink-0">
                <TrendingUp className="w-4 h-4 text-white" />
              </span>
              <span className="leading-snug">
                RCS &amp; GRS mass balance stock ledger
              </span>
            </li>
            <li className="flex items-center gap-3.5">
              <span className="w-9 h-9 rounded-full bg-white/10 border border-white/25 flex items-center justify-center shrink-0">
                <FileText className="w-4 h-4 text-white" />
              </span>
              <span className="leading-snug">
                Local SQL Server Express with high performance
              </span>
            </li>
          </ul>
        </div>

        {/* Bottom Facility Address */}
        <div className="relative z-10 flex items-center gap-2 text-xs text-slate-200 pt-6">
          <MapPin className="w-4 h-4 text-slate-300 shrink-0" />
          <span>Vatarkhola, Naogaon Bazar, Dhamrai, Dhaka</span>
        </div>
      </aside>

      {/* Mobile Top Brand Banner */}
      <div className="lg:hidden bg-[#061844] text-white px-5 py-5 border-b-4 border-[#b81420] flex items-center justify-between gap-3">
        <div>
          <div className="text-sm font-bold tracking-tight">
            Mainetti Packaging Bangladesh Pvt. Ltd.
          </div>
          <div className="text-xs font-semibold text-slate-200 mt-0.5">
            <span className="text-[#ff4d57]">TC</span> Management Console
          </div>
        </div>
        <span className="text-[11px] font-mono tracking-widest text-slate-300 uppercase">
          MAINETTI
        </span>
      </div>

      {/* Right Floating Login Card */}
      <main className="relative z-20 flex-1 flex items-center justify-center lg:justify-end px-4 py-8 sm:px-8 lg:pr-[4.5%]">
        <div className="w-full max-w-[465px] min-[1380px]:max-w-[485px] bg-white rounded-2xl overflow-hidden border border-slate-200/90 shadow-[0_20px_50px_rgba(6,24,68,0.16)]">
          <div className="h-1.5 w-full bg-gradient-to-r from-[#b81420] via-[#d01926] to-[#9b0d17]" />
          <div className="p-6 sm:p-8 space-y-5">
            {/* Card Header */}
          <div className="flex flex-col items-center text-center space-y-2.5 pb-4 border-b border-red-100">
            <MainettiMarkDark logoSrc={logoSrc} />

            <div className="space-y-1">
              <h2 className="text-2xl font-bold text-[#081b4b] tracking-tight">
                {authStatus === null ? 'Checking Access...' : 'Welcome Back!'}
              </h2>
              <p className="text-xs text-slate-600">
                {authStatus === null
                  ? 'Verifying server session readiness.'
                  : 'Enter your username and password to continue.'}
              </p>
            </div>
          </div>

          {authStatus === null ? (
            <div className="py-10 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-5 h-5 animate-spin text-[#081b4b]" />
              <span>Connecting to console backend...</span>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              {errorMsg && (
                <div
                  role="alert"
                  className="p-3 bg-red-50 border border-red-300 rounded-lg text-xs font-medium text-red-900 flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="login-username"
                  className="flex items-center gap-1.5 text-xs font-bold text-[#081b4b] mb-1.5"
                >
                  <User className="w-3.5 h-3.5 text-[#081b4b]" />
                  <span>Username</span>
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="login-username"
                    type="text"
                    autoComplete="username"
                    autoFocus
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Enter username"
                    className="w-full text-xs pl-9 pr-3 py-2.5 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#081b4b] focus:border-[#081b4b]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="flex items-center gap-1.5 text-xs font-bold text-[#081b4b] mb-1.5"
                >
                  <Lock className="w-3.5 h-3.5 text-[#081b4b]" />
                  <span>Password</span>
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="w-full text-xs pl-9 pr-9 py-2.5 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#081b4b] focus:border-[#081b4b]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-2.5 px-4 bg-gradient-to-r from-[#b81420] to-[#9a0d17] hover:from-[#a1101b] hover:to-[#820912] text-white text-sm font-semibold rounded-lg shadow-sm transition-all cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Signing In...</span>
                  </>
                ) : (
                  <>
                    <LogIn className="w-4 h-4" />
                    <span>Sign In</span>
                  </>
                )}
              </button>
            </form>
          )}

          {/* Organization Footer */}
          <div className="pt-1 space-y-2.5">
            <div className="flex items-center gap-3 text-[10px] font-semibold tracking-[0.18em] text-slate-400 uppercase">
              <span className="h-px flex-1 bg-slate-200" />
              <span>Organization</span>
              <span className="h-px flex-1 bg-slate-200" />
            </div>

            <div className="flex items-center justify-between text-xs text-slate-700 font-medium">
              <div className="flex items-center gap-1.5">
                <Database className="w-3.5 h-3.5 text-[#081b4b]" />
                <span>
                  {sqlHealth?.connected
                    ? `SQL Server · ${sqlHealth.database || 'mainetti_tc_db'}`
                    : 'Local Session Storage'}
                </span>
              </div>
              <span className="font-mono text-[11px] font-semibold text-slate-600">
                Mainetti TC
              </span>
            </div>
          </div>
          </div>
        </div>
      </main>
    </div>
  );
};
