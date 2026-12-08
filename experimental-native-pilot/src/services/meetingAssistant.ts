import type { CalendarEvent } from './calendarService';

export interface TranscriptSegment {
  speaker: string;
  text: string;
  timestamp: Date;
  confidence: number;
}

export interface MeetingRecording {
  eventId: string;
  startTime: Date;
  endTime?: Date;
  transcript: TranscriptSegment[];
  audioUrl?: string;
  videoUrl?: string;
  status: 'recording' | 'processing' | 'completed' | 'failed';
}

export interface ConversationAnalytics {
  speakerTimePercentages: Record<string, number>;
  questionsAsked: number;
  positiveSignals: number;
  concernsRaised: number;
  talkToListenRatio: number;
  engagementScore: number;
}

export interface RealTimeAlert {
  id: string;
  timestamp: Date;
  type: 'objection' | 'interest' | 'competitor_mentioned' | 'price_concern' | 'ready_to_buy';
  message: string;
  context: string;
  suggestedResponse?: string;
}

class MeetingAssistantService {
  private activeRecordings: Map<string, MeetingRecording> = new Map();
  private realTimeAlerts: RealTimeAlert[] = [];

  // ===== Meeting Recording =====
  async startRecording(event: CalendarEvent): Promise<MeetingRecording> {
    const recording: MeetingRecording = {
      eventId: event.id,
      startTime: new Date(),
      transcript: [],
      status: 'recording'
    };

    this.activeRecordings.set(event.id, recording);

    // In production, this would:
    // 1. Use Zoom/Meet/Teams API to join the meeting
    // 2. Start audio/video recording
    // 3. Enable real-time transcription
    // 4. Set up speaker identification

    // Simulate the bot joining
    console.log(`Meeting Assistant joined: ${event.meetingLink}`);

    // Start real-time transcription simulation
    this.simulateRealTimeTranscription(event.id);

    return recording;
  }

  async stopRecording(eventId: string): Promise<MeetingRecording | null> {
    const recording = this.activeRecordings.get(eventId);
    if (!recording) return null;

    recording.endTime = new Date();
    recording.status = 'processing';

    // In production, this would:
    // 1. Stop the recording
    // 2. Upload audio/video to storage
    // 3. Run AI processing on full transcript
    // 4. Generate summary and insights

    // Simulate processing
    await new Promise(resolve => setTimeout(resolve, 2000));
    recording.status = 'completed';

    return recording;
  }

  getRecording(eventId: string): MeetingRecording | undefined {
    return this.activeRecordings.get(eventId);
  }

  // ===== Real-Time Transcription =====
  private simulateRealTimeTranscription(eventId: string): void {
    // In production, this would connect to live transcription service
    // For demo purposes, we'll just show the structure

    const recording = this.activeRecordings.get(eventId);
    if (!recording) return;

    // Simulate receiving transcription chunks
    const exampleSegments: TranscriptSegment[] = [
      {
        speaker: 'Customer',
        text: 'Thanks for taking the time to meet with us today.',
        timestamp: new Date(),
        confidence: 0.95
      },
      {
        speaker: 'Sales Rep',
        text: 'Of course! I\'m excited to learn more about your needs.',
        timestamp: new Date(),
        confidence: 0.93
      }
    ];

    // Process each segment for real-time alerts
    exampleSegments.forEach(segment => {
      this.analyzeSegmentForAlerts(segment);
    });
  }

  addTranscriptSegment(eventId: string, segment: TranscriptSegment): void {
    const recording = this.activeRecordings.get(eventId);
    if (!recording) return;

    recording.transcript.push(segment);
    this.analyzeSegmentForAlerts(segment);
  }

