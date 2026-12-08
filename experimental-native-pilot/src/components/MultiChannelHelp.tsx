import { useState } from 'react';
import { Phone, MessageSquare, MessageCircle, Globe, X, Copy, Check, ExternalLink } from 'lucide-react';

interface ChannelInfo {
  id: string;
  name: string;
  icon: any;
  color: string;
  bgColor: string;
  gradient: string;
  phoneNumber?: string;
  commands: Command[];
  examples: Example[];
}

interface Command {
  command: string;
  description: string;
}

interface Example {
  title: string;
  input: string;
  output: string;
}

const channels: ChannelInfo[] = [
  {
    id: 'phone',
    name: 'Phone Call',
    icon: Phone,
    color: 'text-blue-600',
    bgColor: 'bg-blue-50',
    gradient: 'from-blue-500 to-blue-600',
    phoneNumber: '+1 (555) 123-4567',
    commands: [
      { command: 'Voice Recognition', description: 'Speak naturally - no special commands needed' },
      { command: 'Create Quote', description: 'Say: "Create a quote for [customer] with [products]"' },
      { command: 'Check Status', description: 'Say: "What\'s the status of quote [ID]?"' },
      { command: 'Product Info', description: 'Say: "What\'s the price of [product name]?"' },
      { command: 'List Quotes', description: 'Say: "Show me my recent quotes"' },
    ],
    examples: [
      {
        title: 'Create a Quote',
        input: '"Create a quote for Acme Corp with 10 laptops"',
        output: 'I\'ve created Quote Q-67890 for Acme Corp with 10 Laptop LAP-001 at $490 each. Total is $4,900. Would you like me to send it?',
      },
      {
        title: 'Check Quote Status',
        input: '"What\'s the status of quote 12345?"',
        output: 'Quote Q-12345 for TechCo Inc is currently sent. It was sent 3 days ago for a total of $15,400.',
      },
    ],
  },
  {
    id: 'sms',
    name: 'SMS Text',
    icon: MessageSquare,
    color: 'text-green-600',
    bgColor: 'bg-green-50',
    gradient: 'from-green-500 to-green-600',
    phoneNumber: '+1 (555) 123-4567',
    commands: [
      { command: 'HELP', description: 'Show all available commands' },
      { command: 'CREATE QUOTE: [customer], [items]', description: 'Create a new quote' },
      { command: 'STATUS: [quote ID]', description: 'Check quote status' },
      { command: 'PRICE: [SKU]', description: 'Get product pricing' },
      { command: 'SEND: [quote ID]', description: 'Send quote to customer' },
      { command: 'Natural Language', description: 'Or just ask in plain English!' },
    ],
    examples: [
      {
        title: 'Create Quote',
        input: 'CREATE QUOTE: Acme Corp, 5x LAP-001',
        output: '✅ Quote Q-67890 created for Acme Corp\nTotal: $2,450.00\nItems: 5x Laptop LAP-001 @ $490 each\nStatus: Draft\n\nReply SEND:Q-67890 to send',
      },
      {
        title: 'Check Status',
        input: 'STATUS: Q-12345',
        output: '📋 Quote Q-12345 Status\nCustomer: TechCo Inc\nTotal: $15,400.00\nStatus: Sent (3 days ago)\n\nReply VIEW:Q-12345 for details',
      },
    ],
  },
  {
    id: 'slack',
    name: 'Slack',
    icon: MessageCircle,
    color: 'text-purple-600',
    bgColor: 'bg-purple-50',
    gradient: 'from-purple-500 to-purple-600',
    commands: [
      { command: '/quote create [details]', description: 'Create a new quote with slash command' },
      { command: '/product search [term]', description: 'Search for products' },
      { command: '/quotestatus [ID]', description: 'Check quote status' },
      { command: '/quotehelp', description: 'Show help and available commands' },
      { command: '@DocuScout [message]', description: 'Chat with the bot in any channel' },
      { command: 'DM @DocuScout', description: 'Direct message for private conversations' },
    ],
    examples: [
      {
        title: 'Slash Command',
        input: '/quote create customer: Acme Corp, products: 5x LAP-001',
        output: '✅ Quote Q-67890 Created\n\nCustomer: Acme Corp\nTotal: $2,450.00\nItems: 5x Laptop LAP-001\nStatus: Draft\n\n[View Details] [Send Quote] [Edit]',
      },
      {
        title: 'Bot Conversation',
        input: '@DocuScout what\'s the status of my recent quotes?',
        output: '📊 Your Recent Quotes (Last 7 Days)\n\n1. Q-67890 - Acme Corp - $2,327.50 - 📝 Draft\n2. Q-67889 - TechCo Inc - $15,400.00 - ✅ Sent\n\nReply with a quote ID or say "create quote"',
      },
    ],
  },
  {
    id: 'web',
    name: 'Web Portal',
    icon: Globe,
    color: 'text-indigo-600',
    bgColor: 'bg-indigo-50',
    gradient: 'from-indigo-500 to-indigo-600',
    commands: [
      { command: 'Voice Input', description: 'Click the mic icon to speak your quote details' },
      { command: 'Visual Quote Builder', description: 'Add products with search and click' },
      { command: 'Real-time Preview', description: 'See totals and margins instantly' },
      { command: 'Data Explorer', description: 'Query your data with natural language or SQL' },
      { command: 'Analytics Dashboard', description: 'View performance metrics and insights' },
    ],
    examples: [
      {
        title: 'Voice Quote Creation',
        input: 'Click mic, speak: "Create quote for Acme with 10 laptops"',
        output: 'AI processes your voice input and fills in the quote form automatically with customer name, products, and quantities.',
      },
      {
        title: 'Data Explorer',
        input: 'Type: "Show products with margins below 20%"',
        output: 'Displays filtered table of products with low margins, formatted with smart coloring and sorting.',
      },
    ],
  },
];

