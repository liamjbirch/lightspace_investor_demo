import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { MessageSquare, ArrowLeft, Save, TestTube, Check, X, Loader, AlertCircle } from 'lucide-react';
import { channelService, type ChannelConfig } from '../services/channelService';

export default function SMSChannelConfig() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [testPhoneNumber, setTestPhoneNumber] = useState('');
  const [config, setConfig] = useState<ChannelConfig>({
    id: 'sms',
    name: 'SMS / Text',
    type: 'sms',
    status: 'disconnected',
    settings: {
      autoRespond: true,
      sendFollowUps: true,
      notifyOnQuote: true,
      businessHours: {
        enabled: true,
        schedule: {
          monday: { start: '09:00', end: '18:00' },
          tuesday: { start: '09:00', end: '18:00' },
          wednesday: { start: '09:00', end: '18:00' },
          thursday: { start: '09:00', end: '18:00' },
          friday: { start: '09:00', end: '18:00' },
          saturday: { start: '10:00', end: '14:00' },
          sunday: null,
        },
      },
    },
  });

  useEffect(() => {
    loadConfig();
  }, []);

  const loadConfig = async () => {
    try {
      setLoading(true);
      const channelConfig = await channelService.getChannelConfig('sms');
      if (channelConfig) {
        setConfig(channelConfig);
      }
    } catch (error) {
      console.error('Failed to load SMS config:', error);
      setError('Failed to load configuration');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      setError(null);
      setSuccess(null);
      await channelService.updateChannelConfig('sms', config);
      setSuccess('Configuration saved successfully!');
      setTimeout(() => setSuccess(null), 3000);
    } catch (error) {
      console.error('Failed to save config:', error);
      setError('Failed to save configuration. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    if (!testPhoneNumber) {
      setError('Please enter a phone number to test');
      return;
    }

    try {
      setTesting(true);
      setError(null);
      await channelService.sendSMS(
        testPhoneNumber,
        'Test message from DocuScout AI. Your SMS channel is working correctly!',
        undefined
      );
      setSuccess('Test SMS sent successfully! Check your phone.');
      setTimeout(() => setSuccess(null), 5000);
    } catch (error) {
      console.error('Test failed:', error);
      setError('Failed to send test SMS. Please check your configuration.');
    } finally {
      setTesting(false);
    }
  };

  const handleConnect = async () => {
    try {
      setSaving(true);
      setError(null);
      await channelService.connectChannel('sms', {});
      setConfig({ ...config, status: 'connected' });
      setSuccess('SMS channel connected successfully!');
      setTimeout(() => setSuccess(null), 3000);
    } catch (error) {
      console.error('Failed to connect:', error);
      setError('Failed to connect SMS channel.');
    } finally {
      setSaving(false);
    }
  };

  const handleDisconnect = async () => {
    if (!confirm('Disconnect SMS channel? Your AI assistant will no longer respond to text messages.')) {
      return;
    }

    try {
      setSaving(true);
      setError(null);
      await channelService.disconnectChannel('sms');
      setConfig({ ...config, status: 'disconnected' });
      setSuccess('SMS channel disconnected.');
      setTimeout(() => setSuccess(null), 3000);
    } catch (error) {
      console.error('Failed to disconnect:', error);
      setError('Failed to disconnect SMS channel.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto">
        <div className="flex items-center justify-center py-12">
          <Loader className="w-8 h-8 animate-spin text-gray-400" />
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto">
      {/* Header */}
      <div className="mb-8">
        <button
          onClick={() => navigate('/channels')}
          className="flex items-center gap-2 text-gray-600 hover:text-gray-900 mb-4 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Channels
        </button>

        <div className="flex items-center gap-4 mb-4">
          <div className="w-14 h-14 rounded-2xl bg-purple-50 flex items-center justify-center">
            <MessageSquare className="w-7 h-7 text-purple-600" strokeWidth={2} />
          </div>
          <div>
            <h1 className="text-[28px] font-semibold text-gray-900">SMS / Text Channel</h1>
            <p className="text-[15px] text-gray-600">Configure AI-powered SMS responses via Amazon SNS</p>
          </div>
        </div>

        {/* Status Badge */}
        <div className="flex items-center gap-3">
          <span
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[13px] font-medium ${
              config.status === 'connected'
                ? 'bg-green-100 text-green-700'
                : 'bg-gray-100 text-gray-600'
            }`}
          >
            {config.status === 'connected' ? (
              <>
                <Check className="w-4 h-4" strokeWidth={2} />
                Connected
              </>
            ) : (
              <>
                <X className="w-4 h-4" strokeWidth={2} />
                Disconnected
              </>
            )}
          </span>
        </div>
      </div>

      {/* Alerts */}
      {error && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
          <p className="text-[14px] text-red-800">{error}</p>
        </div>
      )}

      {success && (
        <div className="mb-6 p-4 bg-green-50 border border-green-200 rounded-xl flex items-start gap-3">
          <Check className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
          <p className="text-[14px] text-green-800">{success}</p>
        </div>
      )}

      {/* Connection Section */}
      <div className="backdrop-blur-2xl bg-white/50 rounded-[24px] border border-gray-200/50 p-6 lg:p-8 mb-6">
        <h2 className="text-[20px] font-semibold text-gray-900 mb-4">Connection Status</h2>
        <p className="text-[14px] text-gray-600 mb-6">
          {config.status === 'connected'
            ? 'Your SMS channel is connected via Amazon SNS and ready to receive quote requests.'
            : 'Connect your SMS channel to enable AI-powered text message quote responses via Amazon SNS.'}
        </p>

        <div className="flex gap-3">
          {config.status === 'connected' ? (
            <>
              <button
                onClick={handleDisconnect}
                disabled={saving}
                className="px-4 py-2 bg-red-50 text-red-600 rounded-xl text-[14px] font-semibold hover:bg-red-100 transition-all duration-200 flex items-center gap-2 disabled:opacity-50"
              >
                <X className="w-4 h-4" strokeWidth={2} />
                Disconnect
              </button>
            </>
          ) : (
            <button
              onClick={handleConnect}
              disabled={saving}
              className="px-4 py-2 bg-purple-600 text-white rounded-xl text-[14px] font-semibold hover:bg-purple-700 transition-all duration-200 flex items-center gap-2 disabled:opacity-50"
            >
              {saving ? (
                <>
                  <Loader className="w-4 h-4 animate-spin" strokeWidth={2} />
                  Connecting...
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" strokeWidth={2} />
                  Connect SMS Channel
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Test Section */}
      {config.status === 'connected' && (
        <div className="backdrop-blur-2xl bg-white/50 rounded-[24px] border border-gray-200/50 p-6 lg:p-8 mb-6">
          <h2 className="text-[20px] font-semibold text-gray-900 mb-4">Test SMS Channel</h2>
          <p className="text-[14px] text-gray-600 mb-4">
            Send a test message to verify your SMS channel is working correctly
          </p>

          <div className="flex gap-3">
            <div className="flex-1">
              <input
                type="tel"
                value={testPhoneNumber}
                onChange={(e) => setTestPhoneNumber(e.target.value)}
                placeholder="+1234567890"
                className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-[14px] focus:outline-none focus:ring-2 focus:ring-purple-600/20"
              />
            </div>
            <button
              onClick={handleTest}
              disabled={testing || !testPhoneNumber}
              className="px-4 py-3 bg-gray-100 text-gray-700 rounded-xl text-[14px] font-semibold hover:bg-gray-200 transition-all duration-200 flex items-center gap-2 disabled:opacity-50"
            >
              {testing ? (
                <>
                  <Loader className="w-4 h-4 animate-spin" strokeWidth={2} />
                  Sending...
                </>
              ) : (
                <>
                  <TestTube className="w-4 h-4" strokeWidth={2} />
                  Send Test
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Settings */}
      <div className="backdrop-blur-2xl bg-white/50 rounded-[24px] border border-gray-200/50 p-6 lg:p-8 mb-6">
        <h2 className="text-[20px] font-semibold text-gray-900 mb-6">Response Settings</h2>

        <div className="space-y-6">
          {/* Auto-respond */}
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-[15px] font-semibold text-gray-900">Auto-respond to requests</h3>
              <p className="text-[13px] text-gray-600 mt-1">
                Automatically generate and send quote responses to incoming text messages
              </p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={config.settings.autoRespond}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    settings: { ...config.settings, autoRespond: e.target.checked },
                  })
                }
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-purple-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-purple-600"></div>
            </label>
          </div>

          {/* Send follow-ups */}
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-[15px] font-semibold text-gray-900">Send follow-ups</h3>
              <p className="text-[13px] text-gray-600 mt-1">
                Automatically send follow-up texts if customer hasn't responded
              </p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={config.settings.sendFollowUps}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    settings: { ...config.settings, sendFollowUps: e.target.checked },
                  })
                }
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-purple-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-purple-600"></div>
            </label>
          </div>

          {/* Notifications */}
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-[15px] font-semibold text-gray-900">Notification on new quote</h3>
              <p className="text-[13px] text-gray-600 mt-1">
                Get notified when AI generates a new quote from an SMS
              </p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={config.settings.notifyOnQuote}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    settings: { ...config.settings, notifyOnQuote: e.target.checked },
                  })
                }
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-purple-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-purple-600"></div>
            </label>
          </div>
        </div>
      </div>

      {/* Business Hours */}
      <div className="backdrop-blur-2xl bg-white/50 rounded-[24px] border border-gray-200/50 p-6 lg:p-8 mb-6">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-[20px] font-semibold text-gray-900">Business Hours</h2>
            <p className="text-[13px] text-gray-600 mt-1">
              Set when AI should automatically respond to text messages
            </p>
          </div>
          <label className="relative inline-flex items-center cursor-pointer">
            <input
              type="checkbox"
              checked={config.settings.businessHours?.enabled}
              onChange={(e) =>
                setConfig({
                  ...config,
                  settings: {
                    ...config.settings,
                    businessHours: {
                      ...config.settings.businessHours!,
                      enabled: e.target.checked,
                    },
                  },
                })
              }
              className="sr-only peer"
            />
            <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-purple-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-purple-600"></div>
          </label>
        </div>

        {config.settings.businessHours?.enabled && (
          <div className="space-y-3">
            {Object.entries(config.settings.businessHours.schedule).map(([day, hours]) => (
              <div key={day} className="flex items-center justify-between text-[14px]">
                <span className="text-gray-700 capitalize w-24">{day}</span>
                {hours ? (
                  <span className="text-gray-900 font-medium">
                    {hours.start} - {hours.end}
                  </span>
                ) : (
                  <span className="text-gray-500">Closed</span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Save Button */}
      <div className="flex justify-end gap-3">
        <button
          onClick={() => navigate('/channels')}
          className="px-6 py-3 bg-gray-100 text-gray-700 rounded-xl text-[15px] font-semibold hover:bg-gray-200 transition-all duration-200"
        >
          Cancel
        </button>
        <button
          onClick={handleSave}
          disabled={saving}
          className="px-6 py-3 bg-gray-900 text-white rounded-xl text-[15px] font-semibold hover:bg-gray-800 transition-all duration-200 flex items-center gap-2 disabled:opacity-50"
        >
          {saving ? (
            <>
              <Loader className="w-5 h-5 animate-spin" strokeWidth={2} />
              Saving...
            </>
          ) : (
            <>
              <Save className="w-5 h-5" strokeWidth={2} />
              Save Changes
            </>
          )}
        </button>
      </div>
    </div>
  );
}
