/**
 * AI-powered Text Operations API
 *
 * Provides AI-assisted text editing, generation, and analysis
 */

import { Router, Request, Response } from 'express';
import { logger } from '../utils/logger';
import { createError } from '../middleware/errorHandler';
import { validate } from '../middleware/validation';
import { z } from 'zod';
import { invokeBedrockModel } from '../services/bedrockService';

const router = Router();

const isTransientAiError = (error: unknown): boolean => {
  const text = error instanceof Error
    ? `${error.name} ${error.message}`.toLowerCase()
    : String(error || '').toLowerCase();

  return (
    text.includes('throttl') ||
    text.includes('rate limit') ||
    text.includes('too many requests') ||
    text.includes('429') ||
    text.includes('500') ||
    text.includes('502') ||
    text.includes('503') ||
    text.includes('504') ||
    text.includes('internalserver') ||
    text.includes('service unavailable') ||
    text.includes('timeout') ||
    text.includes('timed out') ||
    text.includes('network') ||
    text.includes('econnreset') ||
    text.includes('socket hang up') ||
    text.includes('no response from ai') ||
    text.includes('no text content returned from bedrock')
  );
};

const extractTextFromBlock = (block: any): string => {
  if (!block || typeof block !== 'object') return '';
  if (typeof block.text === 'string' && block.text.trim()) return block.text;
  if (typeof block.output_text === 'string' && block.output_text.trim()) return block.output_text;
  if (Array.isArray(block.content)) {
    return block.content
      .map((item: any) => extractTextFromBlock(item))
      .filter(Boolean)
      .join('\n\n')
      .trim();
  }
  return '';
};

/**
 * Validation schemas
 */
const editTextSchema = z.object({
  text: z.string().min(1, 'Text is required').max(10000),
  editInstructions: z.string().min(1, 'Edit instructions are required').max(1000),
  context: z.object({
    from: z.string().optional(),
    subject: z.string().optional(),
    originalBody: z.string().optional(),
  }).optional(),
});

/**
 * POST /api/ai/edit-text
 * Edit text based on user instructions using Claude AI
 */
