import Anthropic from '@anthropic-ai/sdk';
import { logger } from '../utils/logger';

const anthropic = new Anthropic({
  apiKey: process.env.CLAUDE_API_KEY,
});

export interface ClaudeAIResponse {
  message: string;
  intent?: string;
  action?: string;
  data?: any;
}

export async function processWithClaudeAI(
  input: string,
  channel: 'voice' | 'sms' | 'slack',
  context: any
): Promise<ClaudeAIResponse> {
  try {
    // Build system prompt based on channel
    const systemPrompt = buildSystemPrompt(channel, context);

    // Call Claude AI
    const response = await (anthropic as any).messages.create({
      model: process.env.CLAUDE_MODEL || 'claude-sonnet-4-5-20250929',
      max_tokens: channel === 'sms' ? 300 : 1024,
      temperature: 0.7,
      system: systemPrompt,
      messages: [
        {
          role: 'user',
          content: input,
        },
      ],
    });

    // Extract text from response
    const content = response.content[0];
    const messageText = content.type === 'text' ? content.text : '';

    // Parse intent and action from response
    const { message, intent, action, data } = parseAIResponse(messageText);

    logger.info('Claude AI response', {
      channel,
      intent,
      action,
      inputLength: input.length,
      outputLength: message.length,
    });

    return {
      message,
      intent,
      action,
      data,
    };
  } catch (error) {
    logger.error('Error calling Claude AI', { error, input });
    throw error;
  }
}

function buildSystemPrompt(channel: string, context: any): string {
  const basePrompt = `You are the DocuScout AI Assistant. You help sales teams create quotes, manage products, and track sales performance.

You are communicating via ${channel.toUpperCase()}.

Context:
- User: ${context.user?.name || 'Unknown User'}
- User ID: ${context.user?.id || 'guest'}

Your capabilities:
1. Create quotes (parse customer name, products, quantities)
2. Check quote status (lookup by ID)
3. Search products (by name or SKU)
4. Provide pricing information
5. List recent quotes
6. Send quotes to customers

Guidelines:
- Be concise and professional
- Use clear, actionable language
- Always confirm understood information
- Ask clarifying questions if needed
- Provide quote IDs for reference`;

  // Channel-specific adjustments
  if (channel === 'voice') {
    return basePrompt + `

Voice-specific instructions:
- Speak naturally, as if having a phone conversation
- Spell out IDs and SKUs clearly (e.g., "Q dash one two three four five")
- Keep responses under 50 words
- Don't use emojis or special characters
- End with a question to continue the conversation`;
  }

  if (channel === 'sms') {
    return basePrompt + `

SMS-specific instructions:
- Be extremely concise (max 160 chars preferred)
- Use emojis sparingly for visual cues (✅ ❌ 📋 💰)
- Format with line breaks for readability
- Include next action hints
- Use CAPS for emphasis on key info`;
  }

  if (channel === 'slack') {
    return basePrompt + `

Slack-specific instructions:
- Use Slack markdown formatting (*bold*, _italic_, \`code\`)
- Structure with bullet points and sections
- Include actionable buttons/commands in responses
- Use emojis for context (🎉 ⚠️ 📊 ✅)
- Mention users with @username when relevant`;
  }

  return basePrompt;
}

function parseAIResponse(response: string): ClaudeAIResponse {
  // Try to extract structured data from response
  // Look for JSON blocks or special markers

  let message = response;
  let intent: string | undefined;
  let action: string | undefined;
  let data: any;

  // Check for JSON at end of response (e.g., "Here's your quote: {...}")
  const jsonMatch = response.match(/```json\n(.*?)\n```/s);
  if (jsonMatch) {
    try {
      data = JSON.parse(jsonMatch[1]);
      message = response.replace(jsonMatch[0], '').trim();
    } catch (e) {
      // Invalid JSON, ignore
    }
  }

  // Infer intent from response content
  if (response.toLowerCase().includes('created') && response.toLowerCase().includes('quote')) {
    intent = 'create_quote';
    action = 'quote_created';
  } else if (response.toLowerCase().includes('status') || response.toLowerCase().includes('found')) {
    intent = 'check_status';
    action = 'status_retrieved';
  } else if (response.toLowerCase().includes('product') || response.toLowerCase().includes('price')) {
    intent = 'product_info';
    action = 'product_retrieved';
  } else if (response.toLowerCase().includes('sent')) {
    intent = 'send_quote';
    action = 'quote_sent';
  }

  return {
    message,
    intent,
    action,
    data,
  };
}
