import { Download, FileText, File, Image, Table, FileCode, ChevronDown, ChevronUp } from 'lucide-react';
import { gmailService } from '../services/gmailService';
import { useState } from 'react';
import { useToast } from '../contexts/ToastContext';

interface Attachment {
  id: string;
  messageId: string;
  filename: string;
  mimeType: string;
  size: number;
  attachmentId: string;
}

interface AttachmentViewerProps {
  attachments: Attachment[];
  connectedEmail: string | null;
}

function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
}

function getFileIcon(mimeType: string) {
  if (mimeType.includes('pdf')) return <FileText className="w-5 h-5" />;
  if (mimeType.includes('image')) return <Image className="w-5 h-5" />;
  if (mimeType.includes('spreadsheet') || mimeType.includes('excel')) return <Table className="w-5 h-5" />;
  if (mimeType.includes('word') || mimeType.includes('document')) return <FileText className="w-5 h-5" />;
  if (mimeType.includes('text')) return <FileCode className="w-5 h-5" />;
  return <File className="w-5 h-5" />;
}

function getFileColor(mimeType: string): string {
  if (mimeType.includes('pdf')) return 'from-red-500 to-red-600';
  if (mimeType.includes('image')) return 'from-purple-500 to-purple-600';
  if (mimeType.includes('spreadsheet') || mimeType.includes('excel')) return 'from-green-500 to-green-600';
  if (mimeType.includes('word') || mimeType.includes('document')) return 'from-blue-500 to-blue-600';
  if (mimeType.includes('text')) return 'from-gray-500 to-gray-600';
  return 'from-indigo-500 to-indigo-600';
}

export function AttachmentViewer({ attachments, connectedEmail }: AttachmentViewerProps) {
  const [downloading, setDownloading] = useState<string | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);
  const toast = useToast();

  const handleDownload = async (attachment: Attachment) => {
    if (!connectedEmail) {
      toast.warning('Please connect your Gmail account first');
      return;
    }

    setDownloading(attachment.id);
    try {
      await gmailService.downloadAttachment(
        connectedEmail,
        attachment.messageId,
        attachment.attachmentId,
        attachment.filename,
        attachment.mimeType
      );
      toast.success(`Downloaded ${attachment.filename}`);
    } catch (error) {
      console.error('Download failed:', error);
      toast.error('Failed to download attachment. Please try again.');
    } finally {
      setDownloading(null);
    }
  };

  if (!attachments || attachments.length === 0) {
    return null;
  }

  return (
    <div className="mx-3 sm:mx-4 md:mx-6 lg:mx-12 mb-6">
      <div className="backdrop-blur-2xl bg-white/80 rounded-3xl border border-gray-200/50 shadow-lg overflow-hidden">
        {/* Collapsible Header */}
        <button
          onClick={() => setIsExpanded(!isExpanded)}
          className="w-full flex items-center gap-3 p-4 hover:bg-gray-50/50 transition-colors"
        >
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center flex-shrink-0">
            <FileText className="w-5 h-5 text-white" strokeWidth={2.5} />
          </div>
          <div className="flex-1 text-left">
            <h3 className="text-base font-semibold text-gray-900">
              Attachments ({attachments.length})
            </h3>
            <p className="text-sm text-gray-600">
              {isExpanded ? 'Click to collapse' : 'Click to expand and download'}
            </p>
          </div>
          <div className="flex-shrink-0">
            {isExpanded ? (
              <ChevronUp className="w-5 h-5 text-gray-600" strokeWidth={2} />
            ) : (
              <ChevronDown className="w-5 h-5 text-gray-600" strokeWidth={2} />
            )}
          </div>
        </button>

        {/* Collapsible Content */}
        {isExpanded && (
          <div className="px-6 pb-6">
            <div className="space-y-3">
          {attachments.map((attachment) => (
            <div
              key={attachment.id}
              className="group relative flex items-center gap-4 p-4 rounded-2xl border border-gray-200 hover:border-blue-300 hover:bg-blue-50/50 transition-all cursor-pointer"
              onClick={() => handleDownload(attachment)}
            >
              {/* File Icon */}
              <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${getFileColor(attachment.mimeType)} flex items-center justify-center flex-shrink-0 shadow-md`}>
                <div className="text-white">
                  {getFileIcon(attachment.mimeType)}
                </div>
              </div>

              {/* File Info */}
              <div className="flex-1 min-w-0">
                <p className="font-medium text-gray-900 truncate text-sm">
                  {attachment.filename}
                </p>
                <p className="text-xs text-gray-600 mt-0.5">
                  {formatFileSize(attachment.size)}
                </p>
              </div>

              {/* Download Button */}
              <div className="flex-shrink-0">
                {downloading === attachment.id ? (
                  <div className="w-10 h-10 rounded-xl bg-blue-100 flex items-center justify-center">
                    <div className="w-5 h-5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
                  </div>
                ) : (
                  <div className="w-10 h-10 rounded-xl bg-gray-100 group-hover:bg-blue-600 flex items-center justify-center transition-all">
                    <Download className="w-5 h-5 text-gray-600 group-hover:text-white transition-colors" strokeWidth={2} />
                  </div>
                )}
              </div>

              {/* Hover Effect */}
              <div className="absolute inset-0 rounded-2xl bg-gradient-to-r from-blue-500/0 to-blue-600/0 group-hover:from-blue-500/5 group-hover:to-blue-600/5 transition-all pointer-events-none"></div>
            </div>
          ))}
            </div>

            {/* Pro Tip */}
            <div className="mt-4 pt-4 border-t border-gray-200/50">
              <p className="text-xs text-gray-500 italic">
                💡 Tip: Documents are automatically analyzed for quote generation
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
