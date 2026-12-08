/**
 * PDF Generation Service
 * Generates professional PDF quotes for customers
 */

interface QuoteItem {
  id: string;
  product: {
    name: string;
    sku: string;
    description: string;
  };
  quantity: number;
  unitPrice: number;
  total: number;
}

interface QuoteSummary {
  subtotal: number;
  tax: number;
  total: number;
}

interface QuoteData {
  items: QuoteItem[];
  summary: QuoteSummary;
  customerName: string;
  customerEmail: string;
  quoteNumber: string;
  quoteDate: string;
}

/**
 * Generate PDF content as HTML (can be converted to PDF using libraries like jsPDF or server-side tools)
 */
export function generateQuoteHTML(data: QuoteData): string {
  const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      color: #1f2937;
      padding: 40px;
      background: white;
    }
    .header {
      margin-bottom: 40px;
      padding-bottom: 20px;
      border-bottom: 2px solid #e5e7eb;
    }
    .logo {
      font-size: 28px;
      font-weight: 700;
      color: #1f2937;
      margin-bottom: 8px;
    }
    .tagline {
      color: #6b7280;
      font-size: 14px;
    }
    .quote-info {
      display: flex;
      justify-content: space-between;
      margin-bottom: 40px;
    }
    .info-section {
      flex: 1;
    }
    .info-label {
      font-size: 12px;
      color: #6b7280;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      margin-bottom: 4px;
    }
    .info-value {
      font-size: 16px;
      font-weight: 600;
      color: #1f2937;
    }
    .table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 40px;
    }
    .table thead {
      background: #f3f4f6;
    }
    .table th {
      text-align: left;
      padding: 12px;
      font-size: 12px;
      font-weight: 600;
      color: #4b5563;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      border-bottom: 2px solid #e5e7eb;
    }
    .table td {
      padding: 12px;
      border-bottom: 1px solid #e5e7eb;
      font-size: 14px;
    }
    .table tbody tr:hover {
      background: #f9fafb;
    }
    .product-name {
      font-weight: 600;
      color: #1f2937;
      margin-bottom: 2px;
    }
    .product-sku {
      font-size: 12px;
      color: #6b7280;
    }
    .text-right {
      text-align: right;
    }
    .summary {
      margin-left: auto;
      width: 300px;
      padding: 20px;
      background: #f9fafb;
      border-radius: 8px;
    }
    .summary-row {
      display: flex;
      justify-content: space-between;
      padding: 8px 0;
      font-size: 14px;
    }
    .summary-row.total {
      border-top: 2px solid #e5e7eb;
      margin-top: 8px;
      padding-top: 12px;
      font-size: 18px;
      font-weight: 700;
      color: #1f2937;
    }
    .footer {
      margin-top: 60px;
      padding-top: 20px;
      border-top: 1px solid #e5e7eb;
      font-size: 12px;
      color: #6b7280;
      text-align: center;
    }
    .footer-note {
      margin-bottom: 8px;
    }
    @media print {
      body {
        padding: 20px;
      }
    }
  </style>
</head>
<body>
  <!-- Header -->
  <div class="header">
    <div class="logo">DocuScout</div>
    <div class="tagline">AI Sales Assistant</div>
  </div>

  <!-- Quote Info -->
  <div class="quote-info">
    <div class="info-section">
      <div class="info-label">Quote For</div>
      <div class="info-value">${data.customerName}</div>
      <div style="font-size: 14px; color: #6b7280; margin-top: 4px;">${data.customerEmail}</div>
    </div>
    <div class="info-section" style="text-align: right;">
      <div class="info-label">Quote Number</div>
      <div class="info-value">${data.quoteNumber}</div>
      <div style="font-size: 14px; color: #6b7280; margin-top: 4px;">${data.quoteDate}</div>
    </div>
  </div>

  <!-- Items Table -->
  <table class="table">
    <thead>
      <tr>
        <th>Product</th>
        <th class="text-right">Quantity</th>
        <th class="text-right">Unit Price</th>
        <th class="text-right">Total</th>
      </tr>
    </thead>
    <tbody>
      ${data.items.map(item => `
        <tr>
          <td>
            <div class="product-name">${item.product.name}</div>
            <div class="product-sku">SKU: ${item.product.sku}</div>
          </td>
          <td class="text-right">${item.quantity}</td>
          <td class="text-right">$${item.unitPrice.toFixed(2)}</td>
          <td class="text-right">$${item.total.toFixed(2)}</td>
        </tr>
      `).join('')}
    </tbody>
  </table>

  <!-- Summary -->
  <div class="summary">
    <div class="summary-row">
      <span>Subtotal</span>
      <span>$${data.summary.subtotal.toFixed(2)}</span>
    </div>
    <div class="summary-row">
      <span>Tax (10%)</span>
      <span>$${data.summary.tax.toFixed(2)}</span>
    </div>
    <div class="summary-row total">
      <span>Total</span>
      <span>$${data.summary.total.toFixed(2)}</span>
    </div>
  </div>

  <!-- Footer -->
  <div class="footer">
    <div class="footer-note">
      <strong>Thank you for your interest!</strong> This quote is valid for 30 days.
    </div>
    <div class="footer-note">
      To proceed with this quote or discuss customization, please contact us at sales@docuscout.com
    </div>
    <div style="margin-top: 16px; color: #9ca3af;">
      Generated by DocuScout AI Sales Assistant • © ${new Date().getFullYear()} DocuScout
    </div>
  </div>
</body>
</html>
  `;

  return html;
}

/**
 * Generate a unique quote number
 */
export function generateQuoteNumber(): string {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const random = Math.floor(Math.random() * 10000).toString().padStart(4, '0');

  return `Q-${year}${month}${day}-${random}`;
}

/**
 * Format date for display
 */
export function formatQuoteDate(date: Date = new Date()): string {
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });
}

/**
 * Generate and download PDF (browser-side)
 * This is a simple implementation using window.print()
 * For production, consider using libraries like jsPDF or pdfmake
 */
export function downloadQuotePDF(data: QuoteData): void {
  const html = generateQuoteHTML(data);

  // Create a new window with the HTML content
  const printWindow = window.open('', '_blank');

  if (printWindow) {
    printWindow.document.write(html);
    printWindow.document.close();

    // Wait for content to load, then trigger print dialog
    printWindow.onload = () => {
      printWindow.print();
    };
  }
}

/**
 * Save quote data to localStorage for later retrieval
 */
export function saveQuoteToStorage(data: QuoteData): void {
  try {
    localStorage.setItem(`quote_${data.quoteNumber}`, JSON.stringify(data));
  } catch (error) {
    console.error('Failed to save quote to storage:', error);
  }
}

/**
 * Retrieve quote data from localStorage
 */
export function getQuoteFromStorage(quoteNumber: string): QuoteData | null {
  try {
    const data = localStorage.getItem(`quote_${quoteNumber}`);
    return data ? JSON.parse(data) : null;
  } catch (error) {
    console.error('Failed to retrieve quote from storage:', error);
    return null;
  }
}