  // ===== Real-Time Alerts =====
  private analyzeSegmentForAlerts(segment: TranscriptSegment): void {
    const text = segment.text.toLowerCase();

    // Detect competitor mentions
    const competitors = ['salesforce', 'hubspot', 'pipedrive', 'zoho'];
    const mentionedCompetitor = competitors.find(comp => text.includes(comp));
    if (mentionedCompetitor) {
      this.createAlert({
        type: 'competitor_mentioned',
        message: `Competitor "${mentionedCompetitor}" mentioned`,
        context: segment.text,
        suggestedResponse: `Acknowledge their consideration and highlight our unique value: faster implementation, better support, or specific features they need.`
      });
    }

    // Detect price concerns
    if (text.includes('expensive') || text.includes('cost') || text.includes('budget') ||
        text.includes('too much') || text.includes('pricing')) {
      this.createAlert({
        type: 'price_concern',
        message: 'Price concern detected',
        context: segment.text,
        suggestedResponse: 'Focus on ROI and value. Ask about their current costs and pain points. Offer flexible payment terms.'
      });
    }

    // Detect buying signals
    if (text.includes('when can we start') || text.includes('next steps') ||
        text.includes('let\'s move forward') || text.includes('sounds good')) {
      this.createAlert({
        type: 'ready_to_buy',
        message: 'Strong buying signal detected!',
        context: segment.text,
        suggestedResponse: 'Great! Outline clear next steps: contract review, implementation timeline, and kickoff date.'
      });
    }

    // Detect objections
    const objectionPhrases = ['concerned about', 'not sure', 'worried', 'hesitant', 'problem with'];
    if (objectionPhrases.some(phrase => text.includes(phrase))) {
      this.createAlert({
        type: 'objection',
        message: 'Potential objection raised',
        context: segment.text,
        suggestedResponse: 'Listen fully, acknowledge the concern, ask clarifying questions, then address with specific examples.'
      });
    }

    // Detect high interest
    if (text.includes('love this') || text.includes('exactly what we need') ||
        text.includes('perfect') || text.includes('impressed')) {
      this.createAlert({
        type: 'interest',
        message: 'High interest signal!',
        context: segment.text,
        suggestedResponse: 'Reinforce the positive momentum. Ask what specific features resonate most.'
      });
    }
  }

  private createAlert(alertData: Omit<RealTimeAlert, 'id' | 'timestamp'>): void {
    const alert: RealTimeAlert = {
      id: this.generateId(),
      timestamp: new Date(),
      ...alertData
    };

    this.realTimeAlerts.push(alert);

    // Keep only last 20 alerts
    if (this.realTimeAlerts.length > 20) {
      this.realTimeAlerts.shift();
    }
  }

  getRecentAlerts(count: number = 10): RealTimeAlert[] {
    return this.realTimeAlerts.slice(-count).reverse();
  }

  clearAlerts(): void {
    this.realTimeAlerts = [];
  }

  // ===== Conversation Analytics =====
  analyzeConversation(recording: MeetingRecording): ConversationAnalytics {
    const transcript = recording.transcript;
    if (transcript.length === 0) {
      return {
        speakerTimePercentages: {},
        questionsAsked: 0,
        positiveSignals: 0,
        concernsRaised: 0,
        talkToListenRatio: 0,
        engagementScore: 0
      };
    }

    // Calculate speaker time
    const speakerSegments: Record<string, number> = {};
    transcript.forEach(segment => {
      speakerSegments[segment.speaker] = (speakerSegments[segment.speaker] || 0) + 1;
    });

    const totalSegments = transcript.length;
    const speakerTimePercentages: Record<string, number> = {};
    Object.keys(speakerSegments).forEach(speaker => {
      speakerTimePercentages[speaker] = (speakerSegments[speaker] / totalSegments) * 100;
    });

    // Count questions
    const questionsAsked = transcript.filter(seg =>
      seg.text.includes('?') ||
      seg.text.toLowerCase().startsWith('how') ||
      seg.text.toLowerCase().startsWith('what') ||
      seg.text.toLowerCase().startsWith('why') ||
      seg.text.toLowerCase().startsWith('when') ||
      seg.text.toLowerCase().startsWith('where')
    ).length;

    // Count positive signals
    const positiveWords = ['great', 'love', 'perfect', 'excellent', 'exactly', 'yes'];
    const positiveSignals = transcript.filter(seg =>
      positiveWords.some(word => seg.text.toLowerCase().includes(word))
    ).length;

    // Count concerns
    const concernWords = ['concern', 'worry', 'problem', 'issue', 'not sure', 'hesitant'];
    const concernsRaised = transcript.filter(seg =>
      concernWords.some(word => seg.text.toLowerCase().includes(word))
    ).length;

    // Calculate talk-to-listen ratio (for sales rep)
    const salesRepPercentage = speakerTimePercentages['Sales Rep'] || 0;
    const customerPercentage = speakerTimePercentages['Customer'] || 0;
    const talkToListenRatio = customerPercentage > 0 ? salesRepPercentage / customerPercentage : 0;

    // Calculate engagement score (0-100)
    let engagementScore = 50; // Base score

    // Good: Customer talks more (ideal ratio around 70/30)
    if (customerPercentage > 60 && customerPercentage < 80) {
      engagementScore += 20;
    }

    // Good: Multiple questions asked (shows interest)
    if (questionsAsked > 5) {
      engagementScore += 15;
    }

    // Good: Positive signals
    engagementScore += Math.min(positiveSignals * 2, 15);

    // Bad: Too many concerns
    engagementScore -= concernsRaised * 3;

    // Clamp between 0-100
    engagementScore = Math.max(0, Math.min(100, engagementScore));

    return {
      speakerTimePercentages,
      questionsAsked,
      positiveSignals,
      concernsRaised,
      talkToListenRatio,
      engagementScore
    };
  }

