import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LayoutDashboard, Database, LogOut, Menu, X, Settings, ChevronDown, User, FileText, BarChart3, Mail, Zap } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import VoiceAssistant from './VoiceAssistant';
import { useState, useEffect, useRef } from 'react';

interface LayoutProps {
  children: React.ReactNode;
}

export default function Layout({ children }: LayoutProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const { logout, user } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [channelsOpen, setChannelsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const channelsRef = useRef<HTMLDivElement>(null);
  const settingsRef = useRef<HTMLDivElement>(null);

  // Handle scroll for header effect
  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 10);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Close mobile menu on route change
  useEffect(() => {
    setMobileMenuOpen(false);
    setChannelsOpen(false);
    setSettingsOpen(false);
  }, [location.pathname]);

  // Close dropdowns when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (channelsRef.current && !channelsRef.current.contains(event.target as Node)) {
        setChannelsOpen(false);
      }
      if (settingsRef.current && !settingsRef.current.contains(event.target as Node)) {
        setSettingsOpen(false);
      }
    };

    if (channelsOpen || settingsOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [channelsOpen, settingsOpen]);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const initials = (user?.name || user?.email || 'U')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

  const dashboardNavigation = [
    {
      name: 'Analytics',
      href: '/analytics',
      icon: BarChart3,
      description: 'Revenue insights'
    },
  ];

  const channelsNavigation = [
    {
      name: 'Inbox',
      href: '/email',
      icon: Mail,
      description: 'Sales assistant'
    },
    {
      name: 'Channels',
      href: '/channels',
      icon: Zap,
      description: 'Channel setup'
    },
  ];

  const quotesNavigation = [
    {
      name: 'Quotes',
      href: '/quotes',
      icon: FileText,
      description: 'Manage quotes'
    },
  ];

  const configureNavigation = [
    {
      name: 'Configure Docuscout',
      href: '/rules',
      icon: Database,
      description: 'Business logic'
    },
  ];

  const channelsActive = channelsNavigation.some(item => location.pathname === item.href);
  const dashboardActive = location.pathname === '/dashboard';
  const quotesActive = location.pathname === '/quotes';

  // Settings submenu items
  const settingsNavigation = [
    {
      name: 'My Profile',
      href: '/profile',
      icon: User,
      description: 'Account settings'
    },
    {
      name: 'Billing',
      href: '/settings',
      icon: Settings,
      description: 'Billing & preferences'
    },
  ];

  return (
    <div className="min-h-screen relative">
      {/* Animated gradient background */}
      <div className="gradient-mesh" />

      {/* Header - Apple 2030 Style with Dynamic Effects - Mobile Optimized */}
      <header
        className={`
          sticky top-0 z-30 transition-all duration-300 safe-top
          ${scrolled
            ? 'backdrop-blur-3xl bg-white/90-900/5'
            : 'backdrop-blur-2xl bg-white/80'
          }
          border-b border-gray-200/50
        `}
      >
        <div className="w-full px-3 sm:px-4 md:px-6 lg:px-12 xl:px-16 2xl:px-24">
          <div className="flex items-center justify-between h-14 sm:h-14 md:h-14 lg:h-14">
            {/* Logo - Ultra Minimalist with Fluid Typography - Mobile Optimized */}
            <Link to="/dashboard" className="flex items-center group no-select tap-target z-50">
              <span className="text-[14px] sm:text-[16px] md:text-[17px] font-semibold tracking-tight text-gray-900">
                DocuScout
              </span>
            </Link>

            {/* Desktop Navigation - 2030 Spatial Design */}
            <nav className="hidden lg:flex items-center gap-1.5">
              <Link to="/dashboard" className="group relative">
                <div
                  className={`
                    relative flex items-center gap-2.5 px-4 py-2 rounded-full text-[13px] font-medium tracking-tight transition-all duration-500 ease-out gpu-accelerated
                    ${dashboardActive ? 'text-white' : 'text-gray-600 hover:text-gray-900'}
                  `}
                >
                  {dashboardActive && (
                    <div className="absolute inset-0 bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 rounded-full gpu-accelerated" />
                  )}
                  {!dashboardActive && (
                    <div className="absolute inset-0 bg-gray-100/0 group-hover:bg-gray-100/80 rounded-full transition-all duration-300 gpu-accelerated" />
                  )}
                  <LayoutDashboard className="w-4 h-4 relative z-10" strokeWidth={2.5} />
                  <span className="hidden xl:inline relative z-10 font-semibold">Dashboard</span>
                </div>
              </Link>

              <Link to="/quotes" className="group relative">
                <div
                  className={`
                    relative flex items-center gap-2.5 px-4 py-2 rounded-full text-[13px] font-medium tracking-tight transition-all duration-500 ease-out gpu-accelerated
                    ${quotesActive ? 'text-white' : 'text-gray-600 hover:text-gray-900'}
                  `}
                >
                  {quotesActive && (
                    <div className="absolute inset-0 bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 rounded-full gpu-accelerated" />
                  )}
                  {!quotesActive && (
                    <div className="absolute inset-0 bg-gray-100/0 group-hover:bg-gray-100/80 rounded-full transition-all duration-300 gpu-accelerated" />
                  )}
                  <FileText className="w-4 h-4 relative z-10" strokeWidth={2.5} />
                  <span className="hidden xl:inline relative z-10 font-semibold">Quotes</span>
                </div>
              </Link>

              <div ref={channelsRef} className="relative">
                <button
                  onClick={() => {
                    setChannelsOpen(!channelsOpen);
                    setSettingsOpen(false);
                  }}
                  className="group relative"
                >
                  <div
                    className={`
                      relative flex items-center gap-2 px-4 py-2 rounded-full text-[13px] font-medium tracking-tight transition-all duration-500 ease-out gpu-accelerated
                      ${channelsOpen || channelsActive ? 'text-white' : 'text-gray-600 hover:text-gray-900'}
                    `}
                  >
                    {(channelsOpen || channelsActive) && (
                      <div className="absolute inset-0 bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 rounded-full gpu-accelerated" />
                    )}
                    {!channelsOpen && !channelsActive && (
                      <div className="absolute inset-0 bg-gray-100/0 group-hover:bg-gray-100/80 rounded-full transition-all duration-300 gpu-accelerated" />
                    )}
                    <Zap className="w-4 h-4 relative z-10" strokeWidth={2.5} />
                    <span className="hidden xl:inline relative z-10 font-semibold">Channels</span>
                    <ChevronDown className={`w-3.5 h-3.5 relative z-10 transition-all duration-300 ${channelsOpen ? 'rotate-180' : ''}`} strokeWidth={2.5} />
                  </div>
                </button>

                {channelsOpen && (
                  <div className="absolute top-full left-0 mt-2 w-56 bg-white/95 backdrop-blur-3xl border border-gray-200/50 rounded-2xl-900/10 overflow-hidden z-50 animate-in fade-in slide-in-from-top-2 duration-200">
                    <div className="py-2">
                      {channelsNavigation.map((item) => {
                        const isActive = location.pathname === item.href;
                        const Icon = item.icon;
                        return (
                          <Link
                            key={item.name}
                            to={item.href}
                            className={`flex items-center gap-3 px-4 py-2.5 text-[13px] font-medium transition-all duration-200 ${isActive ? 'bg-gray-900 text-white' : 'text-gray-700 hover:bg-gray-100'}`}
                          >
                            <Icon className="w-4 h-4 flex-shrink-0" strokeWidth={2.5} />
                            <div className="flex-1">
                              <div className="font-semibold">{item.name}</div>
                              <div className={`text-[11px] ${isActive ? 'text-white/70' : 'text-gray-500'}`}>{item.description}</div>
                            </div>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {configureNavigation.map((item) => {
                const isActive = location.pathname === item.href;
                const Icon = item.icon;
                return (
                  <Link key={item.name} to={item.href} className="group relative">
                    <div
                      className={`
                        relative flex items-center gap-2.5 px-4 py-2 rounded-full text-[13px] font-medium tracking-tight transition-all duration-500 ease-out gpu-accelerated
                        ${isActive ? 'text-white' : 'text-gray-600 hover:text-gray-900'}
                      `}
                    >
                      {isActive && <div className="absolute inset-0 bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 rounded-full gpu-accelerated" />}
                      {!isActive && <div className="absolute inset-0 bg-gray-100/0 group-hover:bg-gray-100/80 rounded-full transition-all duration-300 gpu-accelerated" />}
                      <Icon className="w-4 h-4 relative z-10" strokeWidth={2.5} />
                      <span className="hidden xl:inline relative z-10 font-semibold">{item.name}</span>
                    </div>
                  </Link>
                );
              })}

              {/* Profile Dropdown */}
              <div ref={settingsRef} className="relative ml-1">
                <button
                  onClick={() => setSettingsOpen(!settingsOpen)}
                  className="group relative"
                  aria-label="Open profile menu"
                >
                  <div
                    className={`
                      relative flex items-center gap-2 px-2 py-2 rounded-full text-[13px] font-medium tracking-tight transition-all duration-500 ease-out gpu-accelerated
                      ${settingsOpen || settingsNavigation.some(item => location.pathname === item.href)
                        ? 'text-white'
                        : 'text-gray-600 hover:text-gray-900'
                      }
                    `}
                  >
                    {/* Active Background */}
                    {(settingsOpen || settingsNavigation.some(item => location.pathname === item.href)) && (
                      <>
                        <div className="absolute inset-0 bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 rounded-full gpu-accelerated" />
                        <div className="absolute inset-0 bg-gradient-to-br from-gray-900/80 to-gray-800/80 rounded-full blur-sm -z-10 opacity-50" />
                      </>
                    )}

                    {/* Hover Background */}
                    {!settingsOpen && !settingsNavigation.some(item => location.pathname === item.href) && (
                      <div className="absolute inset-0 bg-gray-100/0 group-hover:bg-gray-100/80 rounded-full transition-all duration-300 gpu-accelerated" />
                    )}

                    <div className="relative z-10 w-8 h-8 rounded-full overflow-hidden border border-white/20 bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center text-white text-xs font-bold">
                      {user?.picture ? (
                        <img src={user.picture} alt={user.name || 'User avatar'} className="w-full h-full object-cover" />
                      ) : (
                        <span>{initials || 'U'}</span>
                      )}
                    </div>
                    <span className="hidden xl:inline relative z-10 font-semibold max-w-[120px] truncate">{user?.name || 'Profile'}</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 relative z-10 transition-all duration-300 ${settingsOpen ? 'rotate-180' : ''}`}
                      strokeWidth={2.5}
                    />
                  </div>
                </button>

                {/* Settings Dropdown Menu */}
                {settingsOpen && (
                  <div className="absolute top-full right-0 mt-2 w-56 bg-white/95 backdrop-blur-3xl border border-gray-200/50 rounded-2xl-900/10 overflow-hidden z-50 animate-in fade-in slide-in-from-top-2 duration-200">
                    <div className="py-2">
                      <div className="px-4 py-3 border-b border-gray-100">
                        <div className="text-[13px] font-semibold text-gray-900 truncate">{user?.name || 'My Account'}</div>
                        <div className="text-[11px] text-gray-500 truncate">{user?.email}</div>
                      </div>
                      {settingsNavigation.map((item) => {
                        const isActive = location.pathname === item.href;
                        const Icon = item.icon;

                        return (
                          <Link
                            key={item.name}
                            to={item.href}
                            className={`
                              flex items-center gap-3 px-4 py-2.5 text-[13px] font-medium transition-all duration-200
                              ${isActive
                                ? 'bg-gray-900 text-white'
                                : 'text-gray-700 hover:bg-gray-100'
                              }
                            `}
                          >
                            <Icon className="w-4 h-4 flex-shrink-0" strokeWidth={2.5} />
                            <div className="flex-1">
                              <div className="font-semibold">{item.name}</div>
                              <div className={`text-[11px] ${isActive ? 'text-white/70' : 'text-gray-500'}`}>
                                {item.description}
                              </div>
                            </div>
                          </Link>
                        );
                      })}

                      <button
                        onClick={handleLogout}
                        className="w-full flex items-center gap-3 px-4 py-2.5 text-[13px] font-medium text-red-600 hover:bg-red-50 transition-all duration-200"
                      >
                        <LogOut className="w-4 h-4 flex-shrink-0" strokeWidth={2.5} />
                        <div className="flex-1 text-left">
                          <div className="font-semibold">Sign out</div>
                          <div className="text-[11px] text-red-400">Close your session</div>
                        </div>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </nav>

            {/* Right side actions - Mobile */}
            <div className="lg:hidden flex items-center gap-2">
              {/* Mobile Menu Button - Optimized */}
              <button
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className="tap-target p-2 -mr-1 sm:mr-0 rounded-xl bg-gray-100/50 hover:bg-gray-100 active:bg-gray-200 transition-all duration-200 z-50"
                aria-label="Toggle menu"
              >
                {mobileMenuOpen ? (
                  <X className="w-5 h-5 sm:w-6 sm:h-6 text-gray-900" strokeWidth={2} />
                ) : (
                  <Menu className="w-5 h-5 sm:w-6 sm:h-6 text-gray-900" strokeWidth={2} />
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Navigation Menu - Optimized */}
        <div
          className={`
            lg:hidden fixed inset-0 top-14 z-40 transition-all duration-300 ease-out
            ${mobileMenuOpen
              ? 'opacity-100 pointer-events-auto'
              : 'opacity-0 pointer-events-none'
            }
          `}
        >
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-gray-900/40 backdrop-blur-md"
            onClick={() => setMobileMenuOpen(false)}
          />

          {/* Menu Content */}
          <div
            className={`
              relative bg-white/95 backdrop-blur-3xl border-b border-gray-200/50
              transition-transform duration-300 ease-out
              ${mobileMenuOpen ? 'translate-y-0' : '-translate-y-full'}
            `}
          >
            <nav className="max-w-lg mx-auto px-3 sm:px-4 py-4 sm:py-6 space-y-2 max-h-[calc(100vh-3.5rem)] overflow-y-auto">
              <div className="pt-2">
                <div className="text-[11px] font-semibold text-gray-500 px-2 mb-2 uppercase tracking-wider">
                  Dashboard
                </div>
              </div>

              {dashboardNavigation.map((item) => {
                const isActive = location.pathname === item.href;
                const Icon = item.icon;

                return (
                  <Link
                    key={item.name}
                    to={item.href}
                    className={`
                      flex items-center gap-3 sm:gap-4 px-4 sm:px-5 py-3 sm:py-4 rounded-xl sm:rounded-2xl text-[15px] sm:text-base font-semibold
                      transition-all duration-200 tap-target gpu-accelerated
                      ${isActive
                        ? 'bg-gray-900 text-white'
                        : 'bg-gray-100/50 text-gray-700 hover:bg-gray-100 active:bg-gray-200'
                      }
                    `}
                  >
                    <Icon className="w-5 h-5 flex-shrink-0" strokeWidth={2} />
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold truncate">{item.name}</div>
                      <div className={`text-[12px] sm:text-xs truncate ${isActive ? 'text-white/70' : 'text-gray-500'}`}>
                        {item.description}
                      </div>
                    </div>
                  </Link>
                );
              })}

              <div className="pt-2">
                <div className="text-[11px] font-semibold text-gray-500 px-2 mb-2 uppercase tracking-wider">
                  Quotes
                </div>
              </div>

              {quotesNavigation.map((item) => {
                const isActive = location.pathname === item.href;
                const Icon = item.icon;

                return (
                  <Link
                    key={item.name}
                    to={item.href}
                    className={`
                      flex items-center gap-3 sm:gap-4 px-4 sm:px-5 py-3 sm:py-4 rounded-xl sm:rounded-2xl text-[15px] sm:text-base font-semibold
                      transition-all duration-200 tap-target gpu-accelerated
                      ${isActive
                        ? 'bg-gray-900 text-white'
                        : 'bg-gray-100/50 text-gray-700 hover:bg-gray-100 active:bg-gray-200'
                      }
                    `}
                  >
                    <Icon className="w-5 h-5 flex-shrink-0" strokeWidth={2} />
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold truncate">{item.name}</div>
                      <div className={`text-[12px] sm:text-xs truncate ${isActive ? 'text-white/70' : 'text-gray-500'}`}>
                        {item.description}
                      </div>
                    </div>
                  </Link>
                );
              })}

              <div className="pt-2">
                <div className="text-[11px] font-semibold text-gray-500 px-2 mb-2 uppercase tracking-wider">
                  Channels
                </div>
              </div>

              {channelsNavigation.map((item) => {
                const isActive = location.pathname === item.href;
                const Icon = item.icon;

                return (
                  <Link
                    key={item.name}
                    to={item.href}
                    className={`
                      flex items-center gap-3 sm:gap-4 px-4 sm:px-5 py-3 sm:py-4 rounded-xl sm:rounded-2xl text-[15px] sm:text-base font-semibold
                      transition-all duration-200 tap-target gpu-accelerated
                      ${isActive
                        ? 'bg-gray-900 text-white'
                        : 'bg-gray-100/50 text-gray-700 hover:bg-gray-100 active:bg-gray-200'
                      }
                    `}
                  >
                    <Icon className="w-5 h-5 flex-shrink-0" strokeWidth={2} />
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold truncate">{item.name}</div>
                      <div className={`text-[12px] sm:text-xs truncate ${isActive ? 'text-white/70' : 'text-gray-500'}`}>
                        {item.description}
                      </div>
                    </div>
                  </Link>
                );
              })}

              <div className="pt-2">
                <div className="text-[11px] font-semibold text-gray-500 px-2 mb-2 uppercase tracking-wider">
                  Configure
                </div>
              </div>

              {configureNavigation.map((item) => {
                const isActive = location.pathname === item.href;
                const Icon = item.icon;

                return (
                  <Link
                    key={item.name}
                    to={item.href}
                    className={`
                      flex items-center gap-3 sm:gap-4 px-4 sm:px-5 py-3 sm:py-4 rounded-xl sm:rounded-2xl text-[15px] sm:text-base font-semibold
                      transition-all duration-200 tap-target gpu-accelerated
                      ${isActive
                        ? 'bg-gray-900 text-white'
                        : 'bg-gray-100/50 text-gray-700 hover:bg-gray-100 active:bg-gray-200'
                      }
                    `}
                  >
                    <Icon className="w-5 h-5 flex-shrink-0" strokeWidth={2} />
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold truncate">{item.name}</div>
                      <div className={`text-[12px] sm:text-xs truncate ${isActive ? 'text-white/70' : 'text-gray-500'}`}>
                        {item.description}
                      </div>
                    </div>
                  </Link>
                );
              })}

              {/* Mobile Settings Divider */}
              <div className="pt-2">
                <div className="text-[11px] font-semibold text-gray-500 px-2 mb-2 uppercase tracking-wider">
                  Settings
                </div>
              </div>

              {/* Mobile Settings Navigation */}
              {settingsNavigation.map((item) => {
                const isActive = location.pathname === item.href;
                const Icon = item.icon;

                return (
                  <Link
                    key={item.name}
                    to={item.href}
                    className={`
                      flex items-center gap-3 sm:gap-4 px-4 sm:px-5 py-3 sm:py-4 rounded-xl sm:rounded-2xl text-[15px] sm:text-base font-semibold
                      transition-all duration-200 tap-target gpu-accelerated
                      ${isActive
                        ? 'bg-gray-900 text-white'
                        : 'bg-gray-100/50 text-gray-700 hover:bg-gray-100 active:bg-gray-200'
                      }
                    `}
                  >
                    <Icon className="w-5 h-5 flex-shrink-0" strokeWidth={2} />
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold truncate">{item.name}</div>
                      <div className={`text-[12px] sm:text-xs truncate ${isActive ? 'text-white/70' : 'text-gray-500'}`}>
                        {item.description}
                      </div>
                    </div>
                  </Link>
                );
              })}

              <div className="pt-2">
                <button
                  onClick={handleLogout}
                  className="w-full flex items-center gap-3 sm:gap-4 px-4 sm:px-5 py-3 sm:py-4 rounded-xl sm:rounded-2xl text-[15px] sm:text-base font-semibold bg-red-50 text-red-600 hover:bg-red-100 active:bg-red-200 transition-all duration-200 tap-target"
                >
                  <LogOut className="w-5 h-5" strokeWidth={2} />
                  <div className="flex-1 text-left">
                    <div className="font-semibold">Sign out</div>
                    <div className="text-[12px] text-red-400">Close your session</div>
                  </div>
                </button>
              </div>
            </nav>
          </div>
        </div>
      </header>

      {/* Main Content - Apple Spacing with Mobile Optimization */}
      <main className="max-w-[1440px] mx-auto px-3 sm:px-4 md:px-6 lg:px-12 py-8 sm:py-10 md:py-12 lg:py-14 safe-bottom">
        {children}
      </main>

      {/* Voice Assistant - Always Available */}
      <VoiceAssistant />

      {/* Footer - Minimal & Elegant with Mobile Optimization */}
      <footer className="border-t border-gray-200/50 mt-12 sm:mt-16 md:mt-24 lg:mt-32 safe-bottom">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-4 md:px-6 lg:px-12 py-6 sm:py-8 md:py-10 lg:py-12">
          <div className="flex flex-col md:flex-row items-center justify-between gap-3 sm:gap-4 md:gap-6">
            <p className="text-[11px] sm:text-[12px] md:text-[13px] font-medium text-gray-500 tracking-tight text-center md:text-left">
              DocuScout — AI-powered quoting for modern businesses
            </p>
            <div className="flex items-center flex-wrap justify-center gap-1.5 sm:gap-2">
              <span className="text-[10px] sm:text-[11px] font-medium text-gray-400 px-2 sm:px-2.5 py-0.5 sm:py-1 bg-gray-50 rounded-full">
                Voice-First
              </span>
              <span className="text-[10px] sm:text-[11px] font-medium text-gray-400 px-2 sm:px-2.5 py-0.5 sm:py-1 bg-gray-50 rounded-full">
                AI-Native
              </span>
              <span className="text-[10px] sm:text-[11px] font-medium text-gray-400 px-2 sm:px-2.5 py-0.5 sm:py-1 bg-gray-50 rounded-full">
                Cloud Ready
              </span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
