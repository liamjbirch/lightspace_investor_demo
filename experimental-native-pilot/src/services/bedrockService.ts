/**
 * AWS Bedrock Service (Client-side)
 * Calls secure backend API instead of making direct AWS calls
 * This keeps AWS credentials safe on the server side
 */

import { getApiBaseUrl } from '../utils/env';

interface BedrockRequest {
  prompt: string;
  taskType?: 'email_rewrite' | 'quote_generation' | 'voice_command' | 'quick_reply' | 'complex_analysis';
  maxTokens?: number;
  temperature?: number;
}

interface BedrockResponse {
  text: string;
  error?: string;
}

export class BedrockService {
  private apiEndpoint: string;

  constructor() {
    // Use backend API endpoint - under /api/ai route
    const baseUrl = getApiBaseUrl();
    this.apiEndpoint = `${baseUrl}/ai/bedrock`;
  }

  /**
   * Call secure backend API to generate text with AWS Bedrock
   */
  async generateText(request: BedrockRequest): Promise<BedrockResponse> {
    try {
      console.log('🔒 Calling secure Bedrock API...', {
        taskType: request.taskType,
        promptLength: request.prompt.length,
      });

      const accessToken = localStorage.getItem('accessToken');
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };

      if (accessToken) {
        headers.Authorization = `Bearer ${accessToken}`;
      }

      const response = await fetch(this.apiEndpoint, {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify({
          prompt: request.prompt,
          taskType: request.taskType ?? 'email_rewrite',
          maxTokens: request.maxTokens ?? 2048,
          temperature: request.temperature ?? 0.7,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => null);
        const fallbackText = !errorData ? await response.text().catch(() => '') : '';
        const validationDetails = Array.isArray(errorData?.errors)
          ? errorData.errors
              .map((item: { field?: string; message?: string }) => `${item.field || 'request'}: ${item.message || 'Invalid value'}`)
              .join(', ')
          : '';
        const backendError = validationDetails || errorData?.error || errorData?.message || fallbackText || 'Unknown error';
        console.error('❌ Bedrock API Error:', {
          status: response.status,
          error: backendError,
        });

        // Provide specific error messages
        if (response.status === 401) {
          throw new Error('Your session has expired. Please sign in again and retry AI Quote.');
        } else if (response.status === 503) {
          throw new Error('AI service is temporarily unavailable. Retrying...');
        } else if (response.status === 500) {
          const normalized = String(backendError || '').toLowerCase();
          if (normalized.includes('ai service error') || normalized.includes('no response from ai')) {
            throw new Error('AI service is temporarily unavailable. Retrying...');
          }
          throw new Error(backendError || 'Server error occurred');
        } else if (response.status === 504) {
          throw new Error('AI request timed out. Please try again with a shorter request.');
        } else if (response.status === 429) {
          throw new Error('Rate limit exceeded. Please wait a moment and try again.');
        } else if (response.status === 400) {
          throw new Error(backendError || 'Invalid request. Please try again.');
        } else {
          throw new Error(`API error (${response.status}): ${backendError}`);
        }
      }

      const data = await response.json();

      if (!data.text) {
        throw new Error('Unexpected response format from API');
      }

      console.log('✅ Bedrock API Success:', {
        responseLength: data.text.length,
        model: data.model,
      });

      return {
        text: data.text.trim()
      };

    } catch (error) {
      if (error instanceof Error) {
        return {
          text: '',
          error: error.message
        };
      }
      return {
        text: '',
        error: 'Unknown error occurred'
      };
    }
  }

  /**
   * Rewrite an email based on user instructions
   */
  async rewriteEmail(params: {
    currentDraft: string;
    instruction: string;
    recipientName: string;
    subject: string;
    originalEmail: string;
    senderName?: string;
    senderEmail?: string;
  }): Promise<string> {
    const { currentDraft, instruction, recipientName, subject, originalEmail, senderName, senderEmail } = params;

    // Extract sender's first name for signature
    const firstName = senderName ? senderName.split(' ')[0] : (senderEmail ? senderEmail.split('@')[0] : 'Your name');

    const prompt = `You are an expert email writing assistant. Your job is to rewrite emails EXACTLY according to the user's specific instructions.

CONTEXT:
Original email we received:
From: ${recipientName}
Subject: ${subject}
Body: ${originalEmail.substring(0, 800)}

CURRENT DRAFT REPLY:
${currentDraft}

SENDER INFORMATION (person writing the reply):
Name: ${senderName || 'Not provided'}
Email: ${senderEmail || 'Not provided'}
Signature name to use: ${firstName}

USER'S INSTRUCTION:
"${instruction}"

CRITICAL TASK:
Rewrite the email draft to PRECISELY match the user's instruction. Pay extremely close attention:

- If they say "make it shorter", reduce length by at least 40-50%
- If they say "make it more formal", use formal business language (Dear, Sincerely, no contractions)
- If they say "make it friendlier", use warm, casual language (Hi, Best regards, use contractions)
- If they say "add X", ensure X is prominently included
- If they say "remove Y", completely eliminate Y
- If they say "make it professional", use business-appropriate tone and structure
- If they say "make it urgent", convey time-sensitivity and priority
- If they say "be apologetic", include sincere apologies
- If they say "add more details", expand significantly with relevant information

RULES:
1. FOLLOW THE USER'S INSTRUCTION EXACTLY - this is paramount
2. Keep proper email structure: greeting, body, closing
3. Use recipient name: ${recipientName}
4. Reference subject appropriately: "${subject}"
5. Return ONLY the email - no preamble, no explanations
6. Start with the greeting immediately (e.g., "Dear ${recipientName}," or "Hi ${recipientName},")
7. IMPORTANT: Sign the email with "${firstName}" or "Best regards,\n${firstName}" - NOT "[Your Name]" or any placeholder
8. Use the sender's actual name (${firstName}) in the signature

Write the rewritten email now:`;

    const response = await this.generateText({
      prompt,
      taskType: 'email_rewrite',
      maxTokens: 2048,
      temperature: 0.7
    });

    if (response.error) {
      throw new Error(response.error);
    }

    // Clean up AI meta-commentary
    let editedText = response.text
      .replace(/^Here is the rewritten email:?\s*/i, '')
      .replace(/^Here's the rewritten email:?\s*/i, '')
      .replace(/^Rewritten email:?\s*/i, '')
      .replace(/^Email:?\s*/i, '')
      .trim();

    return editedText;
  }

  /**
   * Generate a quote from voice or email input
   */
  async generateQuote(params: {
    context: string;
    customerInfo: string;
    requirements: string;
  }): Promise<string> {
    const { context, customerInfo, requirements } = params;

    const prompt = `You are an expert sales quote generator. Generate a professional, detailed quote based on the following information:

CONTEXT:
${context}

CUSTOMER INFORMATION:
${customerInfo}

REQUIREMENTS:
${requirements}

Generate a comprehensive quote that includes:
1. Professional greeting
2. Summary of requirements
3. Detailed line items with pricing
4. Terms and conditions
5. Validity period
6. Professional closing

Return ONLY the quote text, ready to send to the customer.`;

    const response = await this.generateText({
      prompt,
      taskType: 'quote_generation',
      maxTokens: 4096,
      temperature: 0.5
    });

    if (response.error) {
      throw new Error(response.error);
    }

    return response.text;
  }
}

// Singleton instance
let bedrockServiceInstance: BedrockService | null = null;

export function getBedrockService(): BedrockService {
  if (!bedrockServiceInstance) {
    bedrockServiceInstance = new BedrockService();
  }
  return bedrockServiceInstance;
}
