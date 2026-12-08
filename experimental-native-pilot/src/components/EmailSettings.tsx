import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Mail, Plus, Trash2, Check, AlertCircle, Tag } from 'lucide-react';
import { GoogleOAuthProvider, useGoogleLogin } from '@react-oauth/google';
import VoiceInput from './VoiceInput';
import { emailAPI } from '../services/apiService';
import { useToast } from '../contexts/ToastContext';

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';

interface EmailAccount {
  id: string;
  email: string;
  provider: 'gmail' | 'outlook';
  status: 'connected' | 'disconnected' | 'error';
  connectedAt?: string;
}

interface EmailLabel {
  id: string;
  name: string;
  color: string;
  rules: string;
  voiceInstructions?: string;
}

function EmailSettingsContent() {
  const navigate = useNavigate();
  const toast = useToast();
  const [accounts, setAccounts] = useState<EmailAccount[]>([]);
  const [labels, setLabels] = useState<EmailLabel[]>([]);
  const [showAddAccount, setShowAddAccount] = useState(false);
  const [showAddLabel, setShowAddLabel] = useState(false);
  const [newLabelName, setNewLabelName] = useState('');
  const [newLabelRules, setNewLabelRules] = useState('');
  const [newLabelColor, setNewLabelColor] = useState('blue');
  const [isConnecting, setIsConnecting] = useState(false);

  // Load accounts and labels from API on mount
  useEffect(() => {
    loadAccountsAndLabels();
  }, []);

  const loadAccountsAndLabels = async () => {
    try {
      const [accountsRes, labelsRes] = await Promise.all([
        emailAPI.getAccounts(),
        emailAPI.getLabels()
      ]);
      if (accountsRes.success && accountsRes.data) {
        setAccounts(accountsRes.data);
      }
      if (labelsRes.success && labelsRes.data) {
        setLabels(labelsRes.data);
      }
    } catch (error) {
      console.error('Failed to load email settings:', error);
    }
  };

  // Gmail OAuth using the same Google client as sign-in
  const handleConnectGmail = useGoogleLogin({
    onSuccess: async (tokenResponse) => {
      setIsConnecting(true);
      console.log('✅ OAuth Success! Token received:', {
        access_token: tokenResponse.access_token.substring(0, 20) + '...',
        expires_in: tokenResponse.expires_in,
        scope: tokenResponse.scope
      });

      try {
        // Get user's email from Google
        console.log('📧 Fetching user info from Google...');
        const userInfoResponse = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
          headers: { Authorization: `Bearer ${tokenResponse.access_token}` },
        });

        if (!userInfoResponse.ok) {
          throw new Error(`Failed to fetch user info: ${userInfoResponse.status}`);
        }

        const userInfo = await userInfoResponse.json();
        console.log('✅ User info received:', userInfo.email);

        // Store access token securely
        localStorage.setItem(`gmail_token_${userInfo.email}`, tokenResponse.access_token);
        console.log('💾 Token stored for:', userInfo.email);

        // Calculate token expiry (typically 1 hour)
        const expiryTime = Date.now() + (tokenResponse.expires_in || 3600) * 1000;
        localStorage.setItem(`gmail_token_expiry_${userInfo.email}`, expiryTime.toString());
        console.log('⏰ Token expires at:', new Date(expiryTime).toLocaleString());

        // Save account to storage
        const result = await emailAPI.createAccount({
          email: userInfo.email,
          provider: 'gmail',
          status: 'connected',
          connectedAt: new Date().toISOString(),
        });

        if (result.success && result.data) {
          setAccounts([...accounts, result.data]);
          setShowAddAccount(false);

          console.log('🎉 Account saved successfully!');

          // Set a flag to trigger sync when EmailInbox mounts
          localStorage.setItem('gmail_needs_sync', userInfo.email);
          console.log('🏁 Set sync flag for:', userInfo.email);

          // Navigate back to Email Assistant after successful connection
          console.log('🔄 Navigating to Email Assistant...');
          setTimeout(() => {
            navigate('/email-assistant');
          }, 500);
        }
      } catch (error) {
        console.error('❌ Gmail connection error:', error);
        toast.error(`Failed to connect Gmail. Error: ${error instanceof Error ? error.message : 'Unknown error'}. Please check console for details.`);
      } finally {
        setIsConnecting(false);
      }
    },
    onError: (error) => {
      console.error('❌ OAuth Error:', error);
      toast.error('Gmail OAuth failed. This usually means Gmail API is not enabled, authorized domains not configured, or OAuth consent screen needs setup. Check console for details.');
      setIsConnecting(false);
    },
    scope: 'https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/userinfo.email',
  });

  const handleConnectOutlook = () => {
    // Microsoft OAuth flow - placeholder for now
    toast.info('Outlook OAuth flow coming soon! For now, focus on Gmail integration. Outlook support will be added with Microsoft OAuth in a future update.');
  };

  const handleDisconnect = async (accountId: string) => {
    if (confirm('Are you sure you want to disconnect this account? Your emails will no longer sync.')) {
      const result = await emailAPI.deleteAccount(accountId);
      if (result.success) {
        setAccounts(accounts.filter(a => a.id !== accountId));
      }
    }
  };

  const handleAddLabel = async () => {
    if (!newLabelName.trim() || !newLabelRules.trim()) {
      toast.warning('Please provide both a label name and rules/instructions.');
      return;
    }

    const result = await emailAPI.createLabel({
      name: newLabelName,
      color: newLabelColor,
      rules: newLabelRules,
      voiceInstructions: newLabelRules
    });

    if (result.success && result.data) {
      setLabels([...labels, result.data]);
      setNewLabelName('');
      setNewLabelRules('');
      setNewLabelColor('blue');
      setShowAddLabel(false);
    }
  };

  const handleDeleteLabel = async (labelId: string) => {
    if (confirm('Are you sure you want to delete this label?')) {
      const result = await emailAPI.deleteLabel(labelId);
      if (result.success) {
        setLabels(labels.filter(l => l.id !== labelId));
      }
    }
  };

  const handleVoiceTranscript = (text: string) => {
    setNewLabelRules(prev => prev ? `${prev} ${text}` : text);
  };

  const labelColors = [
    { value: 'blue', class: 'bg-blue-100 text-blue-700 border-blue-200' },
    { value: 'red', class: 'bg-red-100 text-red-700 border-red-200' },
    { value: 'green', class: 'bg-green-100 text-green-700 border-green-200' },
    { value: 'yellow', class: 'bg-yellow-100 text-yellow-700 border-yellow-200' },
    { value: 'purple', class: 'bg-purple-100 text-purple-700 border-purple-200' },
    { value: 'gray', class: 'bg-gray-100 text-gray-700 border-gray-200' }
  ];

  return (
    <div className="space-y-6 lg:space-y-8">
      {/* Connected Accounts Section */}
      <div className="bg-white/70 backdrop-blur-sm rounded-3xl border border-gray-100 p-4 sm:p-6 lg:p-8">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center flex-shrink-0">
              <Mail className="w-5 h-5 text-white" strokeWidth={2} />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl lg:text-2xl font-semibold text-gray-900">Email Accounts</h2>
              <p className="text-xs sm:text-sm text-gray-600">Connect your Gmail or Outlook accounts</p>
            </div>
          </div>
          <button
            onClick={() => setShowAddAccount(!showAddAccount)}
            className="px-4 py-2 bg-gray-900 text-white rounded-xl text-sm font-semibold hover:bg-gray-800 transition-all duration-200 flex items-center justify-center gap-2 w-full sm:w-auto"
          >
            <Plus className="w-4 h-4" strokeWidth={2} />
            <span>Add Account</span>
          </button>
        </div>

        {/* Add Account Panel */}
        {showAddAccount && (
          <div className="mb-6 p-4 bg-gray-50/80 rounded-2xl border border-gray-100">
            <h3 className="text-sm sm:text-base font-semibold text-gray-900 mb-4">Connect Email Account</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                onClick={() => handleConnectGmail()}
                disabled={isConnecting}
                className="flex items-center gap-3 p-4 bg-white border-2 border-gray-200 rounded-xl hover:border-blue-500 hover:bg-blue-50 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <div className="w-10 h-10 rounded-lg bg-white flex items-center justify-center flex-shrink-0">
                  <Mail className="w-5 h-5 text-red-600" strokeWidth={2} />
                </div>
                <div className="text-left">
                  <div className="text-sm font-semibold text-gray-900">
                    {isConnecting ? 'Connecting...' : 'Gmail'}
                  </div>
                  <div className="text-xs text-gray-600">Connect via Google OAuth</div>
                </div>
              </button>

              <button
                onClick={handleConnectOutlook}
                className="flex items-center gap-3 p-4 bg-white border-2 border-gray-200 rounded-xl hover:border-blue-500 hover:bg-blue-50 transition-all duration-200"
              >
                <div className="w-10 h-10 rounded-lg bg-white flex items-center justify-center flex-shrink-0">
                  <Mail className="w-5 h-5 text-blue-600" strokeWidth={2} />
                </div>
                <div className="text-left">
                  <div className="text-sm font-semibold text-gray-900">Outlook</div>
                  <div className="text-xs text-gray-600">Coming soon</div>
                </div>
              </button>
            </div>
          </div>
        )}

        {/* Connected Accounts List */}
        <div className="space-y-3">
          {accounts.length === 0 ? (
            <div className="text-center py-8">
              <Mail className="w-12 h-12 mx-auto mb-3 text-gray-300" strokeWidth={1.5} />
              <p className="text-sm text-gray-600">No email accounts connected yet</p>
              <p className="text-xs text-gray-500">Click "Add Account" to get started</p>
            </div>
          ) : (
            accounts.map((account) => (
              <div
                key={account.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-white rounded-xl border border-gray-100"
              >
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 ${
                    account.provider === 'gmail' ? 'bg-red-50' : 'bg-blue-50'
                  }`}>
                    <Mail className={`w-5 h-5 ${
                      account.provider === 'gmail' ? 'text-red-600' : 'text-blue-600'
                    }`} strokeWidth={2} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-gray-900 truncate">{account.email}</span>
                      {account.status === 'connected' && (
                        <span className="flex items-center gap-1 px-2 py-0.5 bg-green-100 text-green-700 rounded-full text-xs font-medium whitespace-nowrap">
                          <Check className="w-3 h-3" strokeWidth={2} />
                          Connected
                        </span>
                      )}
                      {account.status === 'error' && (
                        <span className="flex items-center gap-1 px-2 py-0.5 bg-red-100 text-red-700 rounded-full text-xs font-medium whitespace-nowrap">
                          <AlertCircle className="w-3 h-3" strokeWidth={2} />
                          Error
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-gray-600 capitalize">
                      {account.provider} • Connected {account.connectedAt && new Date(account.connectedAt).toLocaleDateString()}
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => handleDisconnect(account.id)}
                  className="p-2 hover:bg-red-50 rounded-lg transition-all duration-200 group self-end sm:self-center"
                  title="Disconnect account"
                >
                  <Trash2 className="w-4 h-4 text-gray-400 group-hover:text-red-600" strokeWidth={2} />
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Labels & Auto-Tagging Section */}
      <div className="bg-white/70 backdrop-blur-sm rounded-3xl border border-gray-100 p-4 sm:p-6 lg:p-8">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-green-500 to-emerald-600 flex items-center justify-center flex-shrink-0">
              <Tag className="w-5 h-5 text-white" strokeWidth={2} />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl lg:text-2xl font-semibold text-gray-900">Labels & Auto-Tagging</h2>
              <p className="text-xs sm:text-sm text-gray-600">Create smart labels with natural language rules</p>
            </div>
          </div>
          <button
            onClick={() => setShowAddLabel(!showAddLabel)}
            className="px-4 py-2 bg-gray-900 text-white rounded-xl text-sm font-semibold hover:bg-gray-800 transition-all duration-200 flex items-center justify-center gap-2 w-full sm:w-auto"
          >
            <Plus className="w-4 h-4" strokeWidth={2} />
            <span>Add Label</span>
          </button>
        </div>

        {/* Add Label Panel */}
        {showAddLabel && (
          <div className="mb-6 p-4 sm:p-5 bg-gray-50/80 rounded-2xl border border-gray-100">
            <h3 className="text-sm sm:text-base font-semibold text-gray-900 mb-4">Create New Label</h3>

            <div className="space-y-4">
              {/* Label Name */}
              <div>
                <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-2">
                  Label Name
                </label>
                <input
                  type="text"
                  value={newLabelName}
                  onChange={(e) => setNewLabelName(e.target.value)}
                  placeholder="e.g., Quote Requests, Customer Support, Orders"
                  className="w-full px-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm text-gray-900 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-gray-900/10 transition-all"
                />
              </div>

              {/* Label Color */}
              <div>
                <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-2">
                  Color
                </label>
                <div className="flex gap-2 flex-wrap">
                  {labelColors.map((color) => (
                    <button
                      key={color.value}
                      onClick={() => setNewLabelColor(color.value)}
                      className={`px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-medium border-2 transition-all duration-200 ${
                        color.class
                      } ${
                        newLabelColor === color.value ? 'ring-2 ring-gray-900 ring-offset-2' : 'opacity-60 hover:opacity-100'
                      }`}
                    >
                      {color.value.charAt(0).toUpperCase() + color.value.slice(1)}
                    </button>
                  ))}
                </div>
              </div>

              {/* Rules/Instructions with Voice Input */}
              <div>
                <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-2">
                  Auto-Tagging Rules (Natural Language or Voice)
                </label>
                <div className="relative">
                  <textarea
                    value={newLabelRules}
                    onChange={(e) => setNewLabelRules(e.target.value)}
                    placeholder="Describe when this label should be applied...&#10;&#10;Examples:&#10;• 'Apply to emails about quotes, pricing, or RFQs'&#10;• 'Tag emails from customers asking about orders'&#10;• 'Label urgent messages that need immediate response'"
                    rows={5}
                    className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-sm text-gray-900 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-gray-900/10 transition-all resize-none"
                  />
                  <div className="absolute bottom-3 right-3 scale-75 origin-bottom-right">
                    <VoiceInput
                      onTranscript={handleVoiceTranscript}
                      onError={(error) => console.error('Voice error:', error)}
                    />
                  </div>
                </div>
                <p className="text-xs text-gray-500 mt-2">
                  💡 Use natural language to describe your rules. Our AI will understand and apply them automatically.
                </p>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
                <button
                  onClick={handleAddLabel}
                  className="px-4 py-2 bg-gray-900 text-white rounded-xl text-sm font-semibold hover:bg-gray-800 transition-all duration-200"
                >
                  Create Label
                </button>
                <button
                  onClick={() => {
                    setShowAddLabel(false);
                    setNewLabelName('');
                    setNewLabelRules('');
                    setNewLabelColor('blue');
                  }}
                  className="px-4 py-2 bg-gray-100 text-gray-700 rounded-xl text-sm font-semibold hover:bg-gray-200 transition-all duration-200"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Existing Labels */}
        <div className="space-y-3">
          {labels.length === 0 ? (
            <div className="text-center py-8">
              <Tag className="w-12 h-12 mx-auto mb-3 text-gray-300" strokeWidth={1.5} />
              <p className="text-sm text-gray-600">No labels created yet</p>
              <p className="text-xs text-gray-500">Click "Add Label" to create smart auto-tagging rules</p>
            </div>
          ) : (
            labels.map((label) => {
              const colorClass = labelColors.find(c => c.value === label.color)?.class || labelColors[0].class;

              return (
                <div
                  key={label.id}
                  className="p-4 bg-white rounded-xl border border-gray-100"
                >
                  <div className="flex items-start justify-between mb-3 gap-3">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`px-3 py-1 rounded-lg text-xs sm:text-sm font-semibold border ${colorClass}`}>
                        {label.name}
                      </span>
                    </div>
                    <button
                      onClick={() => handleDeleteLabel(label.id)}
                      className="p-1.5 hover:bg-red-50 rounded-lg transition-all duration-200 group flex-shrink-0"
                      title="Delete label"
                    >
                      <Trash2 className="w-4 h-4 text-gray-400 group-hover:text-red-600" strokeWidth={2} />
                    </button>
                  </div>
                  <div className="text-xs sm:text-sm text-gray-700 leading-relaxed">
                    <span className="font-medium text-gray-900">Rules:</span> {label.rules}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

export default function EmailSettings() {
  return (
    <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}>
      <EmailSettingsContent />
    </GoogleOAuthProvider>
  );
}
