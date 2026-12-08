import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { GoogleLogin, type CredentialResponse } from '@react-oauth/google';
import { User, Mail, Lock, AlertCircle, Check, X, Sparkles, Shield } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

// Component definition

interface PasswordStrength {
  score: number;
  feedback: string[];
  color: string;
  label: string;
}

function SignUpContent() {
  const navigate = useNavigate();
  const { register, loginWithGoogle } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Password strength calculation
  const calculatePasswordStrength = (pwd: string): PasswordStrength => {
    let score = 0;
    const feedback: string[] = [];

    if (pwd.length >= 12) {
      score += 20;
    } else {
      feedback.push('At least 12 characters');
    }

    if (/[A-Z]/.test(pwd)) {
      score += 20;
    } else {
      feedback.push('One uppercase letter');
    }

    if (/[a-z]/.test(pwd)) {
      score += 20;
    } else {
      feedback.push('One lowercase letter');
    }

    if (/[0-9]/.test(pwd)) {
      score += 20;
    } else {
      feedback.push('One number');
    }

    if (/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(pwd)) {
      score += 20;
    } else {
      feedback.push('One special character');
    }

    // Bonus points for length
    if (pwd.length >= 16) score += 10;
    if (pwd.length >= 20) score += 10;

    let label = 'Weak';
    let color = 'red';

    if (score >= 80) {
      label = 'Strong';
      color = 'green';
    } else if (score >= 60) {
      label = 'Good';
      color = 'yellow';
    } else if (score >= 40) {
      label = 'Fair';
      color = 'orange';
    }

    return { score, feedback, color, label };
  };

  const passwordStrength = password ? calculatePasswordStrength(password) : null;

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      // Validate all fields
      if (!name.trim()) {
        throw new Error('Please enter your full name');
      }

      if (!email || !password || !confirmPassword) {
        throw new Error('All fields are required');
      }

      if (password !== confirmPassword) {
        throw new Error('Passwords do not match');
      }

      // Register the user
      await register(email, password, name.trim());
      navigate('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed. Please try again.');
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
      setError(err instanceof Error ? err.message : 'Google sign-up failed. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleError = () => {
    setError('Google sign-up failed. Please try again or use email/password.');
  };

  return (
    <div className="min-h-screen bg-white">
      {/* Sign Up Section */}
      <section className="min-h-screen flex items-center">
        <div className="max-w-[1440px] mx-auto px-6 lg:px-12 w-full py-16">
          <div className="max-w-[480px] mx-auto">
            {/* Back to Login Link */}
            <div className="mb-8">
              <Link
                to="/login"
                className="inline-flex items-center gap-2 text-[13px] text-gray-600 hover:text-gray-900 transition-colors"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                </svg>
                Back to login
              </Link>
            </div>

            {/* Sign Up Card */}
            <div className="relative backdrop-blur-2xl bg-white/50 rounded-[32px] border border-gray-200/50 p-12-900/10">
              {/* Background Pattern */}
              <div className="absolute inset-0 opacity-5 rounded-[32px] overflow-hidden">
                <div className="absolute inset-0" style={{
                  backgroundImage: 'radial-gradient(circle, gray 1px, transparent 1px)',
                  backgroundSize: '24px 24px'
                }} />
              </div>

              <div className="relative">
                <div className="text-center mb-10">
                  <div className="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-br from-gray-900 to-gray-700 rounded-[20px] mb-6">
                    <Shield className="w-8 h-8 text-white" strokeWidth={2} />
                  </div>
                  <h2 className="text-[32px] font-semibold tracking-tight text-gray-900 mb-2">
                    Create your account
                  </h2>
                  <p className="text-[15px] text-gray-600">
                    Join DocuScout and start quoting
                  </p>
                </div>

                {/* Error Display */}
                {error && (
                  <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-2xl flex items-start gap-3">
                    <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                    <p className="text-[13px] text-red-800 leading-relaxed">{error}</p>
                  </div>
                )}

                {/* Sign-Up Form */}
                <form onSubmit={handleSignUp} className="space-y-6">
                  {/* Full Name */}
                  <div>
                    <label className="block text-[13px] font-semibold text-gray-900 mb-3">
                      Full Name
                    </label>
                    <div className="relative">
                      <User className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" strokeWidth={2} />
                      <input
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="John Doe"
                        disabled={isLoading}
                        className="w-full pl-12 pr-4 py-4 bg-gray-50 border-0 rounded-2xl text-[15px] text-gray-900 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-gray-900/10 transition-all disabled:opacity-50"
                      />
                    </div>
                  </div>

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
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Create a strong password"
                        disabled={isLoading}
                        className="w-full pl-12 pr-4 py-4 bg-gray-50 border-0 rounded-2xl text-[15px] text-gray-900 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-gray-900/10 transition-all disabled:opacity-50"
                      />
                    </div>

                    {/* Password Strength Indicator */}
                    {password && passwordStrength && (
                      <div className="mt-4 space-y-3">
                        {/* Strength Bar */}
                        <div>
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-[11px] font-semibold text-gray-600">Password Strength</span>
                            <span className={`text-[11px] font-semibold ${
                              passwordStrength.color === 'green' ? 'text-green-600' :
                              passwordStrength.color === 'yellow' ? 'text-yellow-600' :
                              passwordStrength.color === 'orange' ? 'text-orange-600' :
                              'text-red-600'
                            }`}>
                              {passwordStrength.label}
                            </span>
                          </div>
                          <div className="w-full h-2 bg-gray-200 rounded-full overflow-hidden">
                            <div
                              className={`h-full transition-all duration-300 ${
                                passwordStrength.color === 'green' ? 'bg-green-500' :
                                passwordStrength.color === 'yellow' ? 'bg-yellow-500' :
                                passwordStrength.color === 'orange' ? 'bg-orange-500' :
                                'bg-red-500'
                              }`}
                              style={{ width: `${passwordStrength.score}%` }}
                            />
                          </div>
                        </div>

                        {/* Requirements Checklist */}
                        <div className="space-y-2">
                          {passwordStrength.feedback.length > 0 ? (
                            passwordStrength.feedback.map((item, index) => (
                              <div key={index} className="flex items-center gap-2">
                                <X className="w-3.5 h-3.5 text-red-500" strokeWidth={3} />
                                <span className="text-[11px] text-gray-600">{item}</span>
                              </div>
                            ))
                          ) : (
                            <div className="flex items-center gap-2">
                              <Check className="w-3.5 h-3.5 text-green-600" strokeWidth={3} />
                              <span className="text-[11px] text-green-600 font-medium">All requirements met!</span>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Confirm Password */}
                  <div>
                    <label className="block text-[13px] font-semibold text-gray-900 mb-3">
                      Confirm Password
                    </label>
                    <div className="relative">
                      <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" strokeWidth={2} />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Confirm your password"
                        disabled={isLoading}
                        className="w-full pl-12 pr-4 py-4 bg-gray-50 border-0 rounded-2xl text-[15px] text-gray-900 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-gray-900/10 transition-all disabled:opacity-50"
                      />
                    </div>
                    {confirmPassword && password !== confirmPassword && (
                      <p className="mt-2 text-[11px] text-red-600 flex items-center gap-1">
                        <X className="w-3 h-3" strokeWidth={3} />
                        Passwords do not match
                      </p>
                    )}
                    {confirmPassword && password === confirmPassword && (
                      <p className="mt-2 text-[11px] text-green-600 flex items-center gap-1">
                        <Check className="w-3 h-3" strokeWidth={3} />
                        Passwords match
                      </p>
                    )}
                  </div>

                  {/* Show Password Toggle */}
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      id="showPassword"
                      checked={showPassword}
                      onChange={(e) => setShowPassword(e.target.checked)}
                      className="w-4 h-4 rounded border-gray-300 text-gray-900 focus:ring-gray-900/10"
                    />
                    <label htmlFor="showPassword" className="text-[13px] text-gray-600 cursor-pointer">
                      Show passwords
                    </label>
                  </div>

                  {/* Submit Button */}
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full bg-gradient-to-r from-gray-900 to-gray-800 text-white py-4 rounded-2xl font-semibold text-[15px] hover:from-gray-800 hover:to-gray-700 transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    {isLoading ? (
                      <span className="inline-block w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4" strokeWidth={2.5} />
                        Create Account
                      </>
                    )}
                  </button>
                </form>

                {/* Divider */}
                <div className="relative my-8">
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
                      text="signup_with"
                      shape="pill"
                      width="100%"
                    />
                  </div>
                </div>

                {/* Sign In Link */}
                <div className="mt-8 pt-8 border-t border-gray-200/50 text-center">
                  <p className="text-[13px] text-gray-600">
                    Already have an account?{' '}
                    <Link
                      to="/login"
                      className="font-semibold text-gray-900 hover:underline"
                    >
                      Sign in
                    </Link>
                  </p>
                </div>
              </div>
            </div>

            {/* Security Notice */}
            <div className="mt-6 text-center">
              <p className="text-[11px] text-gray-500">
                By creating an account, you agree to our Terms of Service and Privacy Policy
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

export default function SignUp() {
  return <SignUpContent />;
}
