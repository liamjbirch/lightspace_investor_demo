import { Link } from 'react-router-dom';
import { Sparkles, Mail, Zap, Check, Bot, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useState, useEffect } from 'react';
import GradientText from '../components/GradientText';

export default function Landing() {
  const { isAuthenticated, isLoading } = useAuth();

  // Track if widget is visible (hovered) to trigger initialization
  const [isWidgetVisible, setIsWidgetVisible] = useState(false);

  // Roam Widget Initialization
  useEffect(() => {
    // Only initialize if visible
    if (!isWidgetVisible) return;

    // Check if duplicate
    if (document.querySelector('script[src="https://ro.am/lobbylinks/embed.js"]')) {
      // If script already exists, just try to init
      const parentElement = document.getElementById("roam-lobby");
      // @ts-ignore
      if (parentElement && window.Roam) {
        // Clear previous content if any to avoid duplicates
        parentElement.innerHTML = '';
        // @ts-ignore
        window.Roam.initLobbyEmbed({
          url: "https://ro.am/CodeStackSystems/docuscout-demo",
          parentElement,
          lobbyConfiguration: "default",
          accentColor: "#5700C9",
          theme: "light",
          onSizeChange: (width: number, height: number) => {
            parentElement.style.height = `${height}px`;
            if (width) parentElement.style.width = `${width}px`;
          },
        });
      }
      return;
    }

    const script = document.createElement('script');
    script.src = "https://ro.am/lobbylinks/embed.js";
    script.async = true;
    script.onload = () => {
      const parentElement = document.getElementById("roam-lobby");
      // @ts-ignore
      if (parentElement && window.Roam) {
        // @ts-ignore
        window.Roam.initLobbyEmbed({
          url: "https://ro.am/CodeStackSystems/docuscout-demo",
          parentElement,
          lobbyConfiguration: "default",
          accentColor: "#5700C9",
          theme: "light",
          onSizeChange: (width: number, height: number) => {
            parentElement.style.height = `${height}px`;
            if (width) parentElement.style.width = `${width}px`;
          },
        });
      }
    };
    document.body.appendChild(script);
  }, [isWidgetVisible]);

  return (
    <div className="min-h-screen bg-white relative">
      {/* Navigation */}
      <nav className="sticky top-0 z-50 border-b border-gray-200 bg-white/80 backdrop-blur-xl">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-12">
          <div className="flex items-center justify-between h-[56px] sm:h-[64px]">
            {/* Logo */}
            <Link to={isAuthenticated ? "/dashboard" : "/"} className="flex items-center">
              <img
                src="/logo.png"
                alt="DocuScout"
                className="h-[36px] sm:h-[42px] w-auto object-contain"
              />
            </Link>

            {/* Auth Buttons */}
            <div className="flex items-center gap-2 sm:gap-4">
              {!isLoading && (
                <>
                  {isAuthenticated ? (
                    <Link
                      to="/dashboard"
                      className="px-4 sm:px-6 py-2 sm:py-2.5 text-[13px] sm:text-[14px] font-semibold text-white bg-[#4F92FF] rounded-xl flex items-center justify-center transition-all"
                    >
                      <span className="hidden sm:inline">Go to Dashboard</span>
                      <span className="sm:hidden">Dashboard</span>
                    </Link>
                  ) : (
                    <Link
                      to="/signup"
                      className="px-4 sm:px-6 py-2 sm:py-2.5 text-[13px] sm:text-[14px] font-semibold text-white bg-[#4F92FF] rounded-xl flex items-center justify-center transition-all"
                    >
                      Start free trial
                    </Link>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="relative min-h-[90vh] lg:min-h-screen flex items-center pt-20 pb-12 overflow-hidden">
        {/* Background gradient effects */}
        <div className="absolute inset-0 bg-gradient-to-b from-primary-50/30 via-primary-50/20 to-white pointer-events-none" />
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[800px] bg-gradient-to-br from-primary-400/10 via-primary-400/10 to-primary-400/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-12">
          <div className="text-center mb-12 sm:mb-16">
            <h1 className="text-[36px] sm:text-[48px] md:text-[56px] lg:text-[72px] leading-[1.1] sm:leading-[1.05] font-bold tracking-tighter text-gray-900 mb-4 sm:mb-6 md:mb-8 max-w-5xl mx-auto px-2">
              Turn quote requests into{' '}
              <GradientText
                colors={['#4080FF', '#0055D4', '#2BEBC8', '#4080FF']}
                animationSpeed={5}
                showBorder={false}
                className="inline-flex"
              >
                closed deals 10x faster
              </GradientText>
            </h1>

            <p className="text-[15px] sm:text-[18px] md:text-[20px] lg:text-[20px] leading-[1.5] sm:leading-[1.4] text-gray-600 max-w-3xl mx-auto mb-8 sm:mb-10 md:mb-12 px-4">
              Stop wasting hours on manual quotes. DocuScout turns emails into perfect quotes in seconds—automatically.
            </p>

            {/* CTA Buttons */}
            <div className="flex flex-col sm:flex-row justify-center items-center gap-[10px] mb-6 sm:mb-8 px-4">
              {/* Schedule Demo Button with Popover Below */}
              <div
                className="relative group z-40 w-full sm:w-auto"
                onMouseEnter={() => setIsWidgetVisible(true)}
                onTouchStart={() => setIsWidgetVisible(true)}
              >
                {/* Trigger Button */}
                <button className="w-full sm:w-[180px] h-[40px] text-[16px] font-semibold text-gray-900 bg-white rounded-lg shadow-sm hover:shadow-md transition-all flex items-center justify-center gap-2">
                  Book a Demo
                </button>

                {/* Popover Widget Container - Appears Below */}
                <div className="absolute top-full left-1/2 -translate-x-1/2 mt-4 w-auto opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-300 transform origin-top scale-95 group-hover:scale-100">
                  {/* Widget Container with glassmorphism */}
                  <div id="roam-lobby" style={{ minWidth: '300px', minHeight: '400px' }} className="rounded-2xl overflow-hidden shadow-2xl bg-white/20 backdrop-blur-xl border border-white/20"></div>
                </div>
              </div>

              <Link
                to="/signup"
                className="w-full sm:w-[180px] h-[40px] text-[16px] font-semibold text-white bg-[#4F92FF] hover:bg-[#3E7CE0] rounded-lg shadow-sm hover:shadow-md transition-all duration-300 flex items-center justify-center gap-2 group"
              >
                Start Free Trial
              </Link>
            </div>

            {/* Badges removed from here and moved to cards */}
          </div>

        </div>
      </section>

      {/* How It Works */}
      <section className="relative py-24 border-t border-gray-200/50">
        <div className="max-w-[1440px] mx-auto px-6 lg:px-12">
          <div className="text-center mb-16">
            <h2 className="text-[48px] font-semibold tracking-tight text-gray-900 mb-4">
              How DocuScout works
            </h2>
            <p className="text-[18px] text-gray-600 max-w-2xl mx-auto">
              From first contact to closed deal, your AI assistant handles it all
            </p>
          </div>

          <div className="grid md:grid-cols-3 relative gap-12 max-w-5xl mx-auto">
            {/* Optional connecting line for desktop */}
            <div className="hidden md:block absolute top-[40px] left-[15%] right-[15%] h-[2px] bg-gradient-to-r from-transparent via-[#4F92FF] to-transparent opacity-20 z-0"></div>

            {[
              {
                Icon: Mail,
                title: 'Upload your data',
                description: 'Drop in your existing proposals, price lists, and past quotes to give your assistant baseline knowledge.',
                color: 'from-[#4F92FF] to-[#3E7CE0]'
              },
              {
                Icon: Bot,
                title: <>Train your data <br className="hidden sm:block" /> using our templates</>,
                description: 'DocuScout reads the context, learns your pricing rules, and builds a robust knowledge graph automatically.',
                color: 'from-[#4F92FF] to-[#3E7CE0]'
              },
              {
                Icon: Zap,
                title: <>Create quotes in minutes <br className="hidden sm:block" /> using one click</>,
                description: 'Review, customize if needed, and send. Turn complex requests into professional quotes instantly.',
                color: 'from-[#4F92FF] to-[#3E7CE0]'
              }
            ].map((step, index) => (
              <div key={index} className="relative z-10 flex flex-col items-center text-center">
                {/* Icon Container (No dark number badge) */}
                <div className={`w-20 h-20 rounded-full bg-white border-4 border-white shadow-xl flex items-center justify-center mb-6`}>
                  <div className={`w-full h-full rounded-full bg-gradient-to-br ${step.color} flex items-center justify-center`}>
                    <step.Icon className="w-8 h-8 text-white" strokeWidth={2} />
                  </div>
                </div>

                {/* Content */}
                <h3 className="text-[20px] font-bold text-gray-900 mb-3 px-4">
                  {step.title}
                </h3>
                <p className="text-[15px] text-gray-600 leading-relaxed px-2">
                  {step.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>



      {/* Product Overview Section */}
      <section className="relative py-24 bg-white">
        <div className="max-w-[1440px] mx-auto px-6 lg:px-12">
          {/* Section Header */}
          <div className="text-center mb-16 mt-12 md:mt-0">
            <h2 className="text-[32px] md:text-[40px] font-bold text-gray-900 mb-4">
              From inbox to quote in seconds
            </h2>
            <p className="text-[16px] md:text-[18px] text-gray-600 max-w-3xl mx-auto text-balance">
              The free email integration catches every opportunity. The quoting tool
              closes it - with your catalog, your rules, and one click.
            </p>
          </div>
          <div className="grid md:grid-cols-2 gap-8 max-w-5xl mx-auto mb-16">
            {/* Free Email Assistant */}
            <div className="relative group h-full">
              <div className="relative h-full bg-white rounded-[28px] border border-gray-200 shadow-sm hover:shadow-md transition-shadow duration-300 p-8 flex flex-col">
                <div className="inline-flex items-center gap-2 px-3 py-1 bg-gray-100 rounded-full mb-4 w-fit">
                  <span className="text-[13px] font-bold text-gray-700">FREE FOREVER</span>
                </div>

                <div className="flex flex-col gap-4 mb-4">
                  <div className="flex items-center justify-between w-full">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-2xl bg-[#1E293B] flex items-center justify-center">
                        <Mail className="w-6 h-6 text-white" strokeWidth={2} />
                      </div>
                      <h3 className="text-[28px] font-semibold text-gray-900">
                        Email Assistant
                      </h3>
                    </div>
                    {/* Badge */}
                    <div className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-50 border border-gray-200 rounded-full whitespace-nowrap">
                      <div className="w-2 h-2 rounded-full bg-gray-400" />
                      <span className="text-[12px] font-semibold text-gray-700">FREE</span>
                    </div>
                  </div>
                </div>

                <p className="text-[15px] text-gray-600 leading-relaxed mb-6">
                  Never miss a quote request again. Automatically categorize incoming requests, extract key details, and draft responses to your sales emails—forever free.
                </p>

                <div className="space-y-3 flex-grow">
                  {[
                    'Instant email triage & prioritization',
                    'Automated summaries & detail extraction',
                    'Smart suggested responses',
                    'Unlimited email processing',
                    'Search & smart organization'
                  ].map((feature, i) => (
                    <div key={i} className="flex items-center gap-3">
                      <div className="flex-shrink-0 w-5 h-5 rounded-full bg-gray-100 flex items-center justify-center">
                        <Check className="w-3.5 h-3.5 text-gray-600" strokeWidth={3} />
                      </div>
                      <span className="text-[14px] text-gray-700">{feature}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Paid QuoteOS */}
            <div className="relative group h-full">
              <div className="relative h-full bg-white rounded-[28px] border-2 border-[#4F92FF]/20 shadow-[0_8px_30px_rgb(0,0,0,0.04)] hover:shadow-[0_8px_30px_rgba(79,146,255,0.12)] transition-shadow duration-300 p-8 flex flex-col">
                <div className="inline-flex items-center gap-2 px-3 py-1 bg-blue-50 rounded-full mb-4 w-fit">
                  <span className="text-[13px] font-bold text-[#4F92FF]">PREMIUM</span>
                </div>

                <div className="flex flex-col gap-4 mb-4">
                  <div className="flex items-center justify-between w-full">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-2xl bg-[#4F92FF] flex items-center justify-center">
                        <Zap className="w-6 h-6 text-white" strokeWidth={2} />
                      </div>
                      <h3 className="text-[28px] font-semibold text-gray-900">
                        QuoteOS
                      </h3>
                    </div>
                    {/* Badge */}
                    <div className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-50/50 border border-blue-100 rounded-full whitespace-nowrap">
                      <div className="w-2 h-2 rounded-full bg-[#4F92FF]" />
                      <span className="text-[12px] font-semibold text-[#4F92FF]">$99/seat/mo</span>
                    </div>
                  </div>
                </div>

                <p className="text-[15px] text-gray-600 leading-relaxed mb-6">
                  Turn quote requests into closed deals in seconds. Voice-activated quoting, automated pricing, and intelligent workflows that eliminate manual work.
                </p>

                <div className="space-y-3 flex-grow">
                  {[
                    '1-click quote from any email',
                    'Voice-activated quoting (30 sec avg)',
                    'Multi-channel: Email, Slack, Phone',
                    'Smart pricing rules engine',
                    'Real-time analytics & reporting',
                    'ERP & CPQ integrations'
                  ].map((feature, i) => (
                    <div key={i} className="flex items-center gap-3">
                      <div className="flex-shrink-0 w-5 h-5 rounded-full bg-blue-50 flex items-center justify-center">
                        <Check className="w-3.5 h-3.5 text-[#4F92FF]" strokeWidth={3} />
                      </div>
                      <span className="text-[14px] text-gray-700">{feature}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Comparison Section */}
      <section className="relative py-12 sm:py-16 md:py-24 border-t border-gray-200/50">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-12">
          <div className="text-center mb-8 sm:mb-12 md:mb-16">
            <h2 className="text-[32px] sm:text-[40px] md:text-[48px] font-semibold tracking-tight text-gray-900 mb-3 sm:mb-4 px-4">
              Why sales teams choose DocuScout
            </h2>
            <p className="text-[15px] sm:text-[16px] md:text-[18px] text-gray-600 max-w-2xl mx-auto px-4">
              Stop wasting time on manual quoting. <br className="hidden sm:block" /> See how we compare to traditional solutions.
            </p>
          </div>

          {/* Mobile View - Cards */}
          <div className="md:hidden space-y-6 max-w-lg mx-auto">
            {[
              {
                feature: 'Time to create quote',
                docuscout: '30 seconds',
                cpq: '15-30 minutes',
                manual: '1-2 hours'
              },
              {
                feature: 'Setup & training time',
                docuscout: '< 5 minutes',
                cpq: '3-6 months',
                manual: 'N/A'
              },
              {
                feature: 'Email integration',
                docuscout: 'Native AI assistant',
                cpq: 'Manual import',
                manual: 'Copy/paste'
              },
              {
                feature: 'Voice-first quoting',
                docuscout: 'Built-in',
                cpq: 'Not available',
                manual: 'Not available'
              },
              {
                feature: 'Pricing accuracy',
                docuscout: 'AI-verified 99.9%',
                cpq: 'Rule-based 95%',
                manual: 'Error-prone 70%'
              },
              {
                feature: 'Starting price',
                docuscout: 'Free / $99/seat/mo',
                cpq: '$50,000+ per year',
                manual: 'Free (but costly)'
              }
            ].map((row, index) => (
              <div key={index} className="backdrop-blur-xl bg-white/80 rounded-3xl border border-gray-200/50 overflow-hidden">
                {/* Feature Name */}
                <div className="p-4 bg-gray-50/50 border-b border-gray-200/50">
                  <h3 className="text-[15px] font-bold text-gray-900">{row.feature}</h3>
                </div>

                {/* DocuScout - Highlighted */}
                <div className="p-4 bg-gradient-to-r from-blue-50/50 to-purple-50/50 border-b border-gray-200/30">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-blue-600" strokeWidth={2.5} />
                      <span className="text-[13px] font-bold text-gray-900">DocuScout</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Check className="w-5 h-5 text-green-600 flex-shrink-0" strokeWidth={2.5} />
                      <span className="text-[14px] font-bold text-gray-900">{row.docuscout}</span>
                    </div>
                  </div>
                </div>

                {/* Traditional CPQ */}
                <div className="p-4 border-b border-gray-200/50">
                  <div className="flex items-center justify-between">
                    <span className="text-[13px] font-semibold text-gray-700">Traditional CPQ</span>
                    <div className="flex items-center gap-2">
                      <X className="w-4 h-4 text-red-600 flex-shrink-0" strokeWidth={2.5} />
                      <span className="text-[13px] text-gray-600">{row.cpq}</span>
                    </div>
                  </div>
                </div>

                {/* Manual Process */}
                <div className="p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-[13px] font-semibold text-gray-700">Manual Process</span>
                    <div className="flex items-center gap-2">
                      <X className="w-4 h-4 text-red-600 flex-shrink-0" strokeWidth={2.5} />
                      <span className="text-[13px] text-gray-600">{row.manual}</span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop View - Table */}
          <div className="hidden md:block max-w-6xl mx-auto overflow-x-auto">
            <div className="inline-block min-w-full align-middle">
              <div className="backdrop-blur-xl bg-white/80 rounded-[28px] border border-gray-200/50 overflow-hidden">
                {/* Header Row */}
                <div className="grid grid-cols-4 border-b border-gray-200/50 bg-gray-50/50">
                  <div className="p-4 lg:p-6"></div>
                  <div className="p-4 lg:p-6 text-center">
                    <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-gradient-to-r from-[#4080FF] via-[#0055D4] to-[#2BEBC8] rounded-full mb-2">
                      <Sparkles className="w-4 h-4 text-white" strokeWidth={2} />
                      <span className="text-[11px] lg:text-[13px] font-bold text-white">DOCUSCOUT</span>
                    </div>
                    <p className="text-[11px] lg:text-[12px] text-gray-600">AI-Powered</p>
                  </div>
                  <div className="p-4 lg:p-6 text-center">
                    <div className="text-[14px] lg:text-[16px] font-semibold text-gray-900 mb-1">Traditional CPQ</div>
                    <p className="text-[11px] lg:text-[12px] text-gray-600">Salesforce, SAP, etc.</p>
                  </div>
                  <div className="p-4 lg:p-6 text-center">
                    <div className="text-[14px] lg:text-[16px] font-semibold text-gray-900 mb-1">Manual Process</div>
                    <p className="text-[11px] lg:text-[12px] text-gray-600">Spreadsheets & Email</p>
                  </div>
                </div>

                {/* Feature Rows */}
                {[
                  {
                    feature: 'Time to create quote',
                    docuscout: '30 seconds',
                    docuscoutGood: true,
                    cpq: '15-30 minutes',
                    cpqGood: false,
                    manual: '1-2 hours',
                    manualGood: false
                  },
                  {
                    feature: 'Setup & training time',
                    docuscout: '< 5 minutes',
                    docuscoutGood: true,
                    cpq: '3-6 months',
                    cpqGood: false,
                    manual: 'N/A',
                    manualGood: false
                  },
                  {
                    feature: 'Email integration',
                    docuscout: 'Native AI assistant',
                    docuscoutGood: true,
                    cpq: 'Manual import',
                    cpqGood: false,
                    manual: 'Copy/paste',
                    manualGood: false
                  },
                  {
                    feature: 'Voice-first quoting',
                    docuscout: 'Built-in',
                    docuscoutGood: true,
                    cpq: 'Not available',
                    cpqGood: false,
                    manual: 'Not available',
                    manualGood: false
                  },
                  {
                    feature: 'Pricing accuracy',
                    docuscout: 'AI-verified 99.9%',
                    docuscoutGood: true,
                    cpq: 'Rule-based 95%',
                    cpqGood: false,
                    manual: 'Error-prone 70%',
                    manualGood: false
                  },
                  {
                    feature: 'Starting price',
                    docuscout: 'Free (Email) / $99/seat/mo',
                    docuscoutGood: true,
                    cpq: '$50,000+ per year',
                    cpqGood: false,
                    manual: 'Free (but costly)',
                    manualGood: false
                  }
                ].map((row, index) => (
                  <div key={index} className="grid grid-cols-4 border-b border-gray-200/50 last:border-b-0">
                    {/* Feature Name */}
                    <div className="p-4 lg:p-6 bg-gray-50/30">
                      <span className="text-[13px] lg:text-[15px] font-semibold text-gray-900">{row.feature}</span>
                    </div>
                    {/* DocuScout */}
                    <div className="p-4 lg:p-6 text-center bg-blue-50/30">
                      <div className="flex items-center justify-center gap-2">
                        {row.docuscoutGood ? (
                          <Check className="w-4 lg:w-5 h-4 lg:h-5 text-green-600 flex-shrink-0" strokeWidth={2.5} />
                        ) : (
                          <X className="w-4 lg:w-5 h-4 lg:h-5 text-red-600 flex-shrink-0" strokeWidth={2.5} />
                        )}
                        <span className="text-[12px] lg:text-[14px] font-medium text-gray-900">{row.docuscout}</span>
                      </div>
                    </div>
                    {/* CPQ */}
                    <div className="p-4 lg:p-6 text-center">
                      <div className="flex items-center justify-center gap-2">
                        {row.cpqGood ? (
                          <Check className="w-4 lg:w-5 h-4 lg:h-5 text-green-600 flex-shrink-0" strokeWidth={2.5} />
                        ) : (
                          <X className="w-4 lg:w-5 h-4 lg:h-5 text-red-600 flex-shrink-0" strokeWidth={2.5} />
                        )}
                        <span className="text-[12px] lg:text-[14px] text-gray-600">{row.cpq}</span>
                      </div>
                    </div>
                    {/* Manual */}
                    <div className="p-4 lg:p-6 text-center">
                      <div className="flex items-center justify-center gap-2">
                        {row.manualGood ? (
                          <Check className="w-4 lg:w-5 h-4 lg:h-5 text-green-600 flex-shrink-0" strokeWidth={2.5} />
                        ) : (
                          <X className="w-4 lg:w-5 h-4 lg:h-5 text-red-600 flex-shrink-0" strokeWidth={2.5} />
                        )}
                        <span className="text-[12px] lg:text-[14px] text-gray-600">{row.manual}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

        </div>
      </section>

      {/* Pricing Section */}
      <section className="relative py-24 border-t border-gray-200/50">
        <div className="max-w-[1440px] mx-auto px-6 lg:px-12">
          <div className="text-center mb-16">
            <h2 className="text-[48px] font-semibold tracking-tight text-gray-900 mb-4">
              Simple, transparent pricing
            </h2>
            <p className="text-[18px] text-gray-600 max-w-2xl mx-auto">
              Start with free email assistance, upgrade when you need full automation
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8 max-w-6xl mx-auto">
            {/* Free Plan */}
            <div className="backdrop-blur-xl bg-white/50 rounded-[28px] border border-gray-200/50 p-8">
              <div className="mb-6">
                <h3 className="text-[24px] font-semibold text-gray-900 mb-2">Free</h3>
                <div className="flex items-baseline gap-2 mb-2">
                  <span className="text-[48px] font-bold text-gray-900">$0</span>
                  <span className="text-[16px] text-gray-600">/month</span>
                </div>
                <p className="text-[14px] text-gray-600">Email Assistant free</p>
              </div>

              <Link
                to="/signup"
                className="w-full px-6 py-2.5 text-[15px] font-semibold text-gray-900 bg-white border border-gray-300 rounded-xl transition-all duration-200 flex items-center justify-center gap-2 mb-6"
              >
                Start free trial
              </Link>

              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <Check className="w-5 h-5 text-green-600" strokeWidth={2.5} />
                  <span className="text-[14px] text-gray-700">Unlimited emails</span>
                </div>
                <div className="flex items-center gap-2">
                  <Check className="w-5 h-5 text-green-600" strokeWidth={2.5} />
                  <span className="text-[14px] text-gray-700">AI summaries</span>
                </div>
                <div className="flex items-center gap-2">
                  <Check className="w-5 h-5 text-green-600" strokeWidth={2.5} />
                  <span className="text-[14px] text-gray-700">Smart categorization</span>
                </div>
                <div className="flex items-center gap-2">
                  <Check className="w-5 h-5 text-green-600" strokeWidth={2.5} />
                  <span className="text-[14px] text-gray-700">Basic search</span>
                </div>
              </div>
            </div>

            {/* Pro Plan - Featured */}
            <div className="relative">
              <div className="absolute -inset-1 bg-gradient-to-r from-[#BEDEFD] to-[#0081FF] rounded-[32px] opacity-20 blur" />
              <div className="relative backdrop-blur-xl bg-white/80 rounded-[28px] border-2 border-blue-500/50 p-8">
                <div className="absolute -top-4 left-1/2 -translate-x-1/2 px-4 py-1 bg-gradient-to-r from-[#BEDEFD] to-[#0081FF] rounded-full">
                  <span className="text-[12px] font-bold text-white">MOST POPULAR</span>
                </div>

                <div className="mb-6 mt-2">
                  <h3 className="text-[24px] font-semibold text-gray-900 mb-2">Professional</h3>
                  <div className="flex items-baseline gap-2 mb-2">
                    <span className="text-[48px] font-bold text-gray-900">$99</span>
                    <span className="text-[16px] text-gray-600">/seat/month</span>
                  </div>
                  <p className="text-[14px] text-gray-600">Per user seat</p>
                </div>

                <Link
                  to="/signup"
                  className="w-full px-6 py-2.5 text-[15px] font-semibold text-white bg-[#4F92FF] rounded-xl transition-all duration-300 flex items-center justify-center gap-2 mb-6"
                >
                  Start free trial
                </Link>

                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <Check className="w-5 h-5 text-blue-600" strokeWidth={2.5} />
                    <span className="text-[14px] text-gray-700 font-medium">Everything in Free</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Check className="w-5 h-5 text-blue-600" strokeWidth={2.5} />
                    <span className="text-[14px] text-gray-700">1-click quote creation</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Check className="w-5 h-5 text-blue-600" strokeWidth={2.5} />
                    <span className="text-[14px] text-gray-700">Voice-first AI</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Check className="w-5 h-5 text-blue-600" strokeWidth={2.5} />
                    <span className="text-[14px] text-gray-700">Advanced pricing rules</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Check className="w-5 h-5 text-blue-600" strokeWidth={2.5} />
                    <span className="text-[14px] text-gray-700">Analytics & insights</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Check className="w-5 h-5 text-blue-600" strokeWidth={2.5} />
                    <span className="text-[14px] text-gray-700">Priority support</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Enterprise Plan */}
            <div className="backdrop-blur-xl bg-white/50 rounded-[28px] border border-gray-200/50 p-8">
              <div className="mb-6">
                <h3 className="text-[24px] font-semibold text-gray-900 mb-2">Enterprise</h3>
                <div className="flex items-baseline gap-2 mb-2">
                  <span className="text-[48px] font-bold text-gray-900">Custom</span>
                </div>
                <p className="text-[14px] text-gray-600">For large teams & integrations</p>
              </div>

              <Link
                to="/signup"
                className="w-full px-6 py-2.5 text-[15px] font-semibold text-gray-900 bg-white border border-gray-300 rounded-xl transition-all duration-200 flex items-center justify-center gap-2 mb-6"
              >
                Contact Sales
              </Link>

              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <Check className="w-5 h-5 text-purple-600" strokeWidth={2.5} />
                  <span className="text-[14px] text-gray-700 font-medium">Everything in Pro</span>
                </div>
                <div className="flex items-center gap-2">
                  <Check className="w-5 h-5 text-purple-600" strokeWidth={2.5} />
                  <span className="text-[14px] text-gray-700">Unlimited users</span>
                </div>
                <div className="flex items-center gap-2">
                  <Check className="w-5 h-5 text-purple-600" strokeWidth={2.5} />
                  <span className="text-[14px] text-gray-700">CPQ integrations</span>
                </div>
                <div className="flex items-center gap-2">
                  <Check className="w-5 h-5 text-purple-600" strokeWidth={2.5} />
                  <span className="text-[14px] text-gray-700">Custom workflows</span>
                </div>
                <div className="flex items-center gap-2">
                  <Check className="w-5 h-5 text-purple-600" strokeWidth={2.5} />
                  <span className="text-[14px] text-gray-700">Dedicated support</span>
                </div>
                <div className="flex items-center gap-2">
                  <Check className="w-5 h-5 text-purple-600" strokeWidth={2.5} />
                  <span className="text-[14px] text-gray-700">SLA guarantee</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>


      {/* CTA Section */}
      <section className="relative py-24 border-t border-gray-200/50">
        <div className="max-w-[1440px] mx-auto px-6 lg:px-12">
          <div className="relative backdrop-blur-2xl bg-gradient-to-br from-gray-900 to-gray-800 rounded-[48px] p-16 text-center overflow-hidden">
            {/* Background Pattern */}
            <div className="absolute inset-0 opacity-10">
              <div className="absolute inset-0" style={{
                backgroundImage: 'radial-gradient(circle, white 1px, transparent 1px)',
                backgroundSize: '32px 32px'
              }} />
            </div>

            <div className="relative">
              <h2 className="text-[56px] font-semibold tracking-tight text-white mb-6">
                Stop losing deals to slow quotes
              </h2>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                <Link
                  to="/signup"
                  className="px-8 py-2.5 text-[16px] font-semibold text-white bg-[#4F92FF] rounded-xl transition-all duration-300 flex items-center gap-3"
                >
                  Start free trial
                </Link>
                <Link
                  to="/login"
                  className="px-8 py-2.5 text-[16px] font-semibold text-white bg-white/10 border border-white/20 rounded-xl hover:bg-white/20 transition-all duration-300"
                >
                  Sign In
                </Link>
              </div>

              <p className="text-[13px] text-gray-400 mt-8">
                Email Assistant free • No credit card required • Upgrade anytime
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="relative py-12 border-t border-gray-200/50">
        <div className="max-w-[1440px] mx-auto px-6 lg:px-12">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <img
                src="/logo.png"
                alt="DocuScout"
                className="h-[32px] w-auto object-contain"
              />
              <div className="h-4 w-[1px] bg-gray-300" />
              <span className="text-[13px] font-medium text-gray-500">
                AI Sales Assistant
              </span>
            </div>

            <p className="text-[13px] text-gray-500">
              © 2025 DocuScout. All rights reserved. Build-v2025-11-25
            </p>
          </div>
        </div>
      </footer>
    </div >
  );
}