  // ===== AI-Generated Meeting Notes =====
  generateMeetingNotes(recording: MeetingRecording): string {
    const analytics = this.analyzeConversation(recording);
    const duration = recording.endTime
      ? Math.round((recording.endTime.getTime() - recording.startTime.getTime()) / 60000)
      : 0;

    let notes = `# Meeting Notes\n\n`;
    notes += `**Date:** ${recording.startTime.toLocaleString()}\n`;
    notes += `**Duration:** ${duration} minutes\n\n`;

    notes += `## Conversation Analytics\n`;
    notes += `- Engagement Score: ${analytics.engagementScore}/100\n`;
    notes += `- Questions Asked: ${analytics.questionsAsked}\n`;
    notes += `- Positive Signals: ${analytics.positiveSignals}\n`;
    notes += `- Concerns Raised: ${analytics.concernsRaised}\n\n`;

    notes += `## Speaker Distribution\n`;
    Object.entries(analytics.speakerTimePercentages).forEach(([speaker, percentage]) => {
      notes += `- ${speaker}: ${percentage.toFixed(1)}%\n`;
    });
    notes += '\n';

    // Extract key moments
    const keyMoments = this.extractKeyMoments(recording);
    if (keyMoments.length > 0) {
      notes += `## Key Moments\n`;
      keyMoments.forEach((moment, i) => {
        notes += `${i + 1}. ${moment}\n`;
      });
      notes += '\n';
    }

    // Add recommendations
    notes += `## Recommendations\n`;
    if (analytics.engagementScore > 75) {
      notes += `- High engagement detected! Customer is very interested.\n`;
      notes += `- Follow up quickly with next steps and proposal.\n`;
    } else if (analytics.engagementScore < 40) {
      notes += `- Low engagement detected. Customer may have concerns.\n`;
      notes += `- Schedule a follow-up to address any hesitations.\n`;
    }

    if (analytics.concernsRaised > 3) {
      notes += `- Multiple concerns raised. Prepare detailed responses.\n`;
    }

    if (analytics.talkToListenRatio > 2) {
      notes += `- You talked significantly more than the customer.\n`;
      notes += `- Try to ask more open-ended questions and listen actively.\n`;
    }

    return notes;
  }

  private extractKeyMoments(recording: MeetingRecording): string[] {
    const moments: string[] = [];
    const transcript = recording.transcript;

    // Find important segments
    transcript.forEach(segment => {
      const text = segment.text.toLowerCase();

      // Buying signals
      if (text.includes('next steps') || text.includes('move forward')) {
        moments.push(`[${segment.timestamp.toLocaleTimeString()}] ${segment.speaker}: Discussed next steps - "${segment.text}"`);
      }

      // Concerns
      if (text.includes('concerned') || text.includes('worried')) {
        moments.push(`[${segment.timestamp.toLocaleTimeString()}] ${segment.speaker}: Concern raised - "${segment.text}"`);
      }

      // Competitor mentions
      const competitors = ['salesforce', 'hubspot', 'pipedrive'];
      const mentioned = competitors.find(c => text.includes(c));
      if (mentioned) {
        moments.push(`[${segment.timestamp.toLocaleTimeString()}] ${segment.speaker}: Competitor "${mentioned}" mentioned`);
      }
    });

    return moments.slice(0, 10); // Return top 10 moments
  }

  // ===== Utilities =====
  private generateId(): string {
    return Date.now().toString(36) + Math.random().toString(36).substr(2);
  }
}

export const meetingAssistant = new MeetingAssistantService();
