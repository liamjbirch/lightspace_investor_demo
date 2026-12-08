export interface CalendarEvent {
  id: string;
  title: string;
  description?: string;
  startTime: Date;
  endTime: Date;
  attendees: Array<{
    email: string;
    name?: string;
    status: 'pending' | 'accepted' | 'declined' | 'tentative';
  }>;
  location?: string;
  meetingLink?: string;
  quoteId?: string;
  threadId?: string;
  type: 'demo' | 'follow_up' | 'consultation' | 'onboarding' | 'other';
  reminders?: Array<{
    method: 'email' | 'notification';
    minutesBefore: number;
  }>;
  status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
  meetingNotes?: string;
  aiSummary?: string;
  recordingUrl?: string;
}

export interface MeetingInsights {
  keyPoints: string[];
  actionItems: Array<{
    task: string;
    assignedTo?: string;
    dueDate?: Date;
    completed: boolean;
  }>;
  customerSentiment: 'positive' | 'neutral' | 'negative';
  nextSteps: string[];
  concerns: string[];
  opportunities: string[];
}

export interface TimeSlot {
  start: Date;
  end: Date;
  available: boolean;
}

class CalendarService {
  private events: Map<string, CalendarEvent> = new Map();
  private workingHours = {
    start: 9, // 9 AM
    end: 17,  // 5 PM
    days: [1, 2, 3, 4, 5] // Monday-Friday
  };

  constructor() {
    this.loadFromStorage();
  }

  // ===== Storage Management =====
  private loadFromStorage(): void {
    const stored = localStorage.getItem('docuscout_calendar_events');
    if (stored) {
      const data = JSON.parse(stored);
      this.events = new Map(
        data.map((event: CalendarEvent) => [event.id, {
          ...event,
          startTime: new Date(event.startTime),
          endTime: new Date(event.endTime),
          attendees: event.attendees.map(att => ({...att}))
        }])
      );
    }
  }

  private saveToStorage(): void {
    const data = Array.from(this.events.values());
    localStorage.setItem('docuscout_calendar_events', JSON.stringify(data));
  }

  // ===== Event Management =====
  createEvent(event: Omit<CalendarEvent, 'id'>): CalendarEvent {
    const newEvent: CalendarEvent = {
      ...event,
      id: this.generateId(),
      status: event.status || 'scheduled',
      reminders: event.reminders || [
        { method: 'email', minutesBefore: 60 },
        { method: 'notification', minutesBefore: 15 }
      ]
    };

    this.events.set(newEvent.id, newEvent);
    this.saveToStorage();
    return newEvent;
  }

  updateEvent(eventId: string, updates: Partial<CalendarEvent>): CalendarEvent | null {
    const event = this.events.get(eventId);
    if (!event) return null;

    const updatedEvent = { ...event, ...updates };
    this.events.set(eventId, updatedEvent);
    this.saveToStorage();
    return updatedEvent;
  }

  cancelEvent(eventId: string, reason?: string): void {
    const event = this.events.get(eventId);
    if (!event) return;

    event.status = 'cancelled';
    if (reason) {
      event.description = (event.description || '') + `\n\nCancellation reason: ${reason}`;
    }

    this.saveToStorage();
  }

  getEvent(eventId: string): CalendarEvent | undefined {
    return this.events.get(eventId);
  }

  getAllEvents(): CalendarEvent[] {
    return Array.from(this.events.values())
      .sort((a, b) => a.startTime.getTime() - b.startTime.getTime());
  }

  getUpcomingEvents(days: number = 7): CalendarEvent[] {
    const now = new Date();
    const future = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);

