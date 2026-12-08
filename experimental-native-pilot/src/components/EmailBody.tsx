import { useEffect, useRef, useState } from 'react';

interface EmailBodyProps {
  body: string;
  messageId: string;
}

export function EmailBody({ body, messageId }: EmailBodyProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [contentHeight, setContentHeight] = useState(600);
  const isHTML = body.includes('<html') || body.includes('<div') || body.includes('<p>') || body.includes('<img');

  useEffect(() => {
    if (!isHTML || !iframeRef.current) return;

    const iframe = iframeRef.current;
    const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;

    if (!iframeDoc) return;

    // Sanitize and prepare HTML content
    let htmlContent = body;

    // Enable all images by removing any proxy or restrictions
    htmlContent = htmlContent.replace(/\sloading="lazy"/gi, ' loading="eager"');
    htmlContent = htmlContent.replace(/\sdata-src="/gi, ' src="');

    // Remove fixed widths from common email elements to make them responsive
    htmlContent = htmlContent.replace(/width\s*=\s*["']?\d+["']?/gi, 'width="100%"');
    htmlContent = htmlContent.replace(/style\s*=\s*["'][^"']*width:\s*\d+px[^"']*["']/gi, (match) => {
      return match.replace(/width:\s*\d+px/gi, 'max-width:100%');
    });

    // Remove fixed heights that can cause layout issues
    htmlContent = htmlContent.replace(/height\s*=\s*["']?\d+["']?/gi, '');

    // Fix table styling for better responsiveness
    htmlContent = htmlContent.replace(/<table/gi, '<table style="max-width:100%;"');

    // Wrap content in a full HTML document with proper styling
    const fullHTML = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <style>
            * {
              box-sizing: border-box;
            }
            body {
              font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', 'Helvetica Neue', Arial, sans-serif;
              font-size: 16px;
              line-height: 1.6;
              color: #1f2937;
              margin: 0;
              padding: 20px;
              background: white;
              word-wrap: break-word;
              overflow-wrap: break-word;
              overflow-x: hidden;
            }
            /* Force responsive images */
            img {
              max-width: 100% !important;
              height: auto !important;
              display: block;
              margin: 16px 0;
              border-radius: 8px;
            }
            /* Handle inline images */
            img[style*="float"] {
              max-width: 50% !important;
            }
            a {
              color: #3b82f6;
              text-decoration: none;
            }
            a:hover {
              text-decoration: underline;
            }
            p {
              margin: 12px 0;
              max-width: 100%;
            }
            /* Force tables to be responsive */
            table {
              max-width: 100% !important;
              width: 100% !important;
              border-collapse: collapse;
              margin: 16px 0;
              table-layout: auto !important;
            }
            table td, table th {
              padding: 8px;
              border: 1px solid #e5e7eb;
              max-width: 100%;
              word-wrap: break-word;
            }
            /* Handle email client fixed-width tables */
            table[width] {
              width: 100% !important;
            }
            td[width], th[width] {
              width: auto !important;
            }
            /* Remove fixed heights */
            table[height], td[height], th[height], tr[height] {
              height: auto !important;
            }
            blockquote {
              border-left: 4px solid #e5e7eb;
              margin: 16px 0;
              padding-left: 16px;
              color: #6b7280;
            }
            code {
              background: #f3f4f6;
              padding: 2px 6px;
              border-radius: 4px;
              font-family: 'SF Mono', Monaco, 'Cascadia Code', 'Roboto Mono', Consolas, 'Courier New', monospace;
              font-size: 14px;
            }
            pre {
              background: #f3f4f6;
              padding: 12px;
              border-radius: 8px;
              overflow-x: auto;
              max-width: 100%;
            }
            /* Ensure Gmail-specific image proxying doesn't break */
            img[src*="googleusercontent.com"] {
              display: block !important;
              visibility: visible !important;
            }
            /* Handle div-based layouts */
            div[style*="width"] {
              max-width: 100% !important;
            }
            /* Prevent horizontal overflow */
            * {
              max-width: 100%;
            }
            /* Handle responsive images */
            @media (max-width: 600px) {
              body {
                padding: 12px;
                font-size: 15px;
              }
              table {
                font-size: 14px;
              }
            }
          </style>
        </head>
        <body>
          ${htmlContent}
        </body>
      </html>
    `;

    // Write content to iframe
    iframeDoc.open();
    iframeDoc.write(fullHTML);
    iframeDoc.close();

    // Auto-resize iframe to content height
    const resizeIframe = () => {
      try {
        const body = iframeDoc.body;
        const html = iframeDoc.documentElement;
        const height = Math.max(
          body.scrollHeight,
          body.offsetHeight,
          html.clientHeight,
          html.scrollHeight,
          html.offsetHeight
        );
        setContentHeight(height + 40); // Add some padding
      } catch (error) {
        console.error('Error resizing iframe:', error);
      }
    };

    // Initial resize
    setTimeout(resizeIframe, 100);

    // Resize when images load
    const images = iframeDoc.querySelectorAll('img');
    images.forEach(img => {
      if (img.complete) {
        resizeIframe();
      } else {
        img.addEventListener('load', resizeIframe);
        img.addEventListener('error', (e) => {
          console.log('Image failed to load:', (e.target as HTMLImageElement).src);
          resizeIframe();
        });
      }
    });

    // Resize observer for dynamic content
    const resizeObserver = new ResizeObserver(resizeIframe);
    resizeObserver.observe(iframeDoc.body);

    // Handle clicks on links - open in new tab
    const handleClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (target.tagName === 'A') {
        e.preventDefault();
        const href = (target as HTMLAnchorElement).href;
        if (href) {
          window.open(href, '_blank', 'noopener,noreferrer');
        }
      }
    };

    iframeDoc.addEventListener('click', handleClick);

    return () => {
      resizeObserver.disconnect();
      iframeDoc.removeEventListener('click', handleClick);
    };
  }, [body, isHTML]);

  if (!isHTML) {
    // Plain text email
    return (
      <div className="prose prose-base sm:prose-lg max-w-none">
        <p className="whitespace-pre-wrap text-gray-800 leading-relaxed text-base sm:text-lg">
          {body}
        </p>
      </div>
    );
  }

  // HTML email - render in sandboxed iframe
  return (
    <div className="w-full">
      <iframe
        ref={iframeRef}
        className="w-full border-0"
        style={{ height: `${contentHeight}px` }}
        sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
        title={`Email content ${messageId}`}
      />
    </div>
  );
}
