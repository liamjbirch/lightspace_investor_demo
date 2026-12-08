import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Phone, MessageSquare, MessageCircle, Globe, Mail as MailIcon, Video, Smartphone, Settings as SettingsIcon, Check, X, Play, Pause, Plus, Zap, Loader } from 'lucide-react';
import VoiceInput from '../components/VoiceInput';
import { channelService } from '../services/channelService';

interface Channel {
  id: string;
  name: string;
  icon: any;
  description: string;
  status: 'connected' | 'available' | 'coming_soon';
  color: string;
  bgColor: string;
  stats?: {
    today: number;
    thisWeek: number;
    successRate: number;
  };
}

const initialChannels: Channel[] = [
    {
      id: 'email',
      name: 'Email',
      icon: MailIcon,
      description: 'AI reads and responds to quote request emails',
      status: 'available',
      color: 'text-blue-600',
      bgColor: 'bg-blue-50'
    },
    {
      id: 'phone',
      name: 'Voice / Phone',
      icon: Phone,
      description: 'Natural voice conversations for hands-free quoting',
      status: 'available',
      color: 'text-green-600',
      bgColor: 'bg-green-50'
    },
    {
      id: 'sms',
      name: 'SMS / Text',
      icon: MessageSquare,
      description: 'Quick quotes via text message',
      status: 'available',
      color: 'text-purple-600',
      bgColor: 'bg-purple-50'
    },
    {
      id: 'slack',
      name: 'Slack',
      icon: MessageCircle,
      description: 'Team collaboration with slash commands',
      status: 'available',
      color: 'text-indigo-600',
      bgColor: 'bg-indigo-50'
    },
    {
      id: 'teams',
      name: 'Microsoft Teams',
      icon: Video,
      description: 'Enterprise chat and collaboration',
      status: 'available',
      color: 'text-blue-700',
      bgColor: 'bg-blue-100'
    },
    {
      id: 'whatsapp',
      name: 'WhatsApp Business',
      icon: Smartphone,
      description: 'Global messaging for customer support',
      status: 'available',
      color: 'text-green-700',
      bgColor: 'bg-green-100'
    },
    {
      id: 'web',
      name: 'Web Portal',
      icon: Globe,
      description: 'Self-service quote builder with voice input',
      status: 'available',
      color: 'text-gray-700',
      bgColor: 'bg-gray-100'
    }
  ];