    return this.getAllEvents().filter(event =>
      event.status === 'scheduled' &&
      event.startTime >= now &&
      event.startTime <= future
    );
  }

  getEventsByQuote(quoteId: string): CalendarEvent[] {
    return this.getAllEvents().filter(event => event.quoteId === quoteId);
  }

  // ===== Availability & Scheduling =====
  getAvailableSlots(date: Date, durationMinutes: number = 30): TimeSlot[] {
    const slots: TimeSlot[] = [];
    const dayOfWeek = date.getDay();

    // Check if it's a working day
    if (!this.workingHours.days.includes(dayOfWeek)) {
      return slots;
    }

    // Generate all possible slots for the day
    const dayStart = new Date(date);
    dayStart.setHours(this.workingHours.start, 0, 0, 0);

    const dayEnd = new Date(date);
    dayEnd.setHours(this.workingHours.end, 0, 0, 0);

    let currentSlot = new Date(dayStart);

    while (currentSlot < dayEnd) {
      const slotEnd = new Date(currentSlot.getTime() + durationMinutes * 60 * 1000);

      if (slotEnd <= dayEnd) {
        const isAvailable = this.isSlotAvailable(currentSlot, slotEnd);
        slots.push({
          start: new Date(currentSlot),
          end: new Date(slotEnd),
          available: isAvailable
        });
      }

      currentSlot = new Date(currentSlot.getTime() + durationMinutes * 60 * 1000);
    }

    return slots;
  }

  private isSlotAvailable(start: Date, end: Date): boolean {
    const events = this.getAllEvents();

    for (const event of events) {
      if (event.status === 'cancelled') continue;

      // Check for overlap
      if (
        (start >= event.startTime && start < event.endTime) ||
        (end > event.startTime && end <= event.endTime) ||
        (start <= event.startTime && end >= event.endTime)
      ) {
        return false;
      }
    }

    return true;
  }

  suggestMeetingTimes(durationMinutes: number = 30, daysAhead: number = 7): TimeSlot[] {
    const suggestions: TimeSlot[] = [];
    const today = new Date();

    for (let i = 1; i <= daysAhead; i++) {
      const date = new Date(today);
      date.setDate(date.getDate() + i);

      const availableSlots = this.getAvailableSlots(date, durationMinutes);
      const morning = availableSlots.find(slot => slot.available && slot.start.getHours() === 10);
      const afternoon = availableSlots.find(slot => slot.available && slot.start.getHours() === 14);

      if (morning) suggestions.push(morning);
      if (afternoon) suggestions.push(afternoon);

      if (suggestions.length >= 6) break;
    }

    return suggestions;
  }

  // ===== AI-Powered Meeting Assistant =====
  startMeeting(eventId: string): void {
    const event = this.events.get(eventId);
    if (!event) return;

    event.status = 'in_progress';
    this.saveToStorage();

    // In production, this would:
    // 1. Join the meeting link (Zoom, Google Meet, etc.)
    // 2. Start recording with permission
    // 3. Begin real-time transcription
    // 4. Track speakers and conversation flow
  }

  completeMeeting(eventId: string, notes?: string): void {
    const event = this.events.get(eventId);
    if (!event) return;

    event.status = 'completed';
    if (notes) {
      event.meetingNotes = notes;
    }

    // Generate AI summary
    event.aiSummary = this.generateMeetingSummary(event);

    this.saveToStorage();
  }

  private generateMeetingSummary(event: CalendarEvent): string {
    // In production, this would use actual transcription + AI
    // For now, generate a template based on event type

    const duration = Math.round((event.endTime.getTime() - event.startTime.getTime()) / 60000);
    const attendeeNames = event.attendees.map(a => a.name || a.email).join(', ');

    let summary = `Meeting: ${event.title}\n`;
    summary += `Duration: ${duration} minutes\n`;
    summary += `Attendees: ${attendeeNames}\n\n`;

    switch (event.type) {
      case 'demo':
        summary += 'Key Discussion Points:\n';
        summary += '• Product demo and feature walkthrough completed\n';
        summary += '• Customer expressed interest in key features\n';
        summary += '• Technical requirements discussed\n\n';
        summary += 'Next Steps:\n';
        summary += '• Send follow-up with pricing options\n';
        summary += '• Schedule technical deep-dive if needed\n';
        break;

      case 'consultation':
        summary += 'Key Discussion Points:\n';
        summary += '• Customer needs and pain points identified\n';
        summary += '• Current solution limitations discussed\n';
        summary += '• Timeline and budget constraints covered\n\n';
        summary += 'Next Steps:\n';
        summary += '• Prepare customized quote\n';
        summary += '• Send relevant case studies\n';
        break;

      case 'follow_up':
        summary += 'Key Discussion Points:\n';
        summary += '• Addressed outstanding questions\n';
        summary += '• Discussed implementation timeline\n';
        summary += '• Clarified pricing and terms\n\n';
        summary += 'Next Steps:\n';
        summary += '• Send updated quote if needed\n';
        summary += '• Schedule decision-making call\n';
        break;

      case 'onboarding':
        summary += 'Key Discussion Points:\n';
        summary += '• Onboarding process and timeline reviewed\n';
        summary += '• Account setup and configuration discussed\n';
        summary += '• Training schedule established\n\n';
        summary += 'Next Steps:\n';
        summary += '• Complete account provisioning\n';
        summary += '• Send training materials\n';
        summary += '• Schedule first training session\n';
        break;
    }

    if (event.meetingNotes) {
      summary += `\nAdditional Notes:\n${event.meetingNotes}`;
    }

    return summary;
  }

  extractMeetingInsights(event: CalendarEvent): MeetingInsights {
    // In production, this would use NLP on transcription
    // For now, generate based on event type and notes

    const insights: MeetingInsights = {
      keyPoints: [],
      actionItems: [],
      customerSentiment: 'neutral',
      nextSteps: [],
      concerns: [],
      opportunities: []
    };

    // Extract from notes if available
    if (event.meetingNotes) {
      const notes = event.meetingNotes.toLowerCase();

      // Sentiment analysis
      if (notes.includes('excited') || notes.includes('great') || notes.includes('love')) {
        insights.customerSentiment = 'positive';
      } else if (notes.includes('concern') || notes.includes('worry') || notes.includes('issue')) {
        insights.customerSentiment = 'negative';
      }

      // Extract concerns
      if (notes.includes('price') || notes.includes('cost')) {
        insights.concerns.push('Pricing concerns mentioned');
      }
      if (notes.includes('timeline') || notes.includes('time')) {
        insights.concerns.push('Timeline considerations discussed');
      }

      // Extract opportunities
      if (notes.includes('expand') || notes.includes('additional')) {
        insights.opportunities.push('Potential for expanded scope');
      }
      if (notes.includes('referral') || notes.includes('recommend')) {
        insights.opportunities.push('Referral opportunity identified');
      }
    }

    // Generate action items based on event type
    switch (event.type) {
      case 'demo':
        insights.actionItems.push({
          task: 'Send demo recording and additional resources',
          dueDate: new Date(Date.now() + 24 * 60 * 60 * 1000),
          completed: false
        });
        insights.nextSteps.push('Follow up with pricing options within 24 hours');
        break;

      case 'consultation':
        insights.actionItems.push({
          task: 'Prepare customized quote based on requirements',
          dueDate: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
          completed: false
        });
        insights.nextSteps.push('Schedule proposal presentation');
        break;

      case 'follow_up':
        insights.actionItems.push({
          task: 'Address any outstanding questions raised',
          dueDate: new Date(Date.now() + 24 * 60 * 60 * 1000),
          completed: false
        });
        insights.nextSteps.push('Move toward decision or next meeting');
        break;
    }

    return insights;
  }

  // ===== Smart Scheduling =====
  scheduleMeetingForQuote(
    quoteId: string,
    customerEmail: string,
    customerName: string,
    type: CalendarEvent['type'] = 'consultation'
  ): CalendarEvent | null {
    const availableSlots = this.suggestMeetingTimes(30, 5);

    if (availableSlots.length === 0) {
      return null;
    }

    // Pick the first available morning slot
    const slot = availableSlots[0];

    const event = this.createEvent({
      title: `${type.charAt(0).toUpperCase() + type.slice(1)} - ${customerName}`,
      description: `Meeting to discuss quote and next steps`,
      startTime: slot.start,
      endTime: slot.end,
      attendees: [
        {
          email: customerEmail,
          name: customerName,
          status: 'pending'
        }
      ],
      meetingLink: this.generateMeetingLink(),
      quoteId,
      type,
      status: 'scheduled'
    });

    return event;
  }

  private generateMeetingLink(): string {
    // In production, this would create actual Zoom/Meet links via API
    const meetingId = Math.random().toString(36).substring(2, 12);
    return `https://meet.docuscout.com/${meetingId}`;
  }

  // ===== Utilities =====
  private generateId(): string {
    return Date.now().toString(36) + Math.random().toString(36).substr(2);
  }

  setWorkingHours(start: number, end: number, days: number[]): void {
    this.workingHours = { start, end, days };
  }

  getWorkingHours() {
    return { ...this.workingHours };
  }
}

export const calendarService = new CalendarService();