interface MultiChannelHelpProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function MultiChannelHelp({ isOpen, onClose }: MultiChannelHelpProps) {
  const [activeChannel, setActiveChannel] = useState<string>('phone');
  const [copiedPhone, setCopiedPhone] = useState(false);

  if (!isOpen) return null;

  const channel = channels.find(c => c.id === activeChannel) || channels[0];
  const Icon = channel.icon;

  const handleCopyPhone = () => {
    if (channel.phoneNumber) {
      navigator.clipboard.writeText(channel.phoneNumber);
      setCopiedPhone(true);
      setTimeout(() => setCopiedPhone(false), 2000);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fadeIn">
      <div className="card w-full max-w-6xl max-h-[90vh] overflow-hidden flex flex-col animate-slideUp">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-200">
          <div>
            <h2 className="text-3xl font-bold bg-gradient-to-r from-blue-600 via-purple-600 to-blue-600 bg-clip-text text-transparent">
              Multi-Channel Help Center
            </h2>
            <p className="text-gray-600 mt-1">
              Learn how to use DocuScout across all channels
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
            aria-label="Close"
          >
            <X className="w-6 h-6 text-gray-500" />
          </button>
        </div>

        <div className="flex flex-1 overflow-hidden">
          {/* Sidebar - Channel Selector */}
          <div className="w-64 border-r border-gray-200 p-4 overflow-y-auto">
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">
              Select Channel
            </p>
            <div className="space-y-2">
              {channels.map((ch) => {
                const ChIcon = ch.icon;
                const isActive = ch.id === activeChannel;

                return (
                  <button
                    key={ch.id}
                    onClick={() => setActiveChannel(ch.id)}
                    className={`
                      w-full flex items-center gap-3 p-3 rounded-xl
                      transition-all duration-300
                      ${isActive
                        ? `bg-gradient-to-r ${ch.gradient} text-white scale-105`
                        : 'bg-gray-50 hover:bg-gray-100 text-gray-700'
                      }
                    `}
                  >
                    <ChIcon className="w-5 h-5 flex-shrink-0" />
                    <span className="font-semibold text-sm">{ch.name}</span>
                  </button>
                );
              })}
            </div>

            {/* Quick Stats */}
            <div className="mt-6 p-4 bg-gradient-to-br from-blue-50 to-purple-50 rounded-xl border border-blue-200/50">
              <p className="text-xs font-semibold text-gray-600 mb-2">Quick Stats</p>
              <div className="space-y-1 text-sm">
                <p className="text-gray-700">📞 Voice: Always ready</p>
                <p className="text-gray-700">💬 SMS: Instant replies</p>
                <p className="text-gray-700">💼 Slack: Team connected</p>
                <p className="text-gray-700">🌐 Web: Full control</p>
              </div>
            </div>
          </div>

          {/* Main Content */}
          <div className="flex-1 overflow-y-auto p-6">
            {/* Channel Header */}
            <div className={`${channel.bgColor} rounded-2xl p-6 mb-6`}>
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-4">
                  <div className={`p-4 rounded-2xl bg-gradient-to-br ${channel.gradient} text-white`}>
                    <Icon className="w-8 h-8" />
                  </div>
                  <div>
                    <h3 className="text-2xl font-bold text-gray-900 mb-1">
                      {channel.name}
                    </h3>
                    {channel.phoneNumber && (
                      <div className="flex items-center gap-2">
                        <p className="text-lg font-mono font-semibold text-gray-700">
                          {channel.phoneNumber}
                        </p>
                        <button
                          onClick={handleCopyPhone}
                          className="p-1.5 hover:bg-white/50 rounded-lg transition-colors"
                          aria-label="Copy phone number"
                        >
                          {copiedPhone ? (
                            <Check className="w-4 h-4 text-green-600" />
                          ) : (
                            <Copy className="w-4 h-4 text-gray-600" />
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {channel.id === 'slack' && (
                  <a
                    href="https://your-workspace.slack.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 px-4 py-2 bg-white hover:bg-gray-50 rounded-lg text-sm font-semibold text-gray-700 transition-colors"
                  >
                    Open Slack
                    <ExternalLink className="w-4 h-4" />
                  </a>
                )}
              </div>
            </div>

            {/* Commands */}
            <div className="mb-6">
              <h4 className="text-xl font-bold text-gray-900 mb-4">Available Commands</h4>
              <div className="grid gap-3">
                {channel.commands.map((cmd, index) => (
                  <div
                    key={index}
                    className="flex items-start gap-4 p-4 bg-white border border-gray-200 rounded-xl hover:border-gray-300 transition-all duration-300"
                  >
                    <div className={`flex-shrink-0 w-8 h-8 rounded-lg ${channel.bgColor} ${channel.color} flex items-center justify-center font-bold text-sm`}>
                      {index + 1}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-mono font-semibold text-gray-900 mb-1 truncate">
                        {cmd.command}
                      </p>
                      <p className="text-sm text-gray-600">
                        {cmd.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Examples */}
            <div>
              <h4 className="text-xl font-bold text-gray-900 mb-4">Examples</h4>
              <div className="space-y-4">
                {channel.examples.map((example, index) => (
                  <div key={index} className="card p-6">
                    <h5 className="font-bold text-gray-900 mb-4 flex items-center gap-2">
                      <span className={`inline-flex items-center justify-center w-6 h-6 rounded-full bg-gradient-to-r ${channel.gradient} text-white text-xs font-bold`}>
                        {index + 1}
                      </span>
                      {example.title}
                    </h5>

                    <div className="space-y-3">
                      {/* Input */}
                      <div>
                        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
                          You:
                        </p>
                        <div className="p-3 bg-gray-50 border border-gray-200 rounded-lg">
                          <p className="font-mono text-sm text-gray-900 whitespace-pre-wrap">
                            {example.input}
                          </p>
                        </div>
                      </div>

                      {/* Output */}
                      <div>
                        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
                          AI Assistant:
                        </p>
                        <div className={`p-4 ${channel.bgColor} border border-current border-opacity-20 rounded-lg`}>
                          <p className={`text-sm ${channel.color} whitespace-pre-wrap`}>
                            {example.output}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Tips */}
            <div className="mt-6 p-4 bg-gradient-to-r from-yellow-50 to-orange-50 border border-yellow-200 rounded-xl">
              <p className="font-semibold text-gray-900 mb-2 flex items-center gap-2">
                <span className="text-xl">💡</span>
                Pro Tips
              </p>
              <ul className="space-y-1 text-sm text-gray-700">
                {channel.id === 'phone' && (
                  <>
                    <li>• Speak clearly and at a normal pace</li>
                    <li>• The AI understands context from previous responses</li>
                    <li>• You can interrupt and change your request mid-conversation</li>
                  </>
                )}
                {channel.id === 'sms' && (
                  <>
                    <li>• Text "HELP" anytime to see all commands</li>
                    <li>• You can use natural language or structured commands</li>
                    <li>• Reply "STOP" to unsubscribe from notifications</li>
                  </>
                )}
                {channel.id === 'slack' && (
                  <>
                    <li>• Use slash commands for quick actions</li>
                    <li>• DM @DocuScout for private conversations</li>
                    <li>• @mention in channels to share with your team</li>
                  </>
                )}
                {channel.id === 'web' && (
                  <>
                    <li>• Click the mic icon to use voice input in the browser</li>
                    <li>• Use the Data Explorer for advanced queries</li>
                    <li>• All quotes sync across all channels in real-time</li>
                  </>
                )}
              </ul>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="border-t border-gray-200 p-4 flex items-center justify-between bg-gray-50">
          <p className="text-sm text-gray-600">
            Need more help? <a href="mailto:support@docuscout.com" className="text-blue-600 hover:underline font-semibold">Contact Support</a>
          </p>
          <button
            onClick={onClose}
            className="btn-primary"
          >
            Got It!
          </button>
        </div>
      </div>
    </div>
  );
}
