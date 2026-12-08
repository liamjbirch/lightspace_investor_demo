import { Router, Request, Response } from 'express';
import {
  ConnectClient,
  StartOutboundVoiceContactCommand,
  StopContactCommand,
  DescribeContactCommand,
  GetCurrentMetricDataCommand,
  GetMetricDataCommand,
  ListPhoneNumbersCommand,
  ListContactFlowsCommand,
  ListQueuesCommand,
  DescribeInstanceCommand,
} from '@aws-sdk/client-connect';
import { SNSClient, PublishCommand } from '@aws-sdk/client-sns';
import { S3Client, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { logger } from '../utils/logger';
import { authenticate } from '../middleware/auth';

const router = Router();

// Initialize AWS clients
const connectClient = new ConnectClient({
  region: process.env.AWS_REGION || 'us-east-1',
});

const snsClient = new SNSClient({
  region: process.env.AWS_REGION || 'us-east-1',
});

const s3Client = new S3Client({
  region: process.env.AWS_REGION || 'us-east-1',
});

// Amazon Connect configuration
const CONNECT_CONFIG = {
  instanceId: process.env.CONNECT_INSTANCE_ID || '',
  instanceArn: process.env.CONNECT_INSTANCE_ARN || '',
  contactFlowId: process.env.CONNECT_CONTACT_FLOW_ID || '',
  phoneNumber: process.env.CONNECT_PHONE_NUMBER || '',
  queueId: process.env.CONNECT_QUEUE_ID || '',
  s3Bucket: process.env.CONNECT_S3_BUCKET || '',
};

/**
 * GET /api/connect/config
 * Get Amazon Connect configuration
 */
router.get('/config', authenticate, async (req: Request, res: Response) => {
  try {
    if (!CONNECT_CONFIG.instanceId) {
      return res.status(503).json({
        error: 'Amazon Connect not configured',
        message: 'Please configure Amazon Connect instance settings',
      });
    }

    // Get instance details
    const describeCommand = new DescribeInstanceCommand({
      InstanceId: CONNECT_CONFIG.instanceId,
    });
    const instance = await connectClient.send(describeCommand);

    res.json({
      instanceId: CONNECT_CONFIG.instanceId,
      instanceArn: instance.Instance?.Arn || CONNECT_CONFIG.instanceArn,
      phoneNumber: CONNECT_CONFIG.phoneNumber,
      region: process.env.AWS_REGION,
      contactFlowId: CONNECT_CONFIG.contactFlowId,
      queueId: CONNECT_CONFIG.queueId,
      status: instance.Instance?.InstanceStatus,
    });
  } catch (error: any) {
    logger.error('Get Connect config error', { error: error.message });
    res.status(500).json({
      error: 'Failed to get Connect configuration',
      message: error.message,
    });
  }
});

/**
 * PUT /api/connect/config
 * Update Amazon Connect configuration
 */
router.put('/config', authenticate, async (req: Request, res: Response) => {
  try {
    const { contactFlowId, queueId, phoneNumber } = req.body;

    // Update environment variables (in production, store in database)
    if (contactFlowId) CONNECT_CONFIG.contactFlowId = contactFlowId;
    if (queueId) CONNECT_CONFIG.queueId = queueId;
    if (phoneNumber) CONNECT_CONFIG.phoneNumber = phoneNumber;

    res.json({
      success: true,
      config: CONNECT_CONFIG,
    });
  } catch (error: any) {
    logger.error('Update Connect config error', { error: error.message });
    res.status(500).json({
      error: 'Failed to update Connect configuration',
      message: error.message,
    });
  }
});

/**
 * POST /api/connect/call/outbound
 * Start an outbound call
 */
router.post('/call/outbound', authenticate, async (req: Request, res: Response) => {
  try {
    const {
      destinationPhoneNumber,
      contactFlowId,
      sourcePhoneNumber,
      attributes = {},
      queueId,
    } = req.body;

    if (!destinationPhoneNumber) {
      return res.status(400).json({
        error: 'Missing required field: destinationPhoneNumber',
      });
    }

    const command = new StartOutboundVoiceContactCommand({
      InstanceId: CONNECT_CONFIG.instanceId,
      ContactFlowId: contactFlowId || CONNECT_CONFIG.contactFlowId,
      DestinationPhoneNumber: destinationPhoneNumber,
      SourcePhoneNumber: sourcePhoneNumber || CONNECT_CONFIG.phoneNumber,
      Attributes: attributes,
      QueueId: queueId || CONNECT_CONFIG.queueId,
    });

    const result = await connectClient.send(command);

    logger.info('Outbound call started', {
      contactId: result.ContactId,
      destination: destinationPhoneNumber,
    });

    res.json({
      success: true,
      contactId: result.ContactId,
      callId: result.ContactId,
    });
  } catch (error: any) {
    logger.error('Outbound call error', { error: error.message });
    res.status(500).json({
      error: 'Failed to start outbound call',
      message: error.message,
    });
  }
});

/**
 * GET /api/connect/call/:contactId
 * Get call details
 */
router.get('/call/:contactId', authenticate, async (req: Request, res: Response) => {
  try {
    const { contactId } = req.params;

    const command = new DescribeContactCommand({
      InstanceId: CONNECT_CONFIG.instanceId,
      ContactId: contactId,
    });

    const result = await connectClient.send(command);
    const contact = result.Contact;

    if (!contact) {
      return res.status(404).json({
        error: 'Contact not found',
      });
    }

    res.json({
      id: contact.Id,
      contactId: contact.Id,
      phoneNumber: contact.Channel === 'VOICE' ? 'N/A' : contact.InitiationMethod,
      direction: contact.InitiationMethod === 'INBOUND' ? 'inbound' : 'outbound',
      status: contact.AgentInfo?.ConnectedToAgentTimestamp ? 'connected' : 'initiated',
      timestamp: contact.InitiationTimestamp,
      queueTimestamp: contact.QueueInfo?.EnqueueTimestamp,
      metadata: contact.Attributes,
    });
  } catch (error: any) {
    logger.error('Get call details error', { error: error.message });
    res.status(500).json({
      error: 'Failed to get call details',
      message: error.message,
    });
  }
});

/**
 * GET /api/connect/calls
 * Get call history
 */
router.get('/calls', authenticate, async (req: Request, res: Response) => {
  try {
    const limit = parseInt(req.query.limit as string) || 50;

    // Get current metric data for recent calls
    const command = new GetCurrentMetricDataCommand({
      InstanceId: CONNECT_CONFIG.instanceId,
      Filters: {
        Channels: ['VOICE'],
        Queues: CONNECT_CONFIG.queueId ? [CONNECT_CONFIG.queueId] : undefined,
      },
      CurrentMetrics: [
        { Name: 'AGENTS_ONLINE', Unit: 'COUNT' },
        { Name: 'AGENTS_ON_CALL', Unit: 'COUNT' },
        { Name: 'CONTACTS_IN_QUEUE', Unit: 'COUNT' },
      ],
    });

    const result = await connectClient.send(command);

    // In production, fetch from database or S3
    res.json([]);
  } catch (error: any) {
    logger.error('Get call history error', { error: error.message });
    res.status(500).json({
      error: 'Failed to get call history',
      message: error.message,
    });
  }
});

/**
 * POST /api/connect/sms/send
 * Send SMS via SNS (integrated with Connect)
 */
router.post('/sms/send', authenticate, async (req: Request, res: Response) => {
  try {
    const { phoneNumber, message, quoteId } = req.body;

    if (!phoneNumber || !message) {
      return res.status(400).json({
        error: 'Missing required fields: phoneNumber, message',
      });
    }

    const command = new PublishCommand({
      PhoneNumber: phoneNumber,
      Message: message,
      MessageAttributes: {
        'AWS.SNS.SMS.SenderID': {
          DataType: 'String',
          StringValue: 'DocuScout',
        },
        'AWS.SNS.SMS.SMSType': {
          DataType: 'String',
          StringValue: 'Transactional',
        },
      },
    });

    const result = await snsClient.send(command);

    logger.info('SMS sent via Connect', {
      messageId: result.MessageId,
      phoneNumber,
      quoteId,
    });

    res.json({
      success: true,
      messageId: result.MessageId,
    });
  } catch (error: any) {
    logger.error('SMS send error', { error: error.message });
    res.status(500).json({
      error: 'Failed to send SMS',
      message: error.message,
    });
  }
});

/**
 * GET /api/connect/sms
 * Get SMS history
 */
router.get('/sms', authenticate, async (req: Request, res: Response) => {
  try {
    const limit = parseInt(req.query.limit as string) || 50;

    // In production, fetch from database
    res.json([]);
  } catch (error: any) {
    logger.error('Get SMS history error', { error: error.message });
    res.status(500).json({
      error: 'Failed to get SMS history',
      message: error.message,
    });
  }
});

/**
 * POST /api/connect/webhook/inbound-call
 * Handle inbound call webhook from Amazon Connect
 */
router.post('/webhook/inbound-call', async (req: Request, res: Response) => {
  try {
    const { contactId, phoneNumber, attributes } = req.body;

    logger.info('Inbound call received', {
      contactId,
      phoneNumber,
      attributes,
    });

    // Process inbound call (trigger AI, create quote, etc.)
    // This would integrate with your AI service

    res.json({
      success: true,
      message: 'Inbound call processed',
    });
  } catch (error: any) {
    logger.error('Inbound call webhook error', { error: error.message });
    res.status(500).json({
      error: 'Failed to process inbound call',
      message: error.message,
    });
  }
});

/**
 * POST /api/connect/webhook/inbound-sms
 * Handle inbound SMS webhook
 */
router.post('/webhook/inbound-sms', async (req: Request, res: Response) => {
  try {
    const { phoneNumber, message, messageId } = req.body;

    logger.info('Inbound SMS received', {
      messageId,
      phoneNumber,
      message,
    });

    // Process inbound SMS (trigger AI, create quote, etc.)

    res.json({
      success: true,
      message: 'Inbound SMS processed',
    });
  } catch (error: any) {
    logger.error('Inbound SMS webhook error', { error: error.message });
    res.status(500).json({
      error: 'Failed to process inbound SMS',
      message: error.message,
    });
  }
});

/**
 * GET /api/connect/test
 * Test Amazon Connect connection
 */
router.get('/test', authenticate, async (req: Request, res: Response) => {
  try {
    if (!CONNECT_CONFIG.instanceId) {
      return res.status(503).json({
        success: false,
        message: 'Amazon Connect not configured',
      });
    }

    const command = new DescribeInstanceCommand({
      InstanceId: CONNECT_CONFIG.instanceId,
    });

    const result = await connectClient.send(command);

    res.json({
      success: true,
      status: result.Instance?.InstanceStatus,
      instanceId: CONNECT_CONFIG.instanceId,
    });
  } catch (error: any) {
    logger.error('Connect test error', { error: error.message });
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

/**
 * GET /api/connect/status
 * Get Amazon Connect connection status
 */
router.get('/status', authenticate, async (req: Request, res: Response) => {
  try {
    if (!CONNECT_CONFIG.instanceId) {
      return res.json({
        connected: false,
      });
    }

    const command = new DescribeInstanceCommand({
      InstanceId: CONNECT_CONFIG.instanceId,
    });

    const result = await connectClient.send(command);

    res.json({
      connected: result.Instance?.InstanceStatus === 'ACTIVE',
      instanceId: CONNECT_CONFIG.instanceId,
      phoneNumber: CONNECT_CONFIG.phoneNumber,
      region: process.env.AWS_REGION,
      status: result.Instance?.InstanceStatus,
    });
  } catch (error: any) {
    logger.error('Connect status error', { error: error.message });
    res.json({
      connected: false,
    });
  }
});

/**
 * GET /api/connect/stats
 * Get Amazon Connect statistics
 */
router.get('/stats', authenticate, async (req: Request, res: Response) => {
  try {
    // Get current metrics
    const currentMetricsCommand = new GetCurrentMetricDataCommand({
      InstanceId: CONNECT_CONFIG.instanceId,
      Filters: {
        Channels: ['VOICE'],
        Queues: CONNECT_CONFIG.queueId ? [CONNECT_CONFIG.queueId] : undefined,
      },
      CurrentMetrics: [
        { Name: 'AGENTS_ONLINE', Unit: 'COUNT' },
        { Name: 'AGENTS_ON_CALL', Unit: 'COUNT' },
        { Name: 'CONTACTS_IN_QUEUE', Unit: 'COUNT' },
      ],
    });

    const currentMetrics = await connectClient.send(currentMetricsCommand);

    // In production, calculate these from historical data
    res.json({
      callsToday: 0,
      callsThisWeek: 0,
      smsToday: 0,
      smsThisWeek: 0,
      averageCallDuration: 0,
      successRate: 95,
      agentsOnline: currentMetrics.MetricResults?.[0]?.Collections?.[0]?.Value || 0,
      agentsOnCall: currentMetrics.MetricResults?.[1]?.Collections?.[0]?.Value || 0,
      contactsInQueue: currentMetrics.MetricResults?.[2]?.Collections?.[0]?.Value || 0,
    });
  } catch (error: any) {
    logger.error('Connect stats error', { error: error.message });
    res.status(500).json({
      error: 'Failed to get Connect statistics',
      message: error.message,
    });
  }
});

export default router;
