import { useState, useEffect, useRef } from 'react';
import { User, Lock, Mail, Building, Shield, Check, AlertCircle, CreditCard, Zap, Users, Plus, X, Trash2, Crown, UserCog, Search, FileText, ToggleLeft, ToggleRight, Globe, Camera } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTranslation } from 'react-i18next';
import LanguageSelector from '../components/LanguageSelector';
import type { TeamMember, UserRole } from '../types';

export default function MyProfile() {
  const { user, updateUser } = useAuth();
  const { t } = useTranslation();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [subscription, setSubscription] = useState<any>(null);
  const [loadingBilling, setLoadingBilling] = useState(true);
  const [billingError, setBillingError] = useState('');
  const [offer, setOffer] = useState<any>(null);
  const [seatMembers, setSeatMembers] = useState<any[]>([]);
  const [seatSelection, setSeatSelection] = useState<string[]>([]);
  const [seatPayer, setSeatPayer] = useState('');
  const [savingSeats, setSavingSeats] = useState(false);
  const displayedPrice = offer ? new Intl.NumberFormat(undefined, { style: 'currency', currency: offer.currency }).format(offer.amountCents / 100) : '';
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [passwordSuccess, setPasswordSuccess] = useState(false);

  // Team management state
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [loadingTeam, setLoadingTeam] = useState(true);
  const [showAddMember, setShowAddMember] = useState(false);
  const [newMemberEmail, setNewMemberEmail] = useState('');
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberCanCreateQuotes, setNewMemberCanCreateQuotes] = useState(true);
  const [teamSearchQuery, setTeamSearchQuery] = useState('');
  const [addMemberError, setAddMemberError] = useState('');
  const [isAddingMember, setIsAddingMember] = useState(false);
  const [avatarError, setAvatarError] = useState('');

  // Fetch subscription status on mount
  useEffect(() => {
    const fetchSubscription = async () => {
      try {
        const response = await fetch('/api/billing/subscription', {
          credentials: 'include',
        });
        const data = await response.json();
        if (data.success) {
          setSubscription(data.subscription);
        }
      } catch (error) {
        console.error('Failed to load subscription:', error);
      } finally {
        setLoadingBilling(false);
      }
    };
    fetchSubscription();
    fetch('/api/billing/offer', { credentials: 'include' }).then(r => r.json()).then(data => {
      if (data.success) setOffer(data.offer);
    }).catch(() => {});
    fetch('/api/billing/seats', { credentials: 'include' }).then(r => r.json()).then(data => {
      if (data.success) {
        setSeatMembers(data.members); setSeatPayer(data.payerId);
        setSeatSelection(data.members.filter((member: any) => member.assigned).map((member: any) => member.id));
      }
    }).catch(() => {});
  }, []);

  const saveSeats = async () => {
    setSavingSeats(true); setBillingError('');
    try {
      const response = await fetch('/api/billing/seats', { method: 'PUT', credentials: 'include',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userIds: seatSelection }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Seat changes could not be saved.');
    } catch (error) { setBillingError(error instanceof Error ? error.message : 'Seat changes could not be saved.'); }
    finally { setSavingSeats(false); }
  };

  // Fetch team members
  useEffect(() => {
    const fetchTeamMembers = async () => {
      try {
        // Simulate API call - replace with actual API in production
        const mockTeamMembers: TeamMember[] = [
          {
            id: '1',
            name: user?.name || 'Current User',
            email: user?.email || 'user@example.com',
            role: 'admin',
            canCreateQuotes: true,
            status: 'active',
            addedAt: new Date('2024-01-01'),
            addedBy: 'system',
            lastActive: new Date(),
          },
        ];

        setTeamMembers(mockTeamMembers);
      } catch (error) {
        console.error('Failed to load team members:', error);
      } finally {
        setLoadingTeam(false);
      }
    };

    fetchTeamMembers();
  }, [user]);

  // Check if current user is admin
  const isAdmin = user?.role === 'admin' || teamMembers.find(m => m.email === user?.email)?.role === 'admin';

  // Filter team members based on search
  const filteredTeamMembers = teamMembers.filter(member =>
    member.name.toLowerCase().includes(teamSearchQuery.toLowerCase()) ||
    member.email.toLowerCase().includes(teamSearchQuery.toLowerCase())
  );

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddMemberError('');
    setIsAddingMember(true);

    try {
      // Validate email
      if (!newMemberEmail || !newMemberName) {
        throw new Error(t('profile.nameRequired'));
      }

      // Check if email already exists
      if (teamMembers.some(m => m.email === newMemberEmail)) {
        throw new Error(t('profile.emailExists'));
      }

      // All new members are "member" role, admin toggles quote creation
      const newMember: TeamMember = {
        id: Date.now().toString(),
        name: newMemberName,
        email: newMemberEmail,
        role: 'member',
        canCreateQuotes: newMemberCanCreateQuotes,
        status: 'pending',
        addedAt: new Date(),
        addedBy: user?.email || 'admin',
      };

      setTeamMembers([...teamMembers, newMember]);
      setShowAddMember(false);
      setNewMemberEmail('');
      setNewMemberName('');
      setNewMemberCanCreateQuotes(true);
    } catch (error) {
      setAddMemberError(error instanceof Error ? error.message : 'Failed to add team member');
    } finally {
      setIsAddingMember(false);
    }
  };

  const handleToggleQuoteCreation = (memberId: string) => {
    setTeamMembers(teamMembers.map(m =>
      m.id === memberId ? { ...m, canCreateQuotes: !m.canCreateQuotes } : m
    ));
  };

  const handleRemoveMember = async (memberId: string) => {
    if (!confirm(t('profile.removeConfirm'))) return;
    setTeamMembers(teamMembers.filter(m => m.id !== memberId));
  };

  const getRoleColor = (role: UserRole) => {
    return role === 'admin' ? 'from-purple-500 to-purple-600' : 'from-blue-500 to-blue-600';
  };

  const getRoleBadgeColor = (role: UserRole) => {
    return role === 'admin'
      ? 'bg-purple-100 text-purple-700 border-purple-200'
      : 'bg-blue-100 text-blue-700 border-blue-200';
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError('');
    setPasswordSuccess(false);

    // Validation
    if (!currentPassword || !newPassword || !confirmPassword) {
      setPasswordError(t('profile.passwordError'));
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError(t('profile.passwordMismatch'));
      return;
    }

    if (newPassword.length < 12) {
      setPasswordError(t('profile.passwordShort'));
      return;
    }

    // Check password strength
    const hasLowercase = /[a-z]/.test(newPassword);
    const hasUppercase = /[A-Z]/.test(newPassword);
    const hasNumber = /\d/.test(newPassword);
    const hasSpecial = /[^a-zA-Z0-9]/.test(newPassword);

    if (!hasLowercase || !hasUppercase || !hasNumber || !hasSpecial) {
      setPasswordError('Password must contain uppercase, lowercase, number, and special character');
      return;
    }

    setIsChangingPassword(true);

    try {
      const response = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include', // Include cookies
        body: JSON.stringify({
          currentPassword,
          newPassword,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Failed to change password');
      }

      setPasswordSuccess(true);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');

      // Auto-hide success message after 5 seconds
      setTimeout(() => setPasswordSuccess(false), 5000);
    } catch (error) {
      setPasswordError(error instanceof Error ? error.message : 'Failed to change password');
    } finally {
      setIsChangingPassword(false);
    }
  };

  const handleUpgrade = async (plan: 'professional' | 'enterprise') => {
    setBillingError('');
    try {
      const response = await fetch('/api/billing/create-checkout-session', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ plan }),
      });

      const data = await response.json();

      if (!response.ok) throw new Error(data.error || 'Checkout is unavailable. Please try again.');
      if (data.success && data.state === 'bound') {
        setBillingError('This purchase already exists. Use Manage Billing to review it.');
      }
      if (data.success && data.url) {
        // Redirect to Stripe checkout
        window.location.href = data.url;
      }
    } catch (error) {
      setBillingError(error instanceof Error ? error.message : 'Checkout is unavailable. Please try again.');
    }
  };

  const handleManageBilling = async () => {
    setBillingError('');
    try {
      const response = await fetch('/api/billing/create-portal-session', {
        method: 'POST',
        credentials: 'include',
      });

      const data = await response.json();

      if (!response.ok) throw new Error(data.error || 'Billing portal is unavailable. Please try again.');
      if (data.success && data.url) {
        // Redirect to Stripe customer portal
        window.location.href = data.url;
      }
    } catch (error) {
      setBillingError(error instanceof Error ? error.message : 'Billing portal is unavailable. Please try again.');
    }
  };

  const userInitials = (user?.name || user?.email || 'U')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

  const handleAvatarSelection = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setAvatarError('');

    if (!file.type.startsWith('image/')) {
      setAvatarError('Please select an image file.');
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setAvatarError('Image must be smaller than 2MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateUser({ picture: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveAvatar = () => {
    updateUser({ picture: undefined });
    setAvatarError('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-6 lg:space-y-8">
      {/* Profile Information */}
      <div className="bg-white/70 backdrop-blur-sm rounded-3xl border border-gray-100 p-4 sm:p-6 lg:p-8">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center flex-shrink-0">
            <User className="w-5 h-5 text-white" strokeWidth={2} />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl lg:text-2xl font-semibold text-gray-900">Profile Information</h2>
            <p className="text-xs sm:text-sm text-gray-600">View and manage your account details</p>
          </div>
        </div>

        <div className="space-y-4">
          <div className="p-4 bg-gray-50/80 rounded-2xl border border-gray-100">
            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="w-20 h-20 rounded-full overflow-hidden bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center text-white text-2xl font-semibold flex-shrink-0">
                {user?.picture ? (
                  <img src={user.picture} alt={user?.name || 'User avatar'} className="w-full h-full object-cover" />
                ) : (
                  <span>{userInitials || 'U'}</span>
                )}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-3 mb-2">
                  <Camera className="w-5 h-5 text-gray-600" strokeWidth={2} />
                  <span className="text-sm font-semibold text-gray-900">Profile Photo</span>
                </div>
                <p className="text-sm text-gray-600 mb-3">Use an avatar in the navigation menu and account settings.</p>
                <div className="flex flex-wrap gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarSelection}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-4 py-2 bg-gray-900 text-white rounded-xl text-sm font-semibold hover:bg-gray-800 transition-all"
                  >
                    Change Avatar
                  </button>
                  {user?.picture && (
                    <button
                      type="button"
                      onClick={handleRemoveAvatar}
                      className="px-4 py-2 bg-red-50 text-red-600 rounded-xl text-sm font-semibold hover:bg-red-100 transition-all"
                    >
                      Remove Avatar
                    </button>
                  )}
                </div>
                {avatarError && <p className="text-sm text-red-600 mt-3">{avatarError}</p>}
              </div>
            </div>
          </div>

          {/* Name */}
          <div className="p-4 bg-gray-50/80 rounded-2xl border border-gray-100">
            <div className="flex items-center gap-3 mb-2">
              <User className="w-5 h-5 text-gray-600" strokeWidth={2} />
              <span className="text-sm font-semibold text-gray-900">Full Name</span>
            </div>
            <p className="text-sm text-gray-700 pl-8">
              {user?.name}
            </p>
          </div>

          {/* Email */}
          <div className="p-4 bg-gray-50/80 rounded-2xl border border-gray-100">
            <div className="flex items-center gap-3 mb-2">
              <Mail className="w-5 h-5 text-gray-600" strokeWidth={2} />
              <span className="text-sm font-semibold text-gray-900">Email Address</span>
            </div>
            <p className="text-sm text-gray-700 pl-8 break-all">{user?.email}</p>
          </div>

          {/* Role */}
          <div className="p-4 bg-gray-50/80 rounded-2xl border border-gray-100">
            <div className="flex items-center gap-3 mb-2">
              <Shield className="w-5 h-5 text-gray-600" strokeWidth={2} />
              <span className="text-sm font-semibold text-gray-900">Role</span>
            </div>
            <p className="text-sm text-gray-700 pl-8 capitalize">{user?.role || 'Sales'}</p>
          </div>

          {/* Language Preference */}
          <div className="p-4 bg-gray-50/80 rounded-2xl border border-gray-100">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-3">
                <Globe className="w-5 h-5 text-gray-600" strokeWidth={2} />
                <span className="text-sm font-semibold text-gray-900">{t('language.select')}</span>
              </div>
              <LanguageSelector />
            </div>
            <p className="text-xs text-gray-600 pl-8">
              {t('language.description')}
            </p>
          </div>

          {/* Organization */}
          {user?.organization && (
            <div className="p-4 bg-gray-50/80 rounded-2xl border border-gray-100">
              <div className="flex items-center gap-3 mb-2">
                <Building className="w-5 h-5 text-gray-600" strokeWidth={2} />
                <span className="text-sm font-semibold text-gray-900">Organization</span>
              </div>
              <p className="text-sm text-gray-700 pl-8">{user.organization}</p>
            </div>
          )}
        </div>
      </div>

      {/* Change Password */}
      <div className="bg-white/70 backdrop-blur-sm rounded-3xl border border-gray-100 p-4 sm:p-6 lg:p-8">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-orange-500 to-red-600 flex items-center justify-center flex-shrink-0">
            <Lock className="w-5 h-5 text-white" strokeWidth={2} />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl lg:text-2xl font-semibold text-gray-900">Change Password</h2>
            <p className="text-xs sm:text-sm text-gray-600">Update your password to keep your account secure</p>
          </div>
        </div>

        <form onSubmit={handleChangePassword} className="space-y-4">
          {/* Current Password */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Current Password
            </label>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Enter your current password"
              className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-sm text-gray-900 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-gray-900/10 transition-all"
              disabled={isChangingPassword}
            />
          </div>

          {/* New Password */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              New Password
            </label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Enter your new password"
              className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-sm text-gray-900 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-gray-900/10 transition-all"
              disabled={isChangingPassword}
            />
            <p className="text-xs text-gray-500 mt-2">
              Password must be at least 12 characters and include uppercase, lowercase, number, and special character
            </p>
          </div>

          {/* Confirm New Password */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Confirm New Password
            </label>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Confirm your new password"
              className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-sm text-gray-900 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-gray-900/10 transition-all"
              disabled={isChangingPassword}
            />
          </div>

          {/* Error Message */}
          {passwordError && (
            <div className="flex items-start gap-3 p-4 bg-red-50 border border-red-200 rounded-xl">
              <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" strokeWidth={2} />
              <div className="flex-1">
                <p className="text-sm font-semibold text-red-900">Error</p>
                <p className="text-sm text-red-700">{passwordError}</p>
              </div>
            </div>
          )}

          {/* Success Message */}
          {passwordSuccess && (
            <div className="flex items-start gap-3 p-4 bg-green-50 border border-green-200 rounded-xl">
              <Check className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" strokeWidth={2} />
              <div className="flex-1">
                <p className="text-sm font-semibold text-green-900">Success</p>
                <p className="text-sm text-green-700">Your password has been changed successfully</p>
              </div>
            </div>
          )}

          {/* Submit Button */}
          <button
            type="submit"
            disabled={isChangingPassword}
            className="w-full px-6 py-3 bg-gray-900 text-white rounded-xl text-sm font-semibold hover:bg-gray-800 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {isChangingPassword ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                Changing Password...
              </>
            ) : (
              <>
                <Lock className="w-4 h-4" strokeWidth={2} />
                Change Password
              </>
            )}
          </button>
        </form>
      </div>

      {/* Billing & Subscription */}
      <div className="bg-white/70 backdrop-blur-sm rounded-3xl border border-gray-100 p-4 sm:p-6 lg:p-8">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-green-500 to-emerald-600 flex items-center justify-center flex-shrink-0">
            <CreditCard className="w-5 h-5 text-white" strokeWidth={2} />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl lg:text-2xl font-semibold text-gray-900">Billing & Subscription</h2>
            <p className="text-xs sm:text-sm text-gray-600">Manage your subscription and billing</p>
          </div>
        </div>

        {loadingBilling ? (
          <div className="flex items-center justify-center py-12">
            <div className="w-8 h-8 border-4 border-gray-900 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : (
          <div className="space-y-6">
            {/* Current Plan */}
            <div className="p-6 bg-gradient-to-br from-gray-50 to-gray-100/50 rounded-2xl border border-gray-200">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <p className="text-sm font-medium text-gray-600 mb-1">Current Plan</p>
                  <div className="flex items-center gap-3">
                    <h3 className="text-2xl font-bold text-gray-900 capitalize">
                      {subscription?.plan || 'Free'}
                    </h3>
                    {subscription?.plan === 'free' && (
                      <span className="px-3 py-1 bg-gray-200 text-gray-700 rounded-full text-xs font-semibold">
                        FREE
                      </span>
                    )}
                    {subscription?.plan === 'professional' && (
                      <span className="px-3 py-1 bg-blue-500 text-white rounded-full text-xs font-semibold">
                        PRO
                      </span>
                    )}
                    {subscription?.plan === 'enterprise' && (
                      <span className="px-3 py-1 bg-purple-500 text-white rounded-full text-xs font-semibold">
                        ENTERPRISE
                      </span>
                    )}
                  </div>
                </div>
                {subscription?.plan !== 'free' && subscription?.plan !== 'enterprise' && (
                  <div className="text-right">
                    <p className="text-3xl font-bold text-gray-900">{displayedPrice}</p>
                    <p className="text-sm text-gray-600">per month</p>
                  </div>
                )}
              </div>

              {subscription?.currentPeriodEnd && (
                <p className="text-sm text-gray-600">
                  {subscription.cancelAtPeriodEnd ? (
                    <>Expires on {new Date(subscription.currentPeriodEnd).toLocaleDateString()}</>
                  ) : (
                    <>Renews on {new Date(subscription.currentPeriodEnd).toLocaleDateString()}</>
                  )}
                </p>
              )}
            </div>

            {billingError && <p role="alert" className="text-sm text-red-700">{billingError}</p>}
            {offer && <p className="text-sm text-gray-600">{offer.testMode ? 'Test checkout. No real payment.' : `Sold by ${offer.seller}.`} {offer.seats} seats. Cancel at the end of your paid month.</p>}
            {/* Upgrade Options */}
            {subscription?.plan === 'free' && offer?.canManage && !offer.hasPurchase && (
              <div className="grid sm:grid-cols-2 gap-4">
                {/* Professional Plan */}
                <div className="p-6 bg-white rounded-2xl border-2 border-blue-200 hover:border-blue-400 transition-all">
                  <div className="flex items-center gap-2 mb-3">
                    <Zap className="w-5 h-5 text-blue-600" strokeWidth={2} />
                    <h4 className="text-lg font-bold text-gray-900">Professional</h4>
                  </div>
                  <p className="text-3xl font-bold text-gray-900 mb-1">{displayedPrice}</p>
                  <p className="text-sm text-gray-600 mb-4">per month</p>
                  <ul className="space-y-2 mb-6">
                    <li className="flex items-start gap-2 text-sm text-gray-700">
                      <Check className="w-4 h-4 text-green-600 flex-shrink-0 mt-0.5" strokeWidth={2} />
                      <span>1-click quote creation</span>
                    </li>
                    <li className="flex items-start gap-2 text-sm text-gray-700">
                      <Check className="w-4 h-4 text-green-600 flex-shrink-0 mt-0.5" strokeWidth={2} />
                      <span>Voice-first AI assistant</span>
                    </li>
                    <li className="flex items-start gap-2 text-sm text-gray-700">
                      <Check className="w-4 h-4 text-green-600 flex-shrink-0 mt-0.5" strokeWidth={2} />
                      <span>Advanced pricing rules</span>
                    </li>
                    <li className="flex items-start gap-2 text-sm text-gray-700">
                      <Check className="w-4 h-4 text-green-600 flex-shrink-0 mt-0.5" strokeWidth={2} />
                      <span>Priority support</span>
                    </li>
                  </ul>
                  <button
                    onClick={() => handleUpgrade('professional')}
                    className="w-full px-6 py-3 bg-blue-600 text-white rounded-xl text-sm font-semibold hover:bg-blue-700 transition-all duration-200"
                  >
                    Upgrade to Pro
                  </button>
                </div>

                {/* Historical Enterprise offer stays unavailable in this fixed-plan flow. */}
                {!offer && <div className="p-6 bg-white rounded-2xl border-2 border-purple-200 hover:border-purple-400 transition-all">
                  <div className="flex items-center gap-2 mb-3">
                    <Building className="w-5 h-5 text-purple-600" strokeWidth={2} />
                    <h4 className="text-lg font-bold text-gray-900">Enterprise</h4>
                  </div>
                  <p className="text-3xl font-bold text-gray-900 mb-1">Custom</p>
                  <p className="text-sm text-gray-600 mb-4">pricing</p>
                  <ul className="space-y-2 mb-6">
                    <li className="flex items-start gap-2 text-sm text-gray-700">
                      <Check className="w-4 h-4 text-green-600 flex-shrink-0 mt-0.5" strokeWidth={2} />
                      <span>Unlimited users</span>
                    </li>
                    <li className="flex items-start gap-2 text-sm text-gray-700">
                      <Check className="w-4 h-4 text-green-600 flex-shrink-0 mt-0.5" strokeWidth={2} />
                      <span>CPQ integrations</span>
                    </li>
                    <li className="flex items-start gap-2 text-sm text-gray-700">
                      <Check className="w-4 h-4 text-green-600 flex-shrink-0 mt-0.5" strokeWidth={2} />
                      <span>Custom workflows</span>
                    </li>
                    <li className="flex items-start gap-2 text-sm text-gray-700">
                      <Check className="w-4 h-4 text-green-600 flex-shrink-0 mt-0.5" strokeWidth={2} />
                      <span>SLA guarantee</span>
                    </li>
                  </ul>
                  <button
                    onClick={() => handleUpgrade('enterprise')}
                    className="w-full px-6 py-3 bg-purple-600 text-white rounded-xl text-sm font-semibold hover:bg-purple-700 transition-all duration-200"
                  >
                    Contact Sales
                  </button>
                </div>}
              </div>
            )}

            {/* Manage Billing Button (for paid plans) */}
            {offer?.canManage && offer.hasPurchase && (
              <button
                onClick={handleManageBilling}
                className="w-full px-6 py-3 bg-gray-900 text-white rounded-xl text-sm font-semibold hover:bg-gray-800 transition-all duration-200 flex items-center justify-center gap-2"
              >
                <CreditCard className="w-4 h-4" strokeWidth={2} />
                Manage Billing
              </button>
            )}
            {offer?.canManage && seatMembers.length > 0 && <fieldset className="space-y-3 rounded-2xl border border-gray-200 p-5">
              <legend className="px-2 font-semibold">Quote access: {seatSelection.length} of {offer.seats} seats</legend>
              {seatMembers.map(member => <label key={member.id} className="flex items-center gap-3 text-sm">
                <input type="checkbox" checked={seatSelection.includes(member.id)} disabled={member.id === seatPayer || savingSeats}
                  onChange={event => setSeatSelection(current => event.target.checked ? [...current, member.id] : current.filter(id => id !== member.id))} />
                <span className="min-w-0 flex-1 break-words">{member.name} ({member.email}){member.id === seatPayer ? ' · Billing owner' : ''}</span>
              </label>)}
              <button type="button" onClick={saveSeats} disabled={savingSeats || seatSelection.length > offer.seats}
                className="rounded-xl bg-gray-900 px-4 py-2 text-sm text-white disabled:opacity-50">{savingSeats ? 'Saving...' : 'Save seats'}</button>
            </fieldset>}
          </div>
        )}
      </div>

      {/* Team Management Section */}
      <div className="bg-white/70 backdrop-blur-sm rounded-3xl border border-gray-100 p-4 sm:p-6 lg:p-8">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-indigo-500 to-blue-600 flex items-center justify-center flex-shrink-0">
              <Users className="w-5 h-5 text-white" strokeWidth={2} />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl lg:text-2xl font-semibold text-gray-900">{t('profile.team')}</h2>
              <p className="text-xs sm:text-sm text-gray-600">{t('profile.teamSubtitle')}</p>
            </div>
          </div>
          {isAdmin && (
            <button
              onClick={() => setShowAddMember(true)}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-xl text-sm font-semibold hover:bg-blue-700 transition-all"
            >
              <Plus className="w-4 h-4" strokeWidth={2} />
              {t('profile.addMember')}
            </button>
          )}
        </div>

        {loadingTeam ? (
          <div className="flex items-center justify-center py-12">
            <div className="w-8 h-8 border-4 border-gray-900 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : (
          <>
            {/* Search Bar */}
            {teamMembers.length > 3 && (
              <div className="mb-6">
                <div className="relative">
                  <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" strokeWidth={2} />
                  <input
                    type="text"
                    placeholder={t('profile.searchMembers')}
                    value={teamSearchQuery}
                    onChange={(e) => setTeamSearchQuery(e.target.value)}
                    className="w-full pl-12 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm text-gray-900 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-all"
                  />
                </div>
              </div>
            )}

            {/* Team Members List */}
            <div className="space-y-3">
              {filteredTeamMembers.length === 0 ? (
                <div className="text-center py-12">
                  <Users className="w-12 h-12 text-gray-300 mx-auto mb-3" strokeWidth={1.5} />
                  <p className="text-sm text-gray-600">
                    {teamSearchQuery ? t('profile.noMembersFound') : t('profile.noMembers')}
                  </p>
                </div>
              ) : (
                filteredTeamMembers.map((member) => {
                  const RoleIcon = member.role === 'admin' ? Crown : UserCog;
                  const roleName = member.role === 'admin' ? t('profile.admin') : t('profile.member');

                  return (
                    <div
                      key={member.id}
                      className="flex items-center justify-between p-4 bg-gray-50/80 rounded-2xl border border-gray-100 hover:border-gray-200 transition-all"
                    >
                      <div className="flex min-w-0 items-center gap-4 flex-1">
                        {/* Avatar */}
                        <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${getRoleColor(member.role)} flex items-center justify-center flex-shrink-0`}>
                          <span className="text-white font-semibold text-lg">
                            {member.name.charAt(0).toUpperCase()}
                          </span>
                        </div>

                        {/* Member Info */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <p className="text-sm font-semibold text-gray-900 truncate">{member.name}</p>
                            {member.email === user?.email && (
                              <span className="px-2 py-0.5 bg-gray-200 text-gray-700 rounded-full text-xs font-semibold">
                                {t('profile.you')}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-gray-600 truncate mb-2">{member.email}</p>

                          {/* Role Badge */}
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold border ${getRoleBadgeColor(member.role)}`}>
                              <RoleIcon className="w-3.5 h-3.5" strokeWidth={2} />
                              {roleName}
                            </span>
                            {member.status === 'pending' && (
                              <span className="px-2 py-1 bg-yellow-100 text-yellow-700 rounded-lg text-xs font-semibold border border-yellow-200">
                                {t('profile.pending')}
                              </span>
                            )}
                            {/* Quote Creation Permission - Only show for members */}
                            {member.role === 'member' && (
                              <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold border ${
                                member.canCreateQuotes
                                  ? 'bg-green-100 text-green-700 border-green-200'
                                  : 'bg-gray-100 text-gray-600 border-gray-200'
                              }`}>
                                <FileText className="w-3.5 h-3.5" strokeWidth={2} />
                                {member.canCreateQuotes ? t('profile.canCreateQuotes') : t('profile.viewOnly')}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Actions */}
                      {isAdmin && member.email !== user?.email && (
                        <div className="flex items-center gap-2">
                          {/* Toggle Quote Creation for Members */}
                          {member.role === 'member' && (
                            <button
                              onClick={() => handleToggleQuoteCreation(member.id)}
                              className={`p-2 rounded-lg transition-all ${
                                member.canCreateQuotes
                                  ? 'text-green-600 hover:bg-green-50'
                                  : 'text-gray-600 hover:bg-gray-100'
                              }`}
                              title={member.canCreateQuotes ? t('profile.disableQuotes') : t('profile.enableQuotes')}
                            >
                              {member.canCreateQuotes ? (
                                <ToggleRight className="w-5 h-5" strokeWidth={2} />
                              ) : (
                                <ToggleLeft className="w-5 h-5" strokeWidth={2} />
                              )}
                            </button>
                          )}
                          <button
                            onClick={() => handleRemoveMember(member.id)}
                            className="p-2 text-gray-600 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                            title={t('profile.removeMember')}
                          >
                            <Trash2 className="w-4 h-4" strokeWidth={2} />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Team Stats */}
            <div className="mt-6 grid grid-cols-2 gap-4">
              <div className="p-4 bg-purple-50 rounded-xl border border-purple-200">
                <p className="text-2xl font-bold text-purple-900">{teamMembers.filter(m => m.role === 'admin').length}</p>
                <p className="text-xs text-purple-700 mt-1">{t('profile.admins')}</p>
              </div>
              <div className="p-4 bg-blue-50 rounded-xl border border-blue-200">
                <p className="text-2xl font-bold text-blue-900">{teamMembers.filter(m => m.role === 'member').length}</p>
                <p className="text-xs text-blue-700 mt-1">{t('profile.members')}</p>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Add Member Modal */}
      {showAddMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-3xl border border-gray-200 p-6 sm:p-8 max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-2xl font-bold text-gray-900">{t('profile.addTeamMember')}</h3>
              <button
                onClick={() => {
                  setShowAddMember(false);
                  setAddMemberError('');
                }}
                className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-all"
              >
                <X className="w-5 h-5" strokeWidth={2} />
              </button>
            </div>

            <form onSubmit={handleAddMember} className="space-y-6">
              {/* Name Input */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">{t('profile.memberName')}</label>
                <input
                  type="text"
                  value={newMemberName}
                  onChange={(e) => setNewMemberName(e.target.value)}
                  placeholder={t('profile.enterName')}
                  className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-sm text-gray-900 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-all"
                  required
                />
              </div>

              {/* Email Input */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">{t('profile.memberEmail')}</label>
                <input
                  type="email"
                  value={newMemberEmail}
                  onChange={(e) => setNewMemberEmail(e.target.value)}
                  placeholder={t('profile.enterEmail')}
                  className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-sm text-gray-900 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-all"
                  required
                />
              </div>

              {/* Quote Creation Permission Toggle */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-3">{t('profile.permissions')}</label>
                <button
                  type="button"
                  onClick={() => setNewMemberCanCreateQuotes(!newMemberCanCreateQuotes)}
                  className={`w-full p-4 rounded-xl border-2 text-left transition-all ${
                    newMemberCanCreateQuotes
                      ? 'border-green-500 bg-green-50'
                      : 'border-gray-200 bg-white hover:border-gray-300'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className={`w-10 h-10 rounded-xl ${
                      newMemberCanCreateQuotes
                        ? 'bg-gradient-to-br from-green-500 to-green-600'
                        : 'bg-gradient-to-br from-gray-400 to-gray-500'
                    } flex items-center justify-center flex-shrink-0`}>
                      {newMemberCanCreateQuotes ? (
                        <ToggleRight className="w-5 h-5 text-white" strokeWidth={2} />
                      ) : (
                        <ToggleLeft className="w-5 h-5 text-white" strokeWidth={2} />
                      )}
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-sm font-semibold text-gray-900">
                          {newMemberCanCreateQuotes ? t('profile.canCreateQuotes') : t('profile.viewOnly')}
                        </span>
                        {newMemberCanCreateQuotes && (
                          <Check className="w-4 h-4 text-green-600" strokeWidth={2.5} />
                        )}
                      </div>
                      <p className="text-xs text-gray-600">
                        {newMemberCanCreateQuotes
                          ? t('profile.permissionDesc')
                          : t('profile.permissionDescView')}
                      </p>
                    </div>
                  </div>
                </button>
              </div>

              {/* Error Message */}
              {addMemberError && (
                <div className="flex items-start gap-3 p-4 bg-red-50 border border-red-200 rounded-xl">
                  <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" strokeWidth={2} />
                  <p className="text-sm text-red-700">{addMemberError}</p>
                </div>
              )}

              {/* Submit Button */}
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddMember(false);
                    setAddMemberError('');
                  }}
                  className="flex-1 px-6 py-3 bg-gray-100 text-gray-700 rounded-xl text-sm font-semibold hover:bg-gray-200 transition-all"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={isAddingMember}
                  className="flex-1 px-6 py-3 bg-blue-600 text-white rounded-xl text-sm font-semibold hover:bg-blue-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  {isAddingMember ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      {t('profile.adding')}
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" strokeWidth={2} />
                      {t('profile.addMember')}
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Security Notice */}
      <div className="bg-blue-50/80 backdrop-blur-sm rounded-2xl border border-blue-200 p-4">
        <div className="flex items-start gap-3">
          <Shield className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" strokeWidth={2} />
          <div className="flex-1">
            <p className="text-sm font-semibold text-blue-900 mb-1">{t('profile.securityTip')}</p>
            <p className="text-sm text-blue-700">
              {t('profile.securityDesc')}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
