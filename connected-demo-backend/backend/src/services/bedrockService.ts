import {
  BedrockRuntimeClient,
  InvokeModelCommand,
} from '@aws-sdk/client-bedrock-runtime';
import { fromNodeProviderChain } from '@aws-sdk/credential-providers';
import { logger } from '../utils/logger';

const toEnvInt = (value: string | undefined, fallback: number, min: number, max: number): number => {
  const parsed = Number.parseInt(String(value || ''), 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
};

const BEDROCK_INVOKE_MAX_ATTEMPTS = toEnvInt(process.env.BEDROCK_INVOKE_MAX_ATTEMPTS, 3, 1, 8);
const BEDROCK_RETRY_BASE_DELAY_MS = toEnvInt(process.env.BEDROCK_RETRY_BASE_DELAY_MS, 450, 100, 5000);
const BEDROCK_RETRY_MAX_DELAY_MS = toEnvInt(process.env.BEDROCK_RETRY_MAX_DELAY_MS, 4000, 200, 30000);

const waitMs = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const getErrorText = (error: unknown): string => {
  if (error instanceof Error) {
    return `${error.name} ${error.message}`.toLowerCase();
  }
  return String(error || '').toLowerCase();
};

const isRetryableBedrockError = (error: unknown): boolean => {
  const text = getErrorText(error);
  return (
    text.includes('throttl') ||
    text.includes('rate') ||
    text.includes('too many requests') ||
    text.includes('429') ||
    text.includes('500') ||
    text.includes('502') ||
    text.includes('503') ||
    text.includes('504') ||
    text.includes('internalserver') ||
    text.includes('serviceunavailable') ||
    text.includes('modeltimeout') ||
    text.includes('timeout') ||
    text.includes('timed out') ||
    text.includes('network') ||
    text.includes('econnreset') ||
    text.includes('socket hang up') ||
    text.includes('no text content returned from bedrock')
  );
};

const extractTextFromContentBlock = (block: any): string => {
  if (!block || typeof block !== 'object') return '';
  if (typeof block.text === 'string' && block.text.trim()) return block.text;
  if (typeof block.output_text === 'string' && block.output_text.trim()) return block.output_text;
  if (Array.isArray(block.content)) {
    const nested = block.content
      .map((item: any) => extractTextFromContentBlock(item))
      .filter(Boolean)
      .join('\n\n')
      .trim();
    if (nested) return nested;
  }
  return '';
};

// Initialize Bedrock client with AWS credentials
const bedrockClient = new BedrockRuntimeClient({
  region: process.env.AWS_REGION || 'us-east-1',
  credentials: fromNodeProviderChain(),
});

// Simple completion method for business rules prompt
async function getCompletion({ prompt }: { prompt: string }): Promise<string> {
  // Use the generic invokeBedrockModel with a single user message
  const response = await invokeBedrockModel([
    { role: 'user', content: prompt }
  ], 2000);
  // Try to extract the text from the response
  if (response.content && response.content.length > 0) {
    return response.content[0].text;
  }
  throw new Error('No content returned from Bedrock');
}

export const bedrockService = {
  getCompletion,
};

export interface ClaudeAIResponse {
  message: string;
  intent?: string;
  action?: string;
  data?: any;
}

export interface BedrockMessageResponse {
  content: Array<{ type: string; text: string }>;
  model: string;
  usage: {
    input_tokens: number;
    output_tokens: number;
  };
}

/**
 * Generic invoke model function for AWS Bedrock
 * @param messages - Array of messages for the conversation
 * @param maxTokens - Maximum tokens to generate
 * @param system - Optional system prompt
 * @returns Bedrock response
 */
export async function invokeBedrockModel(
  messages: Array<{ role: string; content: string }>,
  maxTokens: number = 2000,
  system?: string,
  temperature: number = 0.7
): Promise<BedrockMessageResponse> {
  const payload = {
    anthropic_version: 'bedrock-2023-05-31',
    max_tokens: maxTokens,
    temperature,
    ...(system && { system }),
    messages,
  };

  const modelId = process.env.BEDROCK_MODEL_ID || 'anthropic.claude-3-5-sonnet-20241022-v2:0';
  // Permitir pasar inference profile ARN/ID por variable de entorno, robusto ante nombre truncado
  const inferenceProfileArn = process.env.BEDROCK_INFERENCE_PROFILE_ARN || process.env.BEDROCK_INFERENCE_PROFI || 'us.anthropic.claude-sonnet-4-5-20250929-v1:0';

  let lastError: unknown;
  for (let attempt = 1; attempt <= BEDROCK_INVOKE_MAX_ATTEMPTS; attempt += 1) {
    try {
      logger.info('Invoking Bedrock model', {
        modelId,
        messageCount: messages.length,
        maxTokens,
        attempt,
        maxAttempts: BEDROCK_INVOKE_MAX_ATTEMPTS,
      });

      const commandParams: any = {
        modelId,
        body: JSON.stringify(payload),
        contentType: 'application/json',
        accept: 'application/json',
      };
      if (typeof inferenceProfileArn === 'string' && inferenceProfileArn.length > 10) {
        commandParams.inferenceConfig = {
          profileId: inferenceProfileArn
        };
      }
      const command = new InvokeModelCommand(commandParams);

      const response = await bedrockClient.send(command);
      const responseBody = JSON.parse(new TextDecoder().decode(response.body));
      const contentBlocks = Array.isArray(responseBody.content) ? responseBody.content : [];
      const combinedText = contentBlocks
        .map((block: any) => extractTextFromContentBlock(block))
        .filter(Boolean)
        .join('\n\n')
        .trim();
      const hasTextContent = combinedText.length > 0;

      if (!hasTextContent) {
        throw new Error('No text content returned from Bedrock');
      }

      logger.info('Bedrock model invoked successfully', {
        modelId,
        inputTokens: responseBody.usage?.input_tokens,
        outputTokens: responseBody.usage?.output_tokens,
        attempt,
      });

      return {
        content: contentBlocks,
        model: responseBody.model || modelId,
        usage: responseBody.usage || { input_tokens: 0, output_tokens: 0 },
      };
    } catch (error) {
      lastError = error;
      const retryable = isRetryableBedrockError(error);
      const canRetry = retryable && attempt < BEDROCK_INVOKE_MAX_ATTEMPTS;

      logger.error('Error invoking Bedrock model', {
        error: error instanceof Error ? error.message : String(error),
        attempt,
        maxAttempts: BEDROCK_INVOKE_MAX_ATTEMPTS,
        retryable,
      });

      if (!canRetry) {
        throw error;
      }

      const delayMs = Math.min(BEDROCK_RETRY_MAX_DELAY_MS, BEDROCK_RETRY_BASE_DELAY_MS * attempt);
      await waitMs(delayMs);
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Bedrock invocation failed.');
}

/**
 * Process input with Claude AI via AWS Bedrock
 * @param input - The user's input text
 * @param channel - Communication channel (voice, sms, slack)
 * @param context - Additional context for the AI
 * @returns Processed AI response
 */
export async function processWithClaudeAI(
  input: string,
  channel: 'voice' | 'sms' | 'slack',
  context: any
): Promise<ClaudeAIResponse> {
  try {
    // Build system prompt based on channel
    const systemPrompt = buildSystemPrompt(channel, context);

    // Prepare the request payload for Claude via Bedrock
    const payload = {
      anthropic_version: 'bedrock-2023-05-31',
      max_tokens: channel === 'sms' ? 300 : 1024,
      temperature: 0.7,
      system: systemPrompt,
      messages: [
        {
          role: 'user',
          content: input,
        },
      ],
    };

    // Get model ID from environment or use default
    const modelId = process.env.BEDROCK_MODEL_ID || 'us.anthropic.claude-sonnet-4-5-20250929-v1:0';

    logger.info('Invoking Claude via AWS Bedrock', {
      modelId,
      channel,
      inputLength: input.length,
    });

    // Invoke the model through Bedrock
    const command = new InvokeModelCommand({
      modelId,
      body: JSON.stringify(payload),
      contentType: 'application/json',
      accept: 'application/json',
    });

    const response = await bedrockClient.send(command);

    // Parse the response
    const responseBody = JSON.parse(new TextDecoder().decode(response.body));

    // Extract text from response
    const content = responseBody.content[0];
    const messageText = content.type === 'text' ? content.text : '';

    // Parse intent and action from response
    const { message, intent, action, data } = parseAIResponse(messageText);

    logger.info('Claude AI response via Bedrock', {
      channel,
      intent,
      action,
      inputLength: input.length,
      outputLength: message.length,
      modelId,
    });

    return {
      message,
      intent,
      action,
      data,
    };
  } catch (error) {
    logger.error('Error calling Claude AI via Bedrock', { error, input });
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
