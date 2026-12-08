import { processWithClaudeAI } from './bedrockService';
import { getUserByPhone } from './userService';
import { logger } from '../utils/logger';

export interface SMSRequest {
  message: string;
  phoneNumber: string;
  messageSid: string;
}

export interface SMSResponse {
  message: string;
  action?: string;
  data?: any;
}

export async function processSMSRequest(
  request: SMSRequest
): Promise<SMSResponse> {
  try {
    const { message, phoneNumber, messageSid } = request;

    // Lookup user by phone number
    const user = await getUserByPhone(phoneNumber);

    // Build context for Claude AI
    const context = {
      channel: 'sms',
      user: {
        id: user?.id,
        name: user?.name || 'Unknown',
        phoneNumber,
      },
      message,
      messageSid,
    };

    // Process with Claude AI
    const aiResponse = await processWithClaudeAI(
      message,
      'sms',
      context
    );

    // Format response for SMS (max 1600 chars)
    let responseMessage = aiResponse.message;
    if (responseMessage.length > 1600) {
      responseMessage = responseMessage.substring(0, 1597) + '...';
    }

    // Log conversation
    await logConversation({
      userId: user?.id,
      channel: 'sms',
      input: message,
      output: responseMessage,
      intent: aiResponse.intent,
      metadata: {
        messageSid,
        phoneNumber,
      },
    });

    return {
      message: responseMessage,
      action: aiResponse.action,
      data: aiResponse.data,
    };
  } catch (error) {
    logger.error('Error processing SMS request', { error, request });
    return {
      message:
        '❌ Sorry, I encountered an error. Please try again or reply HELP for assistance.',
    };
  }
}

async function logConversation(data: any): Promise<void> {
  // TODO: Implement database logging
  logger.info('Conversation logged', data);
}