router.post(
  '/edit-text',
  validate(editTextSchema),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { text, editInstructions, context } = req.body;

      logger.info('AI text edit requested', {
        textLength: text.length,
        instructions: editInstructions,
        hasContext: !!context,
      });

      // Build the AI prompt
      let prompt = `You are an AI assistant helping to edit an email reply. The user has written a draft and wants you to REWRITE it based on their specific instructions.

Original Draft:
"""
${text}
"""

User's Edit Instructions:
"""
${editInstructions}
"""
`;

      if (context) {
        prompt += `
Email Context:
- From: ${context.from || 'N/A'}
- Subject: ${context.subject || 'N/A'}

`;
      }

      prompt += `
CRITICAL: You must REWRITE the entire email according to the user's instructions. Do NOT just append or add to the original. REGENERATE a completely new version.

Important guidelines:

1. FOLLOW THE INSTRUCTIONS EXACTLY - This is the most important rule. If they say:
   - "Make it shorter" → Rewrite with fewer words
   - "Make it more formal" → Rewrite in formal tone
   - "Add pricing details" → Rewrite and include pricing
   - "Make it friendlier" → Rewrite in friendly tone

2. COMPLETELY REWRITE the email, don't just modify parts
3. Maintain professional email etiquette unless instructed otherwise
4. Keep the appropriate tone based on instructions
5. Preserve any critical information from the original draft
6. Fix any grammar or spelling errors
7. Return ONLY the completely rewritten email, no explanations or commentary

Now rewrite the entire email based on the instructions above:

Edited Reply:`;

      // Call Claude AI via AWS Bedrock
      const message = await invokeBedrockModel(
        [{
          role: 'user',
          content: prompt,
        }],
        2000,
        undefined,
        0.7
      );

      // Extract the edited text
      const editedText = message.content
        .filter((block) => block.type === 'text')
        .map((block) => block.text)
        .join('\n\n')
        .trim();

      if (!editedText) {
        throw new Error('No response from AI');
      }

      logger.info('AI text edit completed', {
        originalLength: text.length,
        editedLength: editedText.length,
      });

      res.json({
        success: true,
        editedText,
        metadata: {
          model: message.model,
          tokensUsed: {
            input: message.usage.input_tokens,
            output: message.usage.output_tokens,
          },
        },
      });
    } catch (error) {
      logger.error('AI text edit error', {
        error: error instanceof Error ? error.message : 'Unknown error',
      });

      res.status(500).json({
        success: false,
        error: 'AI service error',
        message: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }
);

/**
 * POST /api/ai/generate-reply
 * Generate a complete email reply based on the original message
 */
router.post(
  '/generate-reply',
  validate(z.object({
    originalMessage: z.object({
      from: z.string(),
      subject: z.string(),
      body: z.string(),
    }),
    tone: z.enum(['professional', 'friendly', 'formal', 'casual']).default('professional'),
    additionalContext: z.string().optional(),
  })),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { originalMessage, tone, additionalContext } = req.body;

      logger.info('AI reply generation requested', {
        subject: originalMessage.subject,
        tone,
      });

      const prompt = `You are an AI assistant helping to draft an email reply.

Original Email:
From: ${originalMessage.from}
Subject: ${originalMessage.subject}

Body:
"""
${originalMessage.body}
"""

${additionalContext ? `Additional Context:\n${additionalContext}\n` : ''}
Requested Tone: ${tone}

Please generate a ${tone} reply to this email. Guidelines:

1. Address the sender appropriately
2. Acknowledge their message/request
3. Provide a helpful, clear response
4. Maintain a ${tone} tone throughout
5. End with an appropriate closing
6. Return ONLY the email body, no subject line or headers

Reply:`;

      const message = await invokeBedrockModel(
        [{
          role: 'user',
          content: prompt,
        }],
        2000,
        undefined,
        0.7
      );

      const replyText = message.content
        .filter((block) => block.type === 'text')
        .map((block) => block.text)
        .join('\n\n')
        .trim();

      if (!replyText) {
        throw new Error('No response from AI');
      }

      logger.info('AI reply generated', {
        length: replyText.length,
      });

      res.json({
        success: true,
        replyText,
        metadata: {
          model: message.model,
          tokensUsed: {
            input: message.usage.input_tokens,
            output: message.usage.output_tokens,
          },
        },
      });
    } catch (error) {
      logger.error('AI reply generation error', {
        error: error instanceof Error ? error.message : 'Unknown error',
      });

      res.status(500).json({
        success: false,
        error: 'AI service error',
        message: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }
);

/**
 * POST /api/bedrock
 * Generic endpoint for Bedrock AI text generation
 * Used by frontend services for various AI tasks
 */
const bedrockSchema = z.object({
  prompt: z.string().min(1).max(50000),
  taskType: z.enum([
    'email_rewrite',
    'quote_generation',
    'voice_command',
    'quick_reply',
    'complex_analysis'
  ]).optional(),
  maxTokens: z.number().min(100).max(4096).optional(),
  temperature: z.number().min(0).max(1).optional(),
});

router.post(
  '/bedrock',
  validate(bedrockSchema),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { prompt, maxTokens = 2048, temperature = 0.7, taskType } = req.body;
      const promptPreview = String(prompt || '').slice(0, 180).replace(/\s+/g, ' ').trim();

      // API Gateway hard-limits integration to ~29s. Keep quote_generation bounded.
      const effectiveMaxTokens = taskType === 'quote_generation'
        ? Math.min(maxTokens, 600)
        : maxTokens;

      logger.info('Bedrock AI request', {
        promptLength: prompt.length,
        maxTokens: effectiveMaxTokens,
        temperature,
        taskType,
        userId: req.user?.id,
        userEmail: req.user?.email,
        userRole: req.user?.role,
        path: req.path,
        method: req.method,
        promptPreview,
      });

      // Call Claude AI via AWS Bedrock
      const message = await invokeBedrockModel(
        [{
          role: 'user',
          content: prompt,
        }],
        effectiveMaxTokens,
        undefined,
        temperature
      );

      // Extract the text response
      const text = (Array.isArray(message.content) ? message.content : [])
        .map((block) => extractTextFromBlock(block))
        .filter(Boolean)
        .join('\n\n')
        .trim();

      if (!text) {
        throw new Error('No response from AI');
      }

      logger.info('Bedrock AI response generated', {
        responseLength: text.length,
        tokensUsed: message.usage.input_tokens + message.usage.output_tokens,
        userId: req.user?.id,
        userEmail: req.user?.email,
        taskType,
      });

      res.json({
        success: true,
        text,
        model: message.model,
        usage: {
          input_tokens: message.usage.input_tokens,
          output_tokens: message.usage.output_tokens,
        },
      });
    } catch (error) {
      const transient = isTransientAiError(error);
      logger.error('Bedrock AI error', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId: req.user?.id,
        userEmail: req.user?.email,
        transient,
      });

      res.status(transient ? 503 : 500).json({
        success: false,
        error: 'AI service error',
        message: transient
          ? 'AI service is temporarily unavailable. Please retry.'
          : (error instanceof Error ? error.message : 'Unknown error'),
      });
    }
  }
);

export default router;
