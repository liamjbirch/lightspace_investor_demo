import { processWithClaudeAI } from './bedrockService';
import { getUserByPhone } from './userService';
import { logger } from '../utils/logger';

export interface VoiceRequest {
  transcript: string;
  phoneNumber: string;
  callSid: string;
}

export interface VoiceResponse {
  message: string;
  action?: string;
  data?: any;
}

export async function processVoiceRequest(
  request: VoiceRequest
): Promise<VoiceResponse> {
  try {
    const { transcript, phoneNumber, callSid } = request;

    // Lookup user by phone number
    const user = await getUserByPhone(phoneNumber);

    // Build context for Claude AI
    const context = {
      channel: 'voice',
      user: {
        id: user?.id,
        name: user?.name || 'Unknown',
        phoneNumber,
      },
      transcript,
      callSid,
    };

    // Process with Claude AI
    const aiResponse = await processWithClaudeAI(
      transcript,
      'voice',
      context
    );

    // Log conversation
    await logConversation({
      userId: user?.id,
      channel: 'voice',
      input: transcript,
      output: aiResponse.message,
      intent: aiResponse.intent,
      metadata: {
        callSid,
        phoneNumber,
      },
    });

    return {
      message: aiResponse.message,
      action: aiResponse.action,
      data: aiResponse.data,
    };
  } catch (error) {
    logger.error('Error processing voice request', { error, request });
    return {
      message:
        'I\'m sorry, I encountered an error processing your request. ' +
        'Please try again or contact support if the problem persists.',
    };
  }
}

async function logConversation(data: any): Promise<void> {
  // TODO: Implement database logging
  logger.info('Conversation logged', data);
}
