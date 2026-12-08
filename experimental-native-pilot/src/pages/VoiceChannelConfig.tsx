import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Phone, ArrowLeft, Save, Check, Loader, AlertCircle, TestTube, X } from 'lucide-react';
import { channelService, type ChannelConfig } from '../services/channelService';

const defaultConfig: ChannelConfig = {
  id: 'phone',
  name: 'Voice / Phone',
  type: 'voice',
  status: 'disconnected',
  settings: {
    phoneNumber: '',
    connectInstanceId: '',
    connectInstanceArn: '',
    contactFlowId: '',
    defaultUserEmail: '',
    lambdaFunctionName: 'docuscout-connect-voice-router',
    connectWebhookSecret: '',
  },
};

export default function VoiceChannelConfig() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [config, setConfig] = useState<ChannelConfig>(defaultConfig);

  useEffect(() => {
    loadConfig();
  }, []);

  const loadConfig = async () => {
    try {
      setLoading(true);
      const channelConfig = await channelService.getChannelConfig('phone');
      if (channelConfig) {
        setConfig((current) => ({
          ...defaultConfig,
          ...current,
          ...channelConfig,
          settings: {
            ...defaultConfig.settings,
            ...current.settings,
            ...(channelConfig.settings || {}),
          },
        }));
      }
    } catch (error) {
      console.error('Failed to load voice config:', error);
    } finally {
      setLoading(false);
    }
  };

  const updateSetting = (key: string, value: string | boolean) => {
    setConfig((current) => ({
      ...current,
      settings: {
        ...current.settings,
        [key]: value,
      },
    }));
  };

  const buildPhoneCredentials = () => ({
    connectInstanceId: String(config.settings.connectInstanceId || ''),
    connectInstanceArn: String(config.settings.connectInstanceArn || ''),
    contactFlowId: String(config.settings.contactFlowId || ''),
    phoneNumber: String(config.settings.phoneNumber || ''),
    defaultUserEmail: String(config.settings.defaultUserEmail || ''),
    lambdaFunctionName: String(config.settings.lambdaFunctionName || 'docuscout-connect-voice-router'),
    connectWebhookSecret: String(config.settings.connectWebhookSecret || ''),
  });

  const handleSave = async () => {
    try {
      setSaving(true);
      setError(null);
      setSuccess(null);

      const requiredFields = [
        config.settings.connectInstanceId,
        config.settings.contactFlowId,
        config.settings.phoneNumber,
        config.settings.defaultUserEmail,
        config.settings.connectWebhookSecret,
      ];

      if (requiredFields.some((value) => !String(value || '').trim())) {
        throw new Error('Complete the Amazon Connect fields before saving this channel.');
      }

      const connectedConfig = await channelService.connectChannel('phone', buildPhoneCredentials());
      setConfig((current) => ({
        ...current,
        ...connectedConfig,
        status: 'connected',
        settings: {
          ...current.settings,
          ...(connectedConfig.settings || {}),
        },
      }));
      await loadConfig();
      setSuccess('Voice / Phone channel saved successfully!');
      setTimeout(() => setSuccess(null), 3000);
    } catch (error) {
      console.error('Failed to save config:', error);
      setError(error instanceof Error ? error.message : 'Failed to save configuration. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    try {
      setTesting(true);
      setError(null);
      setSuccess(null);
      const result = await channelService.testChannel('phone');
      if (result.ok) {
        setSuccess('Amazon Connect phone channel is configured correctly.');
        setTimeout(() => setSuccess(null), 3000);
        return;
      }

      setError(result.message || result.error || 'Phone channel test failed.');
    } catch (testError) {
      console.error('Failed to test phone channel:', testError);
      setError('Failed to test phone channel.');
    } finally {
      setTesting(false);
    }
  };

  const handleDisconnect = async () => {
    if (!confirm('Disconnect the Voice / Phone channel? Amazon Connect calls will stop reaching DocuScout.')) {
      return;
    }

    try {
      setSaving(true);
      setError(null);
      await channelService.disconnectChannel('phone');
      setConfig((current) => ({ ...current, status: 'disconnected' }));
      setSuccess('Voice / Phone channel disconnected successfully.');
      setTimeout(() => setSuccess(null), 3000);
    } catch (disconnectError) {
      console.error('Failed to disconnect phone channel:', disconnectError);
      setError('Failed to disconnect phone channel.');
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
          <div className="w-14 h-14 rounded-2xl bg-green-50 flex items-center justify-center">
            <Phone className="w-7 h-7 text-green-600" strokeWidth={2} />
          </div>
          <div>
            <h1 className="text-[28px] font-semibold text-gray-900">Voice / Phone Channel</h1>
            <p className="text-[15px] text-gray-600">Configure AI-powered voice conversations via Amazon Connect</p>
          </div>
        </div>

        {/* Status Badge */}
        <div className="flex items-center gap-3">
          <span className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[13px] font-medium ${
            config.status === 'connected'
              ? 'bg-green-100 text-green-700'
              : 'bg-gray-100 text-gray-700'
          }`}>
            <Check className="w-4 h-4" strokeWidth={2} />
            {config.status === 'connected' ? 'Connected' : 'Disconnected'}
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

      <div className="backdrop-blur-2xl bg-white/50 rounded-[24px] border border-gray-200/50 p-6 lg:p-8 mb-6">
        <h2 className="text-[20px] font-semibold text-gray-900 mb-6">Amazon Connect Setup</h2>
        <p className="text-[14px] text-gray-600 mb-6">
          Configure the Amazon Connect details required for this customer account to send voice quote requests into DocuScout.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label className="block text-[13px] font-medium text-gray-700 mb-2">Phone Number</label>
            <input
              value={String(config.settings.phoneNumber || '')}
              onChange={(e) => updateSetting('phoneNumber', e.target.value)}
              placeholder="+15025152521"
              className="w-full px-4 py-3 rounded-xl border border-gray-300 bg-white text-gray-900"
            />
          </div>

          <div>
            <label className="block text-[13px] font-medium text-gray-700 mb-2">Default User Email</label>
            <input
              value={String(config.settings.defaultUserEmail || '')}
              onChange={(e) => updateSetting('defaultUserEmail', e.target.value)}
              placeholder="sales@yourcompany.com"
              className="w-full px-4 py-3 rounded-xl border border-gray-300 bg-white text-gray-900"
            />
          </div>

          <div>
            <label className="block text-[13px] font-medium text-gray-700 mb-2">Amazon Connect Instance ID</label>
            <input
              value={String(config.settings.connectInstanceId || '')}
              onChange={(e) => updateSetting('connectInstanceId', e.target.value)}
              placeholder="77a9aa22-3fbd-4bc5-893a-5dffb4ee2c9c"
              className="w-full px-4 py-3 rounded-xl border border-gray-300 bg-white text-gray-900"
            />
          </div>

          <div>
            <label className="block text-[13px] font-medium text-gray-700 mb-2">Contact Flow ID</label>
            <input
              value={String(config.settings.contactFlowId || '')}
              onChange={(e) => updateSetting('contactFlowId', e.target.value)}
              placeholder="contact-flow-id"
              className="w-full px-4 py-3 rounded-xl border border-gray-300 bg-white text-gray-900"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-[13px] font-medium text-gray-700 mb-2">Amazon Connect Instance ARN</label>
            <input
              value={String(config.settings.connectInstanceArn || '')}
              onChange={(e) => updateSetting('connectInstanceArn', e.target.value)}
              placeholder="arn:aws:connect:us-west-2:...:instance/..."
              className="w-full px-4 py-3 rounded-xl border border-gray-300 bg-white text-gray-900"
            />
          </div>

          <div>
            <label className="block text-[13px] font-medium text-gray-700 mb-2">Lambda Function Name</label>
            <input
              value={String(config.settings.lambdaFunctionName || '')}
              onChange={(e) => updateSetting('lambdaFunctionName', e.target.value)}
              placeholder="docuscout-connect-voice-router"
              className="w-full px-4 py-3 rounded-xl border border-gray-300 bg-white text-gray-900"
            />
          </div>

          <div>
            <label className="block text-[13px] font-medium text-gray-700 mb-2">Webhook Secret</label>
            <input
              type="password"
              value={String(config.settings.connectWebhookSecret || '')}
              onChange={(e) => updateSetting('connectWebhookSecret', e.target.value)}
              placeholder="Shared secret for Lambda -> DocuScout"
              className="w-full px-4 py-3 rounded-xl border border-gray-300 bg-white text-gray-900"
            />
          </div>
        </div>
      </div>

      {/* Save Button */}
      <div className="flex justify-end gap-3 flex-wrap">
        <button
          onClick={handleTest}
          disabled={testing || saving || config.status !== 'connected'}
          className="px-6 py-3 bg-white border border-gray-300 text-gray-700 rounded-xl text-[15px] font-semibold hover:bg-gray-50 transition-all duration-200 flex items-center gap-2 disabled:opacity-50"
        >
          {testing ? <Loader className="w-5 h-5 animate-spin" strokeWidth={2} /> : <TestTube className="w-5 h-5" strokeWidth={2} />}
          Test Channel
        </button>
        {config.status === 'connected' && (
          <button
            onClick={handleDisconnect}
            disabled={saving}
            className="px-6 py-3 bg-red-50 text-red-700 rounded-xl text-[15px] font-semibold hover:bg-red-100 transition-all duration-200 flex items-center gap-2 disabled:opacity-50"
          >
            <X className="w-5 h-5" strokeWidth={2} />
            Disconnect
          </button>
        )}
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
