import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Video,
  ArrowLeft,
  Save,
  TestTube,
  Check,
  X,
  Loader,
  AlertCircle,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  BookOpen,
} from 'lucide-react';
import { channelService, type ChannelConfig } from '../services/channelService';

const defaultConfig: ChannelConfig = {
  id: 'teams',
  name: 'Microsoft Teams',
  type: 'teams',
  status: 'disconnected',
  settings: {
    microsoftAppId: '',
    microsoftAppPassword: '',
    tenantId: '',
    defaultUserEmail: '',
    teamName: '',
  },
};

export default function TeamsChannelConfig() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [config, setConfig] = useState<ChannelConfig>(defaultConfig);
  const [guideOpen, setGuideOpen] = useState(false);

  useEffect(() => {
    loadConfig();
  }, []);

  const loadConfig = async (showSpinner = true) => {
    try {
      if (showSpinner) {
        setLoading(true);
        setError(null);
      }

      const channelConfig = await channelService.getChannelConfig('teams');

      if (channelConfig) {
        setConfig((current) => ({
          ...defaultConfig,
          ...current,
          ...channelConfig,
          settings: {
            ...defaultConfig.settings,
            ...current.settings,
            ...(channelConfig.settings || {}),
            // Never expose secrets from server
            microsoftAppId: '',
            microsoftAppPassword: '',
          },
        }));
      }
    } catch (loadError) {
      console.error('Failed to load Teams config:', loadError);
      if (showSpinner) setError('Failed to load Teams configuration.');
    } finally {
      if (showSpinner) setLoading(false);
    }
  };

  const updateSetting = (key: string, value: string | boolean) => {
    setConfig((current) => ({
      ...current,
      settings: { ...current.settings, [key]: value },
    }));
  };

  const buildTeamsCredentials = () => ({
    microsoftAppId: String(config.settings.microsoftAppId || ''),
    microsoftAppPassword: String(config.settings.microsoftAppPassword || ''),
    tenantId: String(config.settings.tenantId || ''),
    defaultUserEmail: String(config.settings.defaultUserEmail || ''),
    teamName: String(config.settings.teamName || ''),
  });

  const handleConnect = async () => {
    try {
      setSaving(true);
      setError(null);
      setSuccess(null);

      const creds = buildTeamsCredentials();
      if (!creds.microsoftAppId || !creds.microsoftAppPassword || !creds.tenantId || !creds.defaultUserEmail) {
        setError('App ID, App Password, Tenant ID, and Default User Email are required.');
        return;
      }

      const connectedConfig = await channelService.connectChannel('teams', creds);
      setConfig((current) => ({
        ...current,
        ...connectedConfig,
        status: 'connected',
        settings: { ...current.settings, ...(connectedConfig?.settings || {}) },
      }));
      void loadConfig(false);
      setSuccess('Microsoft Teams connected successfully! Your bot is ready to receive messages.');
      setTimeout(() => setSuccess(null), 4000);
    } catch (connectError) {
      console.error('Failed to connect Teams:', connectError);
      setError(connectError instanceof Error ? connectError.message : 'Failed to connect Microsoft Teams.');
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      setError(null);
      setSuccess(null);

      await channelService.updateChannelConfig('teams', {
        settings: {
          tenantId: String(config.settings.tenantId || ''),
          defaultUserEmail: String(config.settings.defaultUserEmail || ''),
          teamName: String(config.settings.teamName || ''),
        },
      });

      const hasNewCredentials =
        Boolean(config.settings.microsoftAppId) && Boolean(config.settings.microsoftAppPassword);

      if (hasNewCredentials || config.status === 'connected') {
        await handleConnect();
        return;
      }

      void loadConfig(false);
      setSuccess('Teams settings saved.');
      setTimeout(() => setSuccess(null), 3000);
    } catch (saveError) {
      console.error('Failed to save Teams config:', saveError);
      setError(saveError instanceof Error ? saveError.message : 'Failed to save Teams configuration.');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    try {
      setTesting(true);
      setError(null);
      setSuccess(null);

      const result = await channelService.testChannel('teams');
      if (result.ok || result.status === 'ok') {
        setSuccess(result.team ? `Connected to ${result.team}` : 'Microsoft Teams connection is working correctly!');
        setTimeout(() => setSuccess(null), 3000);
      } else {
        setError(result.message || result.error || 'Teams test failed. Please check your configuration.');
      }
    } catch (testError) {
      console.error('Failed to test Teams:', testError);
      setError('Failed to test Teams connection.');
    } finally {
      setTesting(false);
    }
  };

  const handleDisconnect = async () => {
    if (!confirm('Disconnect Microsoft Teams? Your bot will stop responding to messages.')) return;

    try {
      setSaving(true);
      setError(null);
      await channelService.disconnectChannel('teams');
      setConfig((current) => ({ ...current, status: 'disconnected' }));
      setSuccess('Microsoft Teams disconnected.');
      setTimeout(() => setSuccess(null), 3000);
    } catch (disconnectError) {
      console.error('Failed to disconnect Teams:', disconnectError);
      setError('Failed to disconnect Teams.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto">
        <div className="flex items-center justify-center py-12">
          <Loader className="w-8 h-8 animate-spin text-gray-400" />
        </div>
      </div>
    );
  }

  const messagingEndpoint = (config as any).setup?.messagingEndpoint;

  return (
    <div className="max-w-5xl mx-auto">
      <div className="mb-8">
        <button
          onClick={() => navigate('/channels')}
          className="flex items-center gap-2 text-gray-600 hover:text-gray-900 mb-4 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Channels
        </button>

        <div className="flex items-center gap-4 mb-4">
          <div className="w-14 h-14 rounded-2xl bg-blue-50 flex items-center justify-center">
            <Video className="w-7 h-7 text-blue-700" strokeWidth={2} />
          </div>
          <div>
            <h1 className="text-[28px] font-semibold text-gray-900">Microsoft Teams</h1>
            <p className="text-[15px] text-gray-600">
              Connect Teams so your team can chat with DocuScout directly from any channel or DM.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <span
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[13px] font-medium ${
              config.status === 'connected' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'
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

          {config.settings.teamName ? (
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[13px] font-medium bg-blue-50 text-blue-700">
              {String(config.settings.teamName)}
            </span>
          ) : null}
        </div>
      </div>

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

      {/* How to Connect guide */}
      <div className="backdrop-blur-2xl bg-white/50 rounded-[24px] border border-gray-200/50 mb-6 overflow-hidden">
        <button
          type="button"
          onClick={() => setGuideOpen((o) => !o)}
          className="w-full flex items-center justify-between p-6 lg:p-8 text-left hover:bg-gray-50/60 transition-colors"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-50 flex items-center justify-center flex-shrink-0">
              <BookOpen className="w-4 h-4 text-blue-700" strokeWidth={2} />
            </div>
            <div>
              <p className="text-[16px] font-semibold text-gray-900">How to connect Microsoft Teams</p>
              <p className="text-[13px] text-gray-500 mt-0.5">Step-by-step guide — takes about 5 minutes</p>
            </div>
          </div>
          {guideOpen
            ? <ChevronUp className="w-5 h-5 text-gray-400" strokeWidth={2} />
            : <ChevronDown className="w-5 h-5 text-gray-400" strokeWidth={2} />}
        </button>

        {guideOpen && (
          <div className="px-6 lg:px-8 pb-8 space-y-4 text-[13px] text-gray-800">
            {/* Step 1 */}
            <div className="flex gap-4">
              <div className="flex-shrink-0 w-7 h-7 rounded-full bg-blue-700 text-white flex items-center justify-center text-[12px] font-bold mt-0.5">1</div>
              <div className="flex-1 p-4 bg-gray-50 border border-gray-200 rounded-xl">
                <p className="font-semibold text-gray-900 mb-2">Create an App Registration in Azure</p>
                <ol className="list-decimal list-inside space-y-1.5 text-gray-700 ml-1">
                  <li>Go to <strong>Azure Active Directory → App registrations → New registration</strong>.</li>
                  <li>Name it (e.g. <em>DocuScout Bot</em>). Set account type to <em>Single tenant</em>.</li>
                  <li>After creating, copy the <strong>Application (client) ID</strong> and <strong>Directory (tenant) ID</strong>.</li>
                  <li>Go to <strong>Certificates &amp; secrets → New client secret</strong>. Copy the secret value right away — it won't show again.</li>
                </ol>
                <a href="https://portal.azure.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 font-semibold text-blue-700 hover:text-blue-900 mt-3">
                  Open App Registrations <ExternalLink className="w-3.5 h-3.5" strokeWidth={2} />
                </a>
              </div>
            </div>

            {/* Step 2 */}
            <div className="flex gap-4">
              <div className="flex-shrink-0 w-7 h-7 rounded-full bg-blue-700 text-white flex items-center justify-center text-[12px] font-bold mt-0.5">2</div>
              <div className="flex-1 p-4 bg-gray-50 border border-gray-200 rounded-xl">
                <p className="font-semibold text-gray-900 mb-2">Create an Azure Bot resource</p>
                <ol className="list-decimal list-inside space-y-1.5 text-gray-700 ml-1">
                  <li>Search <strong>Azure Bot</strong> in Azure Portal and click <em>Create</em>.</li>
                  <li>Choose <em>Use existing app registration</em> and paste your <strong>App ID</strong>.</li>
                  <li>In <strong>Configuration</strong>, set the <strong>Messaging endpoint</strong> to:<br /><code className="text-[11px] bg-gray-100 px-1.5 py-0.5 rounded break-all">{messagingEndpoint || 'https://4en5yzyn7d.execute-api.us-east-1.amazonaws.com/prod/api/teams/messages'}</code></li>
                </ol>
                <a href="https://portal.azure.com/#create/Microsoft.AzureBot" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 font-semibold text-blue-700 hover:text-blue-900 mt-3">
                  Create Azure Bot <ExternalLink className="w-3.5 h-3.5" strokeWidth={2} />
                </a>
              </div>
            </div>

            {/* Step 3 */}
            <div className="flex gap-4">
              <div className="flex-shrink-0 w-7 h-7 rounded-full bg-blue-700 text-white flex items-center justify-center text-[12px] font-bold mt-0.5">3</div>
              <div className="flex-1 p-4 bg-gray-50 border border-gray-200 rounded-xl">
                <p className="font-semibold text-gray-900 mb-2">Add the Microsoft Teams channel</p>
                <ol className="list-decimal list-inside space-y-1.5 text-gray-700 ml-1">
                  <li>Inside your Azure Bot, go to <strong>Channels → Microsoft Teams → Apply</strong>.</li>
                  <li>Install the bot in your Teams tenant via <strong>Teams Admin Center</strong> or click <em>Open in Teams</em>.</li>
                </ol>
              </div>
            </div>

            {/* Step 4 */}
            <div className="flex gap-4">
              <div className="flex-shrink-0 w-7 h-7 rounded-full bg-blue-700 text-white flex items-center justify-center text-[12px] font-bold mt-0.5">4</div>
              <div className="flex-1 p-4 bg-gray-50 border border-gray-200 rounded-xl">
                <p className="font-semibold text-gray-900 mb-2">Connect here</p>
                <ol className="list-decimal list-inside space-y-1.5 text-gray-700 ml-1">
                  <li>Fill in <strong>App ID</strong>, <strong>App Password</strong>, <strong>Tenant ID</strong>, and <strong>Default user email</strong> in the form below.</li>
                  <li>Click <strong>Connect Teams</strong>. DocuScout will validate the credentials and save them.</li>
                  <li>Use <strong>Test Connection</strong> to confirm everything is working.</li>
                </ol>
              </div>
            </div>

            {/* Commands */}
            <div className="p-4 bg-blue-50 border border-blue-100 rounded-xl text-blue-900">
              <p className="font-semibold mb-2">Commands your team can send to the bot:</p>
              <div className="flex flex-wrap gap-2">
                {['help', 'quotes', 'products', 'rules', 'stats', 'create quote for 5 units of SKU-001'].map((cmd) => (
                  <code key={cmd} className="px-2 py-0.5 bg-white border border-blue-200 rounded-lg text-[12px]">{cmd}</code>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Connection Status */}
      <div className="backdrop-blur-2xl bg-white/50 rounded-[24px] border border-gray-200/50 p-6 lg:p-8 mb-6">
        <h2 className="text-[20px] font-semibold text-gray-900 mb-4">Connection Status</h2>
        <p className="text-[14px] text-gray-600 mb-6">
          {config.status === 'connected'
            ? 'Teams is connected. Your bot is listening for messages in any channel or DM where it is added.'
            : 'Enter your Azure App Registration credentials below to connect Teams to DocuScout.'}
        </p>

        <div className="flex gap-3 flex-wrap">
          {config.status === 'connected' ? (
            <>
              <button
                onClick={handleTest}
                disabled={testing}
                className="px-4 py-2 bg-gray-100 text-gray-700 rounded-xl text-[14px] font-semibold hover:bg-gray-200 transition-all duration-200 flex items-center gap-2 disabled:opacity-50"
              >
                {testing ? (
                  <>
                    <Loader className="w-4 h-4 animate-spin" strokeWidth={2} />
                    Testing...
                  </>
                ) : (
                  <>
                    <TestTube className="w-4 h-4" strokeWidth={2} />
                    Test Connection
                  </>
                )}
              </button>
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
              className="px-4 py-2 bg-blue-700 text-white rounded-xl text-[14px] font-semibold hover:bg-blue-800 transition-all duration-200 flex items-center gap-2 disabled:opacity-50"
            >
              {saving ? (
                <>
                  <Loader className="w-4 h-4 animate-spin" strokeWidth={2} />
                  Connecting...
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" strokeWidth={2} />
                  Connect Teams
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Credentials + Settings */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 mb-6">
        <div className="backdrop-blur-2xl bg-white/50 rounded-[24px] border border-gray-200/50 p-6 lg:p-8">
          <h2 className="text-[20px] font-semibold text-gray-900 mb-6">Azure App Registration</h2>

          <div className="space-y-5">
            <div>
              <label className="block text-[13px] font-semibold text-gray-800 mb-2">Microsoft App ID *</label>
              <input
                type="text"
                value={String(config.settings.microsoftAppId || '')}
                onChange={(e) => updateSetting('microsoftAppId', e.target.value)}
                placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-[14px] text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
              <p className="text-[12px] text-gray-500 mt-2">
                Application (client) ID from your Azure App Registration.
              </p>
            </div>

            <div>
              <label className="block text-[13px] font-semibold text-gray-800 mb-2">App Password / Client Secret *</label>
              <input
                type="password"
                value={String(config.settings.microsoftAppPassword || '')}
                onChange={(e) => updateSetting('microsoftAppPassword', e.target.value)}
                placeholder="Your client secret value"
                className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-[14px] text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>

            <div>
              <label className="block text-[13px] font-semibold text-gray-800 mb-2">Tenant ID *</label>
              <input
                type="text"
                value={String(config.settings.tenantId || '')}
                onChange={(e) => updateSetting('tenantId', e.target.value)}
                placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-[14px] text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
              <p className="text-[12px] text-gray-500 mt-2">Directory (tenant) ID from Azure Active Directory.</p>
            </div>

            <div>
              <label className="block text-[13px] font-semibold text-gray-800 mb-2">Default DocuScout user email *</label>
              <input
                type="email"
                value={String(config.settings.defaultUserEmail || '')}
                onChange={(e) => updateSetting('defaultUserEmail', e.target.value)}
                placeholder="owner@yourcompany.com"
                className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-[14px] text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
              <p className="text-[12px] text-gray-500 mt-2">
                This user is used to resolve org data when the bot runs DocuScout queries.
              </p>
            </div>
          </div>
        </div>

        <div className="backdrop-blur-2xl bg-white/50 rounded-[24px] border border-gray-200/50 p-6 lg:p-8">
          <h2 className="text-[20px] font-semibold text-gray-900 mb-6">Team Settings</h2>

          <div className="space-y-5">
            <div>
              <label className="block text-[13px] font-semibold text-gray-800 mb-2">Team / Organization name</label>
              <input
                type="text"
                value={String(config.settings.teamName || '')}
                onChange={(e) => updateSetting('teamName', e.target.value)}
                placeholder="Acme Corp"
                className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-[14px] text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
          </div>
        </div>
      </div>

      <div className="flex justify-end">
        <button
          onClick={handleSave}
          disabled={saving}
          className="px-5 py-2.5 bg-gray-900 text-white rounded-xl text-[14px] font-semibold hover:bg-gray-800 transition-all duration-200 flex items-center gap-2 disabled:opacity-50"
        >
          {saving ? (
            <>
              <Loader className="w-4 h-4 animate-spin" strokeWidth={2} />
              Saving...
            </>
          ) : (
            <>
              <Save className="w-4 h-4" strokeWidth={2} />
              Save Settings
            </>
          )}
        </button>
      </div>
    </div>
  );
}