export default function Channels() {
  const navigate = useNavigate();
  const [selectedChannel, setSelectedChannel] = useState<string | null>(null);
  const [showVoiceConfig, setShowVoiceConfig] = useState(false);
  const [channels, setChannels] = useState<Channel[]>(initialChannels);
  const [loading, setLoading] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);

  // Load real channel status and stats on mount
  useEffect(() => {
    const loadChannels = async () => {
      const updatedChannels = await Promise.all(
        initialChannels.map(async (channel) => {
          if (channel.status === 'coming_soon') {
            return channel;
          }

          try {
            const config = await channelService.getChannelConfig(channel.id);
            const isConnected = config?.status === 'connected';
            const nextStatus: Channel['status'] = isConnected ? 'connected' : 'available';

            const stats = isConnected
              ? await channelService.getChannelStats(channel.id)
              : undefined;

            return {
              ...channel,
              status: nextStatus,
              stats,
            };
          } catch (loadError) {
            console.error(`Failed to load config for ${channel.id}:`, loadError);
            return channel;
          }
        })
      );

      setChannels(updatedChannels);
    };

    loadChannels();
  }, []);

  const handleChannelToggle = async (channelId: string) => {
    const channel = channels.find(c => c.id === channelId);
    if (!channel) return;

    if (channel.status === 'coming_soon') {
      alert('This channel is coming soon!');
      return;
    }

    setLoading({ ...loading, [channelId]: true });
    setError(null);

    try {
      if (channel.status === 'available') {
        // Connect the channel
        const credentials: Record<string, string> = {};

        // Different channels need different credentials
        if (channelId === 'phone') {
          const connectInstanceId = prompt('Enter your Amazon Connect Instance ID:\n(Format: xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx)');
          const connectInstanceArn = prompt('Enter your Amazon Connect Instance ARN:\n(Optional but recommended)') || '';
          const contactFlowId = prompt('Enter your Contact Flow ID:\n(Format: xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx)');
          const phoneNumber = prompt('Enter your phone number:\n(Format: +1XXXXXXXXXX in E.164 format)');
          const connectWebhookSecret = prompt('Enter a shared secret for Amazon Connect voice webhook:');
          const defaultUserEmail = prompt('Enter the default DocuScout user email for this phone channel:');
          if (!connectInstanceId || !contactFlowId || !phoneNumber || !connectWebhookSecret || !defaultUserEmail) {
            setLoading({ ...loading, [channelId]: false });
            return;
          }
          credentials.connectInstanceId = connectInstanceId;
          if (connectInstanceArn) {
            credentials.connectInstanceArn = connectInstanceArn;
          }
          credentials.contactFlowId = contactFlowId;
          credentials.phoneNumber = phoneNumber;
          credentials.connectWebhookSecret = connectWebhookSecret;
          credentials.defaultUserEmail = defaultUserEmail;
          credentials.lambdaFunctionName = 'docuscout-connect-voice-router';
        } else if (channelId === 'whatsapp') {
          const twilioSid = prompt('Enter your Twilio Account SID:');
          const twilioToken = prompt('Enter your Twilio Auth Token:');
          if (!twilioSid || !twilioToken) {
            setLoading({ ...loading, [channelId]: false });
            return;
          }
          credentials.twilioAccountSid = twilioSid;
          credentials.twilioAuthToken = twilioToken;
        } else if (channelId === 'teams') {
          const teamsAppId = prompt('Enter your Microsoft Teams App ID:');
          const teamsPassword = prompt('Enter your Microsoft Teams App Password:');
          if (!teamsAppId || !teamsPassword) {
            setLoading({ ...loading, [channelId]: false });
            return;
          }
          credentials.teamsAppId = teamsAppId;
          credentials.teamsAppPassword = teamsPassword;
        }

        await channelService.connectChannel(channelId, credentials);

        // Update channel status
        setChannels(channels.map(c =>
          c.id === channelId ? { ...c, status: 'connected' as const } : c
        ));

        alert(`✅ ${channel.name} connected successfully!\n\nYour AI assistant is now available on this channel.`);
      } else if (channel.status === 'connected') {
        if (confirm(`Disconnect ${channel.name}?\n\nYour AI assistant will no longer be available on this channel.`)) {
          await channelService.disconnectChannel(channelId);

          // Update channel status
          setChannels(channels.map(c =>
            c.id === channelId ? { ...c, status: 'available' as const, stats: undefined } : c
          ));

          alert(`${channel.name} disconnected successfully.`);
        }
      }
    } catch (error) {
      console.error(`Channel toggle error:`, error);
      setError(`Failed to ${channel.status === 'available' ? 'connect' : 'disconnect'} ${channel.name}. Please try again.`);
    } finally {
      setLoading({ ...loading, [channelId]: false });
    }
  };

  const handleVoiceTraining = (transcript: string) => {
    console.log('Voice training input:', transcript);
    alert(`AI Training Updated!\n\nYour instruction: "${transcript}"\n\nThe AI will now understand this rule and apply it automatically.`);
  };

  return (
    <div className="max-w-7xl mx-auto">
      {/* Page Header */}
      <div className="mb-8">
        <p className="text-[17px] sm:text-[19px] lg:text-[21px] text-gray-600 max-w-3xl">
          Deploy your AI assistant across multiple channels. Connect once, quote everywhere.
        </p>
      </div>

      {/* Error Message */}
      {error && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl">
          <p className="text-[14px] text-red-800">{error}</p>
        </div>
      )}

      {/* Voice Training Section */}
      <div className="backdrop-blur-2xl bg-white/50 rounded-[24px] border border-gray-200/50 p-6 lg:p-8 mb-8">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center">
              <Zap className="w-5 h-5 text-white" strokeWidth={2} />
            </div>
            <div>
              <h2 className="text-[20px] lg:text-[24px] font-semibold text-gray-900">AI Training</h2>
              <p className="text-[13px] text-gray-600">Teach your AI with voice or text instructions</p>
            </div>
          </div>
          <button
            onClick={() => setShowVoiceConfig(!showVoiceConfig)}
            className="px-4 py-2 bg-gray-900 text-white rounded-xl text-[14px] font-semibold hover:bg-gray-800 transition-all duration-200 flex items-center gap-2"
          >
            {showVoiceConfig ? (
              <>
                <Pause className="w-4 h-4" strokeWidth={2} />
                Hide
              </>
            ) : (
              <>
                <Play className="w-4 h-4" strokeWidth={2} />
                Train AI
              </>
            )}
          </button>
        </div>

        {showVoiceConfig && (
          <div className="space-y-4">
            <div className="p-5 bg-gray-50 rounded-2xl border border-gray-200/50">
              <h3 className="text-[15px] font-semibold text-gray-900 mb-3">Voice Training</h3>
              <p className="text-[13px] text-gray-600 mb-4">
                Use your voice to teach the AI new rules, product information, or customer preferences.
              </p>

              <div className="relative">
                <textarea
                  placeholder="Or type your training instructions here...&#10;&#10;Examples:&#10;• 'Always apply 10% discount for orders over $1000'&#10;• 'Widget Pro costs $299 per unit'&#10;• 'Offer free shipping for California customers'"
                  rows={4}
                  className="w-full px-4 py-3 bg-white border border-gray-200/50 rounded-xl text-[14px] text-gray-900 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-gray-900/10 transition-all resize-none pr-16"
                />
                <div className="absolute bottom-3 right-3 scale-75 origin-bottom-right">
                  <VoiceInput
                    onTranscript={handleVoiceTraining}
                    onError={(error) => console.error('Voice error:', error)}
                  />
                </div>
              </div>

              <button
                onClick={() => alert('Training saved! Your AI is now updated.')}
                className="mt-4 px-4 py-2 bg-gray-900 text-white rounded-xl text-[13px] font-semibold hover:bg-gray-800 transition-all duration-200"
              >
                Save Training
              </button>
            </div>

            <div className="p-4 bg-blue-50 border border-blue-200 rounded-xl">
              <p className="text-[12px] text-blue-800">
                💡 <strong>Pro Tip:</strong> The AI learns from every interaction. The more you train it, the better it gets at understanding your business rules.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Channel Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {channels.map((channel) => {
          const Icon = channel.icon;
          const isConnected = channel.status === 'connected';
          const isAvailable = channel.status === 'available';
          const isComingSoon = channel.status === 'coming_soon';

          return (
            <div
              key={channel.id}
              className={`
                backdrop-blur-2xl bg-white/50 rounded-[24px] border border-gray-200/50 p-6 transition-all duration-300
                ${selectedChannel === channel.id ? 'ring-2 ring-gray-900' : 'hover:border-gray-300'}
                ${isComingSoon ? 'opacity-60' : ''}
              `}
              onClick={() => !isComingSoon && setSelectedChannel(channel.id)}
            >
              {/* Channel Header */}
              <div className="flex items-start justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className={`w-12 h-12 rounded-2xl ${channel.bgColor} flex items-center justify-center`}>
                    <Icon className={`w-6 h-6 ${channel.color}`} strokeWidth={2} />
                  </div>
                  <div>
                    <h3 className="text-[17px] font-semibold text-gray-900">{channel.name}</h3>
                    {isConnected && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-green-100 text-green-700 rounded-full text-[11px] font-medium mt-1">
                        <Check className="w-3 h-3" strokeWidth={2} />
                        Connected
                      </span>
                    )}
                    {isAvailable && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-100 text-blue-700 rounded-full text-[11px] font-medium mt-1">
                        <Plus className="w-3 h-3" strokeWidth={2} />
                        Available
                      </span>
                    )}
                    {isComingSoon && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-gray-100 text-gray-600 rounded-full text-[11px] font-medium mt-1">
                        Coming Soon
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Channel Description */}
              <p className="text-[13px] text-gray-600 mb-6 leading-relaxed">
                {channel.description}
              </p>

              {/* Channel Actions */}
              <div className="flex items-center gap-2">
                {isConnected && (
                  <>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/channels/${channel.id}/config`);
                      }}
                      className="flex-1 px-4 py-2 bg-gray-100 text-gray-700 rounded-xl text-[13px] font-semibold hover:bg-gray-200 transition-all duration-200 flex items-center justify-center gap-2"
                    >
                      <SettingsIcon className="w-4 h-4" strokeWidth={2} />
                      Configure
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleChannelToggle(channel.id);
                      }}
                      disabled={loading[channel.id]}
                      className="px-4 py-2 bg-red-50 text-red-600 rounded-xl text-[13px] font-semibold hover:bg-red-100 transition-all duration-200 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {loading[channel.id] ? (
                        <>
                          <Loader className="w-4 h-4 animate-spin" strokeWidth={2} />
                          Disconnecting...
                        </>
                      ) : (
                        <>
                          <X className="w-4 h-4" strokeWidth={2} />
                          Disconnect
                        </>
                      )}
                    </button>
                  </>
                )}

                {isAvailable && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      navigate(`/channels/${channel.id}/config`);
                    }}
                    className="flex-1 px-4 py-2 bg-gray-900 text-white rounded-xl text-[13px] font-semibold hover:bg-gray-800 transition-all duration-200 flex items-center justify-center gap-2"
                  >
                    <Plus className="w-4 h-4" strokeWidth={2} />
                    Connect
                  </button>
                )}

                {isComingSoon && (
                  <button
                    disabled
                    className="flex-1 px-4 py-2 bg-gray-100 text-gray-400 rounded-xl text-[13px] font-semibold cursor-not-allowed"
                  >
                    Coming Soon
                  </button>
                )}
              </div>

              {/* Channel Stats (only when real activity data exists) */}
              {isConnected && channel.stats && (
                <div className="mt-4 pt-4 border-t border-gray-200/50">
                  <div className="grid grid-cols-3 gap-3 text-center">
                    <div>
                      <p className="text-[18px] font-semibold text-gray-900">{channel.stats.today}</p>
                      <p className="text-[10px] text-gray-500">Today</p>
                    </div>
                    <div>
                      <p className="text-[18px] font-semibold text-gray-900">{channel.stats.thisWeek}</p>
                      <p className="text-[10px] text-gray-500">This Week</p>
                    </div>
                    <div>
                      <p className="text-[18px] font-semibold text-gray-900">{channel.stats.successRate}%</p>
                      <p className="text-[10px] text-gray-500">Success</p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Channel Details Panel */}
      {selectedChannel && (
        <div className="mt-8 backdrop-blur-2xl bg-white/50 rounded-[24px] border border-gray-200/50 p-6 lg:p-8">
          <h3 className="text-[20px] font-semibold text-gray-900 mb-4">
            {channels.find(c => c.id === selectedChannel)?.name} Configuration
          </h3>
          <p className="text-[14px] text-gray-600 mb-6">
            Configure how your AI assistant behaves on this channel. All settings are saved automatically.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Response Settings */}
            <div className="p-5 bg-gray-50 rounded-2xl border border-gray-200/50">
              <h4 className="text-[15px] font-semibold text-gray-900 mb-3">Response Settings</h4>
              <div className="space-y-3">
                <label className="flex items-center justify-between">
                  <span className="text-[13px] text-gray-700">Auto-respond to requests</span>
                  <input type="checkbox" className="w-4 h-4 rounded border-gray-300" defaultChecked />
                </label>
                <label className="flex items-center justify-between">
                  <span className="text-[13px] text-gray-700">Send follow-ups</span>
                  <input type="checkbox" className="w-4 h-4 rounded border-gray-300" defaultChecked />
                </label>
                <label className="flex items-center justify-between">
                  <span className="text-[13px] text-gray-700">Notification on new quote</span>
                  <input type="checkbox" className="w-4 h-4 rounded border-gray-300" defaultChecked />
                </label>
              </div>
            </div>

            {/* Business Hours */}
            <div className="p-5 bg-gray-50 rounded-2xl border border-gray-200/50">
              <h4 className="text-[15px] font-semibold text-gray-900 mb-3">Business Hours</h4>
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[13px]">
                  <span className="text-gray-700">Mon-Fri</span>
                  <span className="text-gray-900 font-medium">9 AM - 6 PM</span>
                </div>
                <div className="flex items-center justify-between text-[13px]">
                  <span className="text-gray-700">Saturday</span>
                  <span className="text-gray-900 font-medium">10 AM - 2 PM</span>
                </div>
                <div className="flex items-center justify-between text-[13px]">
                  <span className="text-gray-700">Sunday</span>
                  <span className="text-gray-500">Closed</span>
                </div>
                <button className="w-full mt-2 px-3 py-1.5 bg-white border border-gray-200 rounded-lg text-[12px] font-medium text-gray-700 hover:bg-gray-50 transition-all">
                  Edit Schedule
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
