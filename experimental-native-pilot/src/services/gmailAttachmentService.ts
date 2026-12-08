// Gmail Attachment Service - Handles fetching and processing email attachments

import type { EmailAttachment } from '../types/documents';
import { isSupportedDocumentType } from '../types/documents';

class GmailAttachmentService {
  private readonly GMAIL_API_BASE = 'https://www.googleapis.com/gmail/v1/users/me';

  // Get access token for a connected account
  private getAccessToken(email: string): string | null {
    const token = localStorage.getItem(`gmail_token_${email}`);
    const expiry = localStorage.getItem(`gmail_token_expiry_${email}`);

    if (!token || !expiry) return null;

    // Check if token is expired
    if (Date.now() > parseInt(expiry)) {
      console.warn('Gmail token expired');
      localStorage.removeItem(`gmail_token_${email}`);
      localStorage.removeItem(`gmail_token_expiry_${email}`);
      return null;
    }

    return token;
  }

  // Extract attachments from message payload
  extractAttachmentsFromPayload(messageId: string, payload: any): EmailAttachment[] {
    const attachments: EmailAttachment[] = [];

    const processParts = (parts: any[]) => {
      for (const part of parts) {
        // Check if this part has a filename (is an attachment)
        if (part.filename && part.filename.length > 0) {
          const attachment: EmailAttachment = {
            id: `${messageId}_${part.body.attachmentId || part.partId}`,
            messageId: messageId,
            filename: part.filename,
            mimeType: part.mimeType || 'application/octet-stream',
            size: part.body.size || 0,
            attachmentId: part.body.attachmentId || part.partId,
          };

          // Only include supported document types
          if (isSupportedDocumentType(attachment.mimeType)) {
            attachments.push(attachment);
          }
        }

        // Recursively process nested parts
        if (part.parts && part.parts.length > 0) {
          processParts(part.parts);
        }
      }
    };

    if (payload.parts) {
      processParts(payload.parts);
    }

    return attachments;
  }

  // Fetch attachment data from Gmail
  async fetchAttachmentData(
    email: string,
    messageId: string,
    attachmentId: string
  ): Promise<string | null> {
    const token = this.getAccessToken(email);
    if (!token) {
      throw new Error('No valid Gmail token found');
    }

    try {
      console.log(`📎 Fetching attachment: ${attachmentId} from message: ${messageId}`);

      const response = await fetch(
        `${this.GMAIL_API_BASE}/messages/${messageId}/attachments/${attachmentId}`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      if (!response.ok) {
        const errorText = await response.text();
        console.error('❌ Failed to fetch attachment:', errorText);
        return null;
      }

      const data = await response.json();
      console.log(`✅ Fetched attachment data: ${data.size} bytes`);

      return data.data; // Base64url encoded attachment data
    } catch (error) {
      console.error('Error fetching attachment:', error);
      return null;
    }
  }

  // Fetch all attachments for a message
  async fetchAllAttachments(
    email: string,
    message: { id: string; attachments?: EmailAttachment[] }
  ): Promise<EmailAttachment[]> {
    if (!message.attachments || message.attachments.length === 0) {
      return [];
    }

    console.log(`📎 Fetching ${message.attachments.length} attachments for message ${message.id}`);

    const attachmentPromises = message.attachments.map(async (attachment) => {
      const data = await this.fetchAttachmentData(email, message.id, attachment.attachmentId);
      return {
        ...attachment,
        data: data || undefined,
      };
    });

    const attachments = await Promise.all(attachmentPromises);
    const successful = attachments.filter(a => a.data);

    console.log(`✅ Successfully fetched ${successful.length}/${message.attachments.length} attachments`);

    return successful;
  }

  // Download attachment as a blob for preview/download
  async downloadAttachment(attachment: EmailAttachment): Promise<Blob | null> {
    if (!attachment.data) {
      console.error('No attachment data available');
      return null;
    }

    try {
      // Decode base64url to base64
      const base64 = attachment.data
        .replace(/-/g, '+')
        .replace(/_/g, '/');

      // Convert base64 to binary
      const binaryString = atob(base64);
      const bytes = new Uint8Array(binaryString.length);

      for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }

      return new Blob([bytes], { type: attachment.mimeType });
    } catch (error) {
      console.error('Error downloading attachment:', error);
      return null;
    }
  }

  // Get attachment download URL (object URL)
  getAttachmentUrl(attachment: EmailAttachment): string | null {
    if (!attachment.data) return null;

    try {
      const blob = this.downloadAttachmentSync(attachment);
      if (!blob) return null;

      return URL.createObjectURL(blob);
    } catch (error) {
      console.error('Error creating attachment URL:', error);
      return null;
    }
  }

  // Synchronous version of downloadAttachment
  private downloadAttachmentSync(attachment: EmailAttachment): Blob | null {
    if (!attachment.data) return null;

    try {
      const base64 = attachment.data
        .replace(/-/g, '+')
        .replace(/_/g, '/');

      const binaryString = atob(base64);
      const bytes = new Uint8Array(binaryString.length);

      for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }

      return new Blob([bytes], { type: attachment.mimeType });
    } catch (error) {
      console.error('Error in downloadAttachmentSync:', error);
      return null;
    }
  }

  // Upload attachment to backend for processing and storage
  async uploadAttachmentToBackend(
    email: string,
    emailId: string,
    attachment: EmailAttachment
  ): Promise<{ success: boolean; documentId?: string; error?: string }> {
    try {
      const apiEndpoint = import.meta.env.VITE_DOCUMENT_API_ENDPOINT;

      if (!apiEndpoint) {
        console.error('VITE_DOCUMENT_API_ENDPOINT not configured');
        return { success: false, error: 'Document API endpoint not configured' };
      }

      console.log(`📤 Uploading attachment to backend: ${attachment.filename}`);

      const blob = await this.downloadAttachment(attachment);
      if (!blob) {
        return { success: false, error: 'Failed to download attachment' };
      }

      const formData = new FormData();
      formData.append('file', blob, attachment.filename);
      formData.append('emailId', emailId);
      formData.append('userEmail', email);
      formData.append('mimeType', attachment.mimeType);

      const response = await fetch(`${apiEndpoint}/upload`, {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('❌ Upload failed:', errorText);
        return { success: false, error: errorText };
      }

      const result = await response.json();
      console.log(`✅ Upload successful: ${result.documentId}`);

      return { success: true, documentId: result.documentId };
    } catch (error) {
      console.error('Error uploading attachment:', error);
      return { success: false, error: String(error) };
    }
  }

  // Batch upload all attachments for a message
  async uploadAllAttachments(
    email: string,
    emailId: string,
    attachments: EmailAttachment[]
  ): Promise<{ success: number; failed: number; documentIds: string[] }> {
    console.log(`📤 Uploading ${attachments.length} attachments for email ${emailId}`);

    let success = 0;
    let failed = 0;
    const documentIds: string[] = [];

    for (const attachment of attachments) {
      const result = await this.uploadAttachmentToBackend(email, emailId, attachment);

      if (result.success && result.documentId) {
        success++;
        documentIds.push(result.documentId);
      } else {
        failed++;
      }
    }

    console.log(`✅ Upload complete: ${success} successful, ${failed} failed`);

    return { success, failed, documentIds };
  }
}

export const gmailAttachmentService = new GmailAttachmentService();
