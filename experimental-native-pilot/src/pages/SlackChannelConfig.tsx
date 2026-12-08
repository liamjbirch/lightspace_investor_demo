import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  MessageCircle,
  ArrowLeft,
  Save,
  TestTube,
  Check,
  X,
  Loader,
  AlertCircle,
  Copy,
  ExternalLink,
  Shield,
  Command,
} from 'lucide-react';
import { channelService, type ChannelConfig } from '../services/channelService';

const defaultConfig: ChannelConfig = {
  id: 'slack',
  name: 'Slack',
  type: 'slack',
  status: 'disconnected',
  settings: {
    autoRespond: true,
    sendFollowUps: false,
    notifyOnQuote: true,
    slackBotToken: '',
    slackSigningSecret: '',
    slackAppToken: '',
    workspaceName: '',
    workspaceUrl: '',
    teamId: '',
    channelId: '',
    defaultUserEmail: '',
    commandName: '/docuscout',
  },
};

export default function SlackChannelConfig() {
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

  const loadConfig = async (showSpinner = true) => {
    try {
      if (showSpinner) {
        setLoading(true);
        setError(null);
      }

      const channelConfig = await channelService.getChannelConfig('slack');

      if (channelConfig) {
        setConfig((current) => ({
          ...defaultConfig,
          ...current,
          ...channelConfig,
          settings: {
            ...defaultConfig.settings,
            ...current.settings,
            ...(channelConfig.settings || {}),
            slackBotToken: '',
            slackSigningSecret: '',
            slackAppToken: '',
          },
        }));
      }
    } catch (loadError) {
      console.error('Failed to load slack config:', loadError);
      if (showSpinner) {
        setError('Failed to load Slack configuration.');
      }
    } finally {
      if (showSpinner) {
        setLoading(false);
      }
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

  const buildSlackCredentials = () => ({
    slackBotToken: String(config.settings.slackBotToken || ''),
    slackSigningSecret: String(config.settings.slackSigningSecret || ''),
    slackAppToken: String(config.settings.slackAppToken || ''),
    slackChannelId: String(config.settings.channelId || ''),
    slackCommandName: String(config.settings.commandName || '/docuscout'),
    slackDefaultUserEmail: String(config.settings.defaultUserEmail || ''),
    workspaceName: String(config.settings.workspaceName || ''),
    workspaceUrl: String(config.settings.workspaceUrl || ''),
  });

  const applyConnectedState = (nextConfig?: Partial<ChannelConfig> | null) => {
    setConfig((current) => ({
      ...current,
      ...nextConfig,
      status: 'connected',
      settings: {
        ...current.settings,
        ...(nextConfig?.settings || {}),
      },
    }));
  };

  const copyToClipboard = async (value?: string) => {
    if (!value) return;

    try {
      await navigator.clipboard.writeText(value);
      setSuccess('Copied to clipboard!');
      setTimeout(() => setSuccess(null), 2000);
    } catch (copyError) {
      console.error('Failed to copy:', copyError);
      setError('Could not copy automatically. Please copy the URL manually.');
    }
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      setError(null);
      setSuccess(null);

      await channelService.updateChannelConfig('slack', {
        settings: {
          autoRespond: Boolean(config.settings.autoRespond),
          sendFollowUps: Boolean(config.settings.sendFollowUps),
          notifyOnQuote: Boolean(config.settings.notifyOnQuote),
          workspaceName: String(config.settings.workspaceName || ''),
          workspaceUrl: String(config.settings.workspaceUrl || ''),
          channelId: String(config.settings.channelId || ''),
          defaultUserEmail: String(config.settings.defaultUserEmail || ''),
          commandName: String(config.settings.commandName || '/docuscout'),
        },
      });

      const hasSlackCredentials =
        Boolean(config.settings.slackBotToken) ||
        Boolean(config.settings.slackSigningSecret) ||
        config.status === 'connected';

      if (hasSlackCredentials) {
        const connectedConfig = await channelService.connectChannel('slack', buildSlackCredentials());
        applyConnectedState(connectedConfig);
      }

      void loadConfig(false);
      setSuccess('Slack settings saved successfully!');
      setTimeout(() => setSuccess(null), 3000);
    } catch (saveError) {
      console.error('Failed to save slack config:', saveError);
      setError(saveError instanceof Error ? saveError.message : 'Failed to save Slack configuration.');
    } finally {
      setSaving(false);
    }
  };

  const handleConnect = async () => {
    try {
      setSaving(true);
      setError(null);
      setSuccess(null);

      const connectedConfig = await channelService.connectChannel('slack', buildSlackCredentials());
      applyConnectedState(connectedConfig);
      void loadConfig(false);
      setSuccess('Slack connected successfully! Your team can now query DocuScout from Slack.');
      setTimeout(() => setSuccess(null), 3000);
    } catch (connectError) {
      console.error('Failed to connect Slack:', connectError);
      setError(connectError instanceof Error ? connectError.message : 'Failed to connect Slack.');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    try {
      setTesting(true);
      setError(null);
      setSuccess(null);

      const result = await channelService.testChannel('slack');
      if (result.ok) {
        const label = result.team ? `Connected to ${result.team}` : 'Slack connection is working correctly!';
        setSuccess(label);
        setTimeout(() => setSuccess(null), 3000);
      } else {
        setError(result.message || result.error || 'Slack test failed. Please check your configuration.');
      }
    } catch (testError) {
      console.error('Failed to test Slack:', testError);
      setError('Failed to test Slack connection.');
    } finally {
      setTesting(false);
    }
  };

  const handleDisconnect = async () => {
    if (!confirm('Disconnect Slack? Your team will no longer be able to query DocuScout from Slack.')) {
      return;
    }

    try {
      setSaving(true);
      setError(null);
      await channelService.disconnectChannel('slack');
      setConfig((current) => ({ ...current, status: 'disconnected' }));
      setSuccess('Slack disconnected successfully.');
      setTimeout(() => setSuccess(null), 3000);
    } catch (disconnectError) {
      console.error('Failed to disconnect Slack:', disconnectError);
      setError('Failed to disconnect Slack.');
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
          <div className="w-14 h-14 rounded-2xl bg-indigo-50 flex items-center justify-center">
            <MessageCircle className="w-7 h-7 text-indigo-600" strokeWidth={2} />
          </div>
          <div>
            <h1 className="text-[28px] font-semibold text-gray-900">Slack Channel</h1>
            <p className="text-[15px] text-gray-600">Connect Slack so your team can chat with DocuScout using mentions, DMs, or an optional slash command.</p>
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

          {config.settings.workspaceName ? (
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[13px] font-medium bg-indigo-50 text-indigo-700">
              <Command className="w-4 h-4" strokeWidth={2} />
              {String(config.settings.workspaceName)}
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

      <div className="backdrop-blur-2xl bg-white/50 rounded-[24px] border border-gray-200/50 p-6 lg:p-8 mb-6">
        <h2 className="text-[20px] font-semibold text-gray-900 mb-4">Connection Status</h2>
        <p className="text-[14px] text-gray-600 mb-6">
          {config.status === 'connected'
            ? 'Slack is connected and ready to respond to @mentions, direct messages, and optional slash commands.'
            : 'Paste your Slack credentials below and connect the workspace to DocuScout.'}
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
              className="px-4 py-2 bg-indigo-600 text-white rounded-xl text-[14px] font-semibold hover:bg-indigo-700 transition-all duration-200 flex items-center gap-2 disabled:opacity-50"
            >
              {saving ? (
                <>
                  <Loader className="w-4 h-4 animate-spin" strokeWidth={2} />
                  Connecting...
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" strokeWidth={2} />
                  Connect Slack
                </>
              )}
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 mb-6">
        <div className="backdrop-blur-2xl bg-white/50 rounded-[24px] border border-gray-200/50 p-6 lg:p-8">
          <h2 className="text-[20px] font-semibold text-gray-900 mb-6">Slack Credentials</h2>

          <div className="space-y-5">
            <div>
              <label className="block text-[13px] font-semibold text-gray-800 mb-2">Slack Bot Token *</label>
              <input
                type="password"
                value={String(config.settings.slackBotToken || '')}
                onChange={(e) => updateSetting('slackBotToken', e.target.value)}
                placeholder="xoxb-..."
                className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-[14px] text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label className="block text-[13px] font-semibold text-gray-800 mb-2">Signing Secret *</label>
              <input
                type="password"
                value={String(config.settings.slackSigningSecret || '')}
                onChange={(e) => updateSetting('slackSigningSecret', e.target.value)}
                placeholder="Slack signing secret"
                className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-[14px] text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label className="block text-[13px] font-semibold text-gray-800 mb-2">App Token (optional)</label>
              <input
                type="password"
                value={String(config.settings.slackAppToken || '')}
                onChange={(e) => updateSetting('slackAppToken', e.target.value)}
                placeholder="xapp-..."
                className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-[14px] text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label className="block text-[13px] font-semibold text-gray-800 mb-2">Default DocuScout user email *</label>
              <input
                type="email"
                value={String(config.settings.defaultUserEmail || '')}
                onChange={(e) => updateSetting('defaultUserEmail', e.target.value)}
                placeholder="owner@yourcompany.com"
                className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-[14px] text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
              <p className="text-[12px] text-gray-500 mt-2">This user is used to resolve org data when Slack runs DocuScout queries.</p>
            </div>
          </div>
        </div>

        <div className="backdrop-blur-2xl bg-white/50 rounded-[24px] border border-gray-200/50 p-6 lg:p-8">
          <h2 className="text-[20px] font-semibold text-gray-900 mb-6">Workspace Setup</h2>

          <div className="space-y-5">
            <div>
              <label className="block text-[13px] font-semibold text-gray-800 mb-2">Slash command name (optional)</label>
              <input
                type="text"
                value={String(config.settings.commandName || '/docuscout')}
                onChange={(e) => updateSetting('commandName', e.target.value)}
                placeholder="/docuscout"
                className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-[14px] text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label className="block text-[13px] font-semibold text-gray-800 mb-2">Slack channel ID (optional)</label>
              <input
                type="text"
                value={String(config.settings.channelId || '')}
                onChange={(e) => updateSetting('channelId', e.target.value)}
                placeholder="C0123456789"
                className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-[14px] text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label className="block text-[13px] font-semibold text-gray-800 mb-2">Workspace name</label>
              <input
                type="text"
                value={String(config.settings.workspaceName || '')}
                onChange={(e) => updateSetting('workspaceName', e.target.value)}
                placeholder="Acme Sales"
                className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-[14px] text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label className="block text-[13px] font-semibold text-gray-800 mb-2">Workspace URL</label>
              <input
                type="url"
                value={String(config.settings.workspaceUrl || '')}
                onChange={(e) => updateSetting('workspaceUrl', e.target.value)}
                placeholder="https://your-workspace.slack.com"
                className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-[14px] text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          </div>
        </div>
      </div>

      <div className="backdrop-blur-2xl bg-white/50 rounded-[24px] border border-gray-200/50 p-6 lg:p-8 mb-6">
        <div className="flex items-center gap-3 mb-4">
          <Shield className="w-5 h-5 text-indigo-600" strokeWidth={2} />
          <h2 className="text-[20px] font-semibold text-gray-900">Slack App URLs</h2>
        </div>
        <p className="text-[14px] text-gray-600 mb-6">
          Copy these URLs into your Slack app configuration for bot mentions, direct messages, optional slash commands, and interactive actions.
        </p>

        <div className="space-y-4">
          {[
            { label: 'Slash Command Request URL', value: config.setup?.slashCommandUrl },
            { label: 'Events Request URL', value: config.setup?.eventsUrl },
            { label: 'Interactivity Request URL', value: config.setup?.actionsUrl },
          ].map((item) => (
            <div key={item.label}>
              <label className="block text-[13px] font-semibold text-gray-800 mb-2">{item.label}</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  readOnly
                  value={item.value || 'URL will appear here once the backend is reachable'}
                  className="flex-1 px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-[13px] text-gray-700"
                />
                <button
                  type="button"
                  onClick={() => copyToClipboard(item.value)}
                  className="px-3 py-2 bg-gray-100 text-gray-700 rounded-xl hover:bg-gray-200 transition-colors"
                  title={`Copy ${item.label}`}
                >
                  <Copy className="w-4 h-4" strokeWidth={2} />
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-6 p-4 bg-indigo-50 border border-indigo-100 rounded-xl text-[13px] text-indigo-900 space-y-2">
          <p><strong>Chat examples:</strong> <code>@DocuScout help</code>, <code>@DocuScout quotes</code>, <code>@DocuScout products widget</code>, <code>@DocuScout stats</code></p>
          <p><strong>Enable these Slack bot scopes:</strong> <code>app_mentions:read</code>, <code>chat:write</code>, <code>im:history</code></p>
          <p><strong>Subscribe to these bot events:</strong> <code>app_mention</code> and <code>message.im</code></p>
          <a
            href="https://api.slack.com/apps"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 font-semibold text-indigo-700 hover:text-indigo-900"
          >
            Open Slack App Dashboard
            <ExternalLink className="w-4 h-4" strokeWidth={2} />
          </a>
        </div>
      </div>

      <div className="backdrop-blur-2xl bg-white/50 rounded-[24px] border border-gray-200/50 p-6 lg:p-8 mb-6">
        <h2 className="text-[20px] font-semibold text-gray-900 mb-6">Behavior</h2>

        <div className="space-y-5">
          {[
            {
              key: 'autoRespond',
              title: 'Auto-respond in chat',
              description: 'Let DocuScout answer Slack mentions, DMs, and slash commands with quote and product information.',
            },
            {
              key: 'notifyOnQuote',
              title: 'Notify on new quotes',
              description: 'Show Slack updates when DocuScout creates a new quote.',
            },
            {
              key: 'sendFollowUps',
              title: 'Allow follow-up messages',
              description: 'Enable future Slack follow-up workflows and reminders.',
            },
          ].map((item) => (
            <div key={item.key} className="flex items-center justify-between gap-4">
              <div>
                <h3 className="text-[15px] font-semibold text-gray-900">{item.title}</h3>
                <p className="text-[13px] text-gray-600 mt-1">{item.description}</p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(config.settings[item.key])}
                  onChange={(e) => updateSetting(item.key, e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-indigo-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
              </label>
            </div>
          ))}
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
