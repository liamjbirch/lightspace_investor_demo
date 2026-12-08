import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { GoogleLogin, type CredentialResponse } from '@react-oauth/google';
import { Sparkles, ArrowRight, Phone, MessageSquare, MessageCircle, Globe, Check, Mail, Lock, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

// Component definition

function LoginContent() {
  const navigate = useNavigate();
  const { login, loginWithGoogle } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      // Validate input
      if (!email || !password) {
        throw new Error('Please enter both email and password');
      }

      if (!email.includes('@')) {
        throw new Error('Please enter a valid email address');
      }

      if (password.length < 6) {
        throw new Error('Password must be at least 6 characters');
      }

      await login(email, password);
      navigate('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleSuccess = async (credentialResponse: CredentialResponse) => {
    setError('');
    setIsLoading(true);

    try {
      if (!credentialResponse.credential) {
        throw new Error('No credential received from Google');
      }

      await loginWithGoogle(credentialResponse.credential);
      navigate('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleError = () => {
    setError('Google sign-in failed. Please try again or use email/password.');
  };

  return (
    <div className="min-h-screen bg-white">
      {/* Hero Section - Marketing */}
      <section className="min-h-screen flex items-center">
        <div className="max-w-[1440px] mx-auto px-6 lg:px-12 w-full py-16">
          <div className="grid lg:grid-cols-2 gap-16 items-center">
            {/* Left: Marketing Content */}
            <div>
              {/* Logo */}
              <div className="flex items-center gap-2.5 mb-12">
                <div className="w-10 h-10 rounded-[14px] bg-gradient-to-br from-gray-900 to-gray-700 flex items-center justify-center">
                  <Sparkles className="w-5 h-5 text-white" strokeWidth={2.5} />
                </div>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-[21px] font-semibold tracking-tight text-gray-900">
                    DocuScout
                  </span>
                </div>
              </div>

              {/* Hero Headline */}
              <div className="mb-12">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-gray-900/5 backdrop-blur-xl rounded-full mb-6">
                  <Sparkles className="w-3.5 h-3.5 text-gray-700" strokeWidth={2} />
                  <span className="text-[11px] font-semibold text-gray-700 tracking-wide uppercase">
                    AI-Powered Quoting
                  </span>
                </div>

                <h1 className="text-[64px] leading-[1.05] font-semibold tracking-tighter text-gray-900 mb-6">
                  Your AI meets customers
                  <br />
                  <span className="bg-gradient-to-br from-blue-600 via-purple-600 to-pink-600 bg-clip-text text-transparent">
                    everywhere.
                  </span>
                </h1>

                <p className="text-[21px] leading-[1.4] text-gray-600 max-w-xl mb-12">
                  Voice, text, Slack, or web. One AI assistant that delivers perfect quotes instantly, every time.
                </p>

                {/* Features */}
                <div className="space-y-4 mb-12">
                  {[
                    'Voice-first quoting with natural conversation',
                    'Multi-channel access (Phone, SMS, Slack, Web)',
                    'AI-powered pricing and recommendations',
                    'Real-time analytics and insights'
                  ].map((feature, index) => (
                    <div key={index} className="flex items-center gap-3">
                      <div className="flex-shrink-0 w-6 h-6 rounded-full bg-green-100 flex items-center justify-center">
                        <Check className="w-4 h-4 text-green-600" strokeWidth={2.5} />
                      </div>
                      <p className="text-[15px] text-gray-700 font-medium">
                        {feature}
                      </p>
                    </div>
                  ))}
                </div>

                {/* Channel Icons */}
                <div className="flex items-center gap-4">
                  <p className="text-[13px] text-gray-500 font-medium">
                    Available on:
                  </p>
                  <div className="flex items-center gap-3">
                    {[
                      { Icon: Phone, color: 'from-blue-500 to-blue-600' },
                      { Icon: MessageSquare, color: 'from-green-500 to-green-600' },
                      { Icon: MessageCircle, color: 'from-purple-500 to-purple-600' },
                      { Icon: Globe, color: 'from-gray-700 to-gray-900' }
                    ].map(({ Icon, color }, index) => (
                      <div key={index} className={`w-10 h-10 rounded-full bg-gradient-to-br ${color} flex items-center justify-center`}>
                        <Icon className="w-5 h-5 text-white" strokeWidth={2} />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Right: Login Form */}
            <div className="lg:pl-16">
              <div className="relative backdrop-blur-2xl bg-white/50 rounded-[32px] border border-gray-200/50 p-12">
                {/* Background Pattern */}
                <div className="absolute inset-0 opacity-5 rounded-[32px] overflow-hidden">
                  <div className="absolute inset-0" style={{
                    backgroundImage: 'radial-gradient(circle, gray 1px, transparent 1px)',
                    backgroundSize: '24px 24px'
                  }} />
                </div>

                <div className="relative">
                  <div className="text-center mb-10">
                    <h2 className="text-[32px] font-semibold tracking-tight text-gray-900 mb-2">
                      Welcome back
                    </h2>
                    <p className="text-[15px] text-gray-600">
                      Sign in to access your AI assistant
                    </p>
                  </div>

                  {/* Error Display */}
                  {error && (
                    <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-2xl flex items-start gap-3">
                      <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                      <p className="text-[13px] text-red-800 leading-relaxed">{error}</p>
                    </div>
                  )}

                  <form onSubmit={handleLogin} className="space-y-6">
                    {/* Email */}
                    <div>
                      <label className="block text-[13px] font-semibold text-gray-900 mb-3">
                        Email
                      </label>
                      <div className="relative">
                        <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" strokeWidth={2} />
                        <input
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="you@company.com"
                          autoComplete="username"
                          disabled={isLoading}
                          className="w-full pl-12 pr-4 py-4 bg-gray-50 border-0 rounded-2xl text-[15px] text-gray-900 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-gray-900/10 transition-all disabled:opacity-50"
                        />
                      </div>
                    </div>

                    {/* Password */}
                    <div>
                      <label className="block text-[13px] font-semibold text-gray-900 mb-3">
                        Password
                      </label>
                      <div className="relative">
                        <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" strokeWidth={2} />
                        <input
                          type="password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="••••••••"
                          autoComplete="current-password"
                          disabled={isLoading}
                          className="w-full pl-12 pr-4 py-4 bg-gray-50 border-0 rounded-2xl text-[15px] text-gray-900 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-gray-900/10 transition-all disabled:opacity-50"
                        />
                      </div>
                    </div>

                    {/* Remember & Forgot */}
                    <div className="flex items-center justify-between">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          className="w-4 h-4 rounded border-gray-300 text-gray-900 focus:ring-gray-900/10"
                        />
                        <span className="text-[13px] text-gray-700">
                          Remember me
                        </span>
                      </label>
                      <button
                        type="button"
                        className="text-[13px] font-semibold text-gray-900 hover:text-gray-700 transition-colors"
                      >
                        Forgot password?
                      </button>
                    </div>

                    {/* Submit Button */}
                    <button
                      type="submit"
                      disabled={isLoading}
                      className="group w-full flex items-center justify-center gap-2 px-6 py-4 bg-gray-900 text-white text-[15px] font-semibold rounded-full hover:bg-gray-800 transition-all duration-300 hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {isLoading ? (
                        <>
                          <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                          Signing in...
                        </>
                      ) : (
                        <>
                          Sign in
                          <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" strokeWidth={2.5} />
                        </>
                      )}
                    </button>
                  </form>

                  {/* Divider */}
                  <div className="relative my-6">
                    <div className="absolute inset-0 flex items-center">
                      <div className="w-full border-t border-gray-200/50"></div>
                    </div>
                    <div className="relative flex justify-center text-[11px] uppercase">
                      <span className="px-3 bg-white/50 text-gray-500 font-semibold tracking-wide">
                        Or continue with
                      </span>
                    </div>
                  </div>

                  {/* Google Sign-In Button */}
                  <div className="flex justify-center">
                    <div className="google-signin-wrapper">
                      <GoogleLogin
                        onSuccess={handleGoogleSuccess}
                        onError={handleGoogleError}
                        useOneTap={false}
                        theme="outline"
                        size="large"
                        text="continue_with"
                        shape="pill"
                      />
                    </div>
                  </div>

                  {/* Sign Up Link */}
                  <div className="mt-8 pt-8 border-t border-gray-200/50">
                    <p className="text-center text-[13px] text-gray-600">
                      Don't have an account?{' '}
                      <Link
                        to="/signup"
                        className="font-semibold text-gray-900 hover:underline"
                      >
                        Create account
                      </Link>
                    </p>
                  </div>
                </div>
              </div>

              {/* Trust Indicators */}
              <div className="mt-8 text-center">
                <p className="text-[11px] text-gray-500 mb-3">
                  Trusted by sales teams worldwide
                </p>
                <div className="flex items-center justify-center gap-3">
                  {['🔒 Enterprise Security', '🎙️ Voice-First', '🌐 Ubiquitous'].map((badge, index) => (
                    <span key={index} className="text-[11px] text-gray-600 px-3 py-1 bg-gray-100 rounded-full">
                      {badge}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

export default function Login() {
  return <LoginContent />;
}
