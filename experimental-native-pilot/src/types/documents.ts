// Document types for attachment handling and storage

export interface EmailAttachment {
  id: string;
  messageId: string;
  filename: string;
  mimeType: string;
  size: number;
  attachmentId: string; // Gmail attachment ID
  data?: string; // Base64 encoded data
}

export interface ParsedDocument {
  id: string;
  attachmentId: string;
  emailId: string;
  filename: string;
  mimeType: string;
  fileSize: number;
  s3Key: string;
  s3Bucket: string;
  s3Url: string;

  // Parsed content
  extractedText?: string;
  extractedData?: any; // Structured data for spreadsheets
  pageCount?: number;

  // Metadata
  uploadedAt: Date;
  processedAt?: Date;
  processingStatus: 'pending' | 'processing' | 'completed' | 'failed';
  processingError?: string;

  // Context for AI
  documentType?: 'invoice' | 'specification' | 'rfq' | 'price_list' | 'contract' | 'other';
  confidence?: number;
}

export interface QuoteDocument extends ParsedDocument {
  quoteId: string;
  relevance?: number; // How relevant is this document to the quote
  usedInGeneration: boolean; // Was this document used to generate the quote
}

// Extend GmailMessage type to include attachments
export interface GmailMessageWithAttachments {
  id: string;
  threadId: string;
  from: string;
  to: string;
  subject: string;
  snippet: string;
  body: string;
  date: Date;
  labelIds: string[];
  hasAttachments: boolean;
  attachments?: EmailAttachment[];
  isUnread: boolean;
  needsReply?: boolean;
}

// Document extraction request
export interface DocumentExtractionRequest {
  emailId: string;
  attachments: EmailAttachment[];
  userId: string;
}

// Document extraction response
export interface DocumentExtractionResponse {
  success: boolean;
  documents: ParsedDocument[];
  errors?: string[];
}

// Supported document types
export const SUPPORTED_DOCUMENT_TYPES = {
  // Documents
  'application/pdf': {
    extension: 'pdf',
    icon: '📄',
    name: 'PDF Document',
    parseable: true,
  },
  'application/msword': {
    extension: 'doc',
    icon: '📝',
    name: 'Word Document',
    parseable: true,
  },
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': {
    extension: 'docx',
    icon: '📝',
    name: 'Word Document',
    parseable: true,
  },

  // Spreadsheets
  'application/vnd.ms-excel': {
    extension: 'xls',
    icon: '📊',
    name: 'Excel Spreadsheet',
    parseable: true,
  },
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
    extension: 'xlsx',
    icon: '📊',
    name: 'Excel Spreadsheet',
    parseable: true,
  },
  'text/csv': {
    extension: 'csv',
    icon: '📊',
    name: 'CSV File',
    parseable: true,
  },

  // Images
  'image/jpeg': {
    extension: 'jpg',
    icon: '🖼️',
    name: 'JPEG Image',
    parseable: true, // OCR
  },
  'image/png': {
    extension: 'png',
    icon: '🖼️',
    name: 'PNG Image',
    parseable: true, // OCR
  },
  'image/gif': {
    extension: 'gif',
    icon: '🖼️',
    name: 'GIF Image',
    parseable: false,
  },

  // Text
  'text/plain': {
    extension: 'txt',
    icon: '📃',
    name: 'Text File',
    parseable: true,
  },

  // Archives
  'application/zip': {
    extension: 'zip',
    icon: '📦',
    name: 'ZIP Archive',
    parseable: false,
  },
} as const;

export type SupportedMimeType = keyof typeof SUPPORTED_DOCUMENT_TYPES;

// Helper function to check if a document type is supported
export function isSupportedDocumentType(mimeType: string): boolean {
  return mimeType in SUPPORTED_DOCUMENT_TYPES;
}

// Helper function to check if a document can be parsed
export function isParseableDocument(mimeType: string): boolean {
  const docType = SUPPORTED_DOCUMENT_TYPES[mimeType as SupportedMimeType];
  return docType?.parseable || false;
}

// Helper function to get document icon
export function getDocumentIcon(mimeType: string): string {
  const docType = SUPPORTED_DOCUMENT_TYPES[mimeType as SupportedMimeType];
  return docType?.icon || '📎';
}

// Helper function to get document name
export function getDocumentTypeName(mimeType: string): string {
  const docType = SUPPORTED_DOCUMENT_TYPES[mimeType as SupportedMimeType];
  return docType?.name || 'Unknown Document';
}

// Helper function to format file size
export function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
}
