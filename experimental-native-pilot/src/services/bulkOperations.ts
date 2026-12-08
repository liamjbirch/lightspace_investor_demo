import type { Quote, QuoteItem } from '../types';

interface CSVImportResult {
  success: number;
  failed: number;
  errors: Array<{ row: number; error: string }>;
  quotes: Partial<Quote>[];
}

interface CSVExportOptions {
  includeItems?: boolean;
  includeMetadata?: boolean;
  dateFormat?: 'iso' | 'us' | 'eu';
}

class BulkOperationsService {
  /**
   * Import quotes from CSV file
   * Expected CSV format: customerName, customerEmail, customerTier, items (JSON), discount, terms, validityDays
   */
  async importQuotesFromCSV(file: File): Promise<CSVImportResult> {
    const result: CSVImportResult = {
      success: 0,
      failed: 0,
      errors: [],
      quotes: []
    };

    try {
      const text = await file.text();
      const lines = text.split('\n').filter(line => line.trim());

      if (lines.length === 0) {
        result.errors.push({ row: 0, error: 'Empty CSV file' });
        return result;
      }

      // Parse header
      const headers = this.parseCSVLine(lines[0]);
      const requiredHeaders = ['customerName'];

      const missingHeaders = requiredHeaders.filter(h => !headers.includes(h));
      if (missingHeaders.length > 0) {
        result.errors.push({
          row: 0,
          error: `Missing required headers: ${missingHeaders.join(', ')}`
        });
        return result;
      }

      // Parse data rows
      for (let i = 1; i < lines.length; i++) {
        try {
          const values = this.parseCSVLine(lines[i]);
          const quote = this.parseQuoteFromCSVRow(headers, values);

          if (quote) {
            result.quotes.push(quote);
            result.success++;
          } else {
            result.failed++;
            result.errors.push({ row: i + 1, error: 'Invalid quote data' });
          }
        } catch (error: any) {
          result.failed++;
          result.errors.push({
            row: i + 1,
            error: error.message || 'Failed to parse row'
          });
        }
      }
    } catch (error: any) {
      result.errors.push({ row: 0, error: error.message || 'Failed to read file' });
    }

    return result;
  }

  /**
   * Export quotes to CSV format
   */
  exportQuotesToCSV(
    quotes: Quote[],
    options: CSVExportOptions = {}
  ): string {
    const {
      includeItems = true,
      includeMetadata = true,
      dateFormat = 'iso'
    } = options;

    const headers: string[] = [
      'quoteNumber',
      'customerName',
      'customerEmail',
      'customerTier',
      'status',
      'subtotal',
      'discount',
      'discountPercentage',
      'tax',
      'total',
      'marginPercentage',
      'terms',
      'validUntil',
      'createdAt',
      'updatedAt'
    ];

    if (includeItems) {
      headers.push('itemCount', 'itemsJSON');
    }

    if (includeMetadata) {
      headers.push('createdBy', 'version', 'templateId', 'tags');
    }

    const rows: string[] = [headers.join(',')];

    quotes.forEach(quote => {
      const row: string[] = [
        this.escapeCSV(quote.quoteNumber),
        this.escapeCSV(quote.customerName),
        this.escapeCSV(quote.customerEmail || ''),
        this.escapeCSV(quote.customerTier || ''),
        this.escapeCSV(quote.status),
        quote.subtotal.toString(),
        quote.discount.toString(),
        quote.discountPercentage.toString(),
        quote.tax.toString(),
        quote.total.toString(),
        quote.marginPercentage?.toString() ?? '',
        this.escapeCSV(quote.terms || ''),
        this.formatDate(quote.validUntil, dateFormat),
        this.formatDate(quote.createdAt, dateFormat),
        this.formatDate(quote.updatedAt, dateFormat)
      ];

      if (includeItems) {
        row.push((quote.items?.length || 0).toString());
        row.push(this.escapeCSV(JSON.stringify(quote.items || [])));
      }

      if (includeMetadata) {
        row.push(this.escapeCSV(quote.createdBy || ''));
        row.push((quote.version || 1).toString());
        row.push(this.escapeCSV(quote.templateId || ''));
        row.push(this.escapeCSV(quote.tags?.join(';') || ''));
      }

      rows.push(row.join(','));
    });

    return rows.join('\n');
  }

  /**
   * Download CSV file to browser
   */
  downloadCSV(filename: string, csvContent: string): void {
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');

    if (link.download !== undefined) {
      const url = URL.createObjectURL(blob);
      link.setAttribute('href', url);
      link.setAttribute('download', filename);
      link.style.visibility = 'hidden';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }
  }

  /**
   * Export quotes and trigger download
   */
  exportAndDownload(
    quotes: Quote[],
    filename: string = 'quotes-export.csv',
    options?: CSVExportOptions
  ): void {
    const csv = this.exportQuotesToCSV(quotes, options);
    this.downloadCSV(filename, csv);
  }

  /**
   * Import quotes from template format (simplified CSV)
   * Format: productName, quantity, unitPrice, customerName, discount%
   */
  async importFromSimplifiedCSV(file: File): Promise<CSVImportResult> {
    const result: CSVImportResult = {
      success: 0,
      failed: 0,
      errors: [],
      quotes: []
    };

    try {
      const text = await file.text();
      const lines = text.split('\n').filter(line => line.trim());

      if (lines.length === 0) {
        result.errors.push({ row: 0, error: 'Empty CSV file' });
        return result;
      }

      // Parse header
      const headers = this.parseCSVLine(lines[0]);
      const requiredHeaders = ['productName', 'quantity', 'unitPrice', 'customerName'];

      const missingHeaders = requiredHeaders.filter(h => !headers.includes(h));
      if (missingHeaders.length > 0) {
        result.errors.push({
          row: 0,
          error: `Missing required headers: ${missingHeaders.join(', ')}`
        });
        return result;
      }

      // Group rows by customer
      const quotesByCustomer: Map<string, Array<{ row: number; values: string[] }>> = new Map();

      for (let i = 1; i < lines.length; i++) {
        const values = this.parseCSVLine(lines[i]);
        const customerName = values[headers.indexOf('customerName')];

        if (!quotesByCustomer.has(customerName)) {
          quotesByCustomer.set(customerName, []);
        }

        quotesByCustomer.get(customerName)!.push({ row: i + 1, values });
      }

      // Create quotes from grouped data
      for (const [customerName, rows] of quotesByCustomer.entries()) {
        try {
          const items: Omit<QuoteItem, 'id'>[] = [];
          let discount = 0;

          for (const { row, values } of rows) {
            try {
              const productName = values[headers.indexOf('productName')];
              const quantity = parseFloat(values[headers.indexOf('quantity')]);
              const unitPrice = parseFloat(values[headers.indexOf('unitPrice')]);
              const discountIdx = headers.indexOf('discount');

              if (discountIdx >= 0 && values[discountIdx]) {
                discount = parseFloat(values[discountIdx].replace('%', ''));
              }

              const total = quantity * unitPrice;

              items.push({
                productId: `prod_${Date.now()}_${Math.random()}`,
                productName,
                productSku: '',
                quantity,
                unitPrice,
                listPrice: unitPrice,
                discount: 0,
                total
              });
            } catch (error: any) {
              result.errors.push({
                row,
                error: `Invalid item data: ${error.message}`
              });
            }
          }

          if (items.length > 0) {
            const subtotal = items.reduce((sum, item) => sum + item.total, 0);
            const discountAmount = subtotal * (discount / 100);
            const total = subtotal - discountAmount;

            const quote: Partial<Quote> = {
              customerName,
              subtotal,
              discount: discountAmount,
              discountPercentage: discount,
              tax: 0,
              total,
              status: 'draft',
              marginPercentage: 25, // Default margin
              terms: 'Net 30 days',
              validUntil: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
            };

            result.quotes.push(quote);
            result.success++;
          }
        } catch (error: any) {
          result.failed++;
          result.errors.push({
            row: rows[0].row,
            error: `Failed to create quote for ${customerName}: ${error.message}`
          });
        }
      }
    } catch (error: any) {
      result.errors.push({ row: 0, error: error.message || 'Failed to read file' });
    }

    return result;
  }

  /**
   * Export quotes to Excel-friendly format (tab-separated)
   */
  exportToExcel(quotes: Quote[]): string {
    const csv = this.exportQuotesToCSV(quotes, {
      includeItems: true,
      includeMetadata: true,
      dateFormat: 'us'
    });

    // Convert commas to tabs for Excel
    return csv.split('\n').map(line => {
      const values = this.parseCSVLine(line);
      return values.join('\t');
    }).join('\n');
  }

  // ===== Private Helper Methods =====

  private parseCSVLine(line: string): string[] {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const char = line[i];

      if (char === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (char === ',' && !inQuotes) {
        result.push(current.trim());
        current = '';
      } else {
        current += char;
      }
    }

    result.push(current.trim());
    return result;
  }

  private escapeCSV(value: string): string {
    if (!value) return '';

    // Escape quotes and wrap in quotes if contains comma, quote, or newline
    if (value.includes(',') || value.includes('"') || value.includes('\n')) {
      return `"${value.replace(/"/g, '""')}"`;
    }

    return value;
  }

  private formatDate(date: Date | string | undefined, format: 'iso' | 'us' | 'eu'): string {
    if (!date) return '';

    const d = typeof date === 'string' ? new Date(date) : date;

    if (isNaN(d.getTime())) return '';

    switch (format) {
      case 'us':
        return `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}`;
      case 'eu':
        return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
      case 'iso':
      default:
        return d.toISOString();
    }
  }

  private parseQuoteFromCSVRow(headers: string[], values: string[]): Partial<Quote> | null {
    try {
      const getHeader = (name: string): string => {
        const idx = headers.indexOf(name);
        return idx >= 0 ? values[idx] : '';
      };

      const customerName = getHeader('customerName');
      if (!customerName) return null;

      // Parse items if present (stored but not used in partial Quote return)
      const itemsJSON = getHeader('itemsJSON');
      if (itemsJSON) {
        try {
          JSON.parse(itemsJSON); // Validate JSON format
        } catch {
          // Invalid JSON, skip items
        }
      }

      // Parse dates
      const parseDate = (dateStr: string): Date | undefined => {
        if (!dateStr) return undefined;
        const date = new Date(dateStr);
        return isNaN(date.getTime()) ? undefined : date;
      };

      const quote: Partial<Quote> = {
        customerName,
        customerEmail: getHeader('customerEmail') || undefined,
        customerTier: (getHeader('customerTier') as Quote['customerTier']) || undefined,
        status: (getHeader('status') as Quote['status']) || 'draft',
        subtotal: parseFloat(getHeader('subtotal')) || 0,
        discount: parseFloat(getHeader('discount')) || 0,
        discountPercentage: parseFloat(getHeader('discountPercentage')) || 0,
        tax: parseFloat(getHeader('tax')) || 0,
        total: parseFloat(getHeader('total')) || 0,
        marginPercentage: parseFloat(getHeader('marginPercentage')) || 25,
        terms: getHeader('terms') || undefined,
        validUntil: parseDate(getHeader('validUntil')),
        createdBy: getHeader('createdBy') || undefined,
        version: parseInt(getHeader('version')) || undefined,
        templateId: getHeader('templateId') || undefined,
        tags: getHeader('tags') ? getHeader('tags').split(';') : undefined
      };

      return quote;
    } catch (error) {
      return null;
    }
  }
}

export const bulkOperationsService = new BulkOperationsService();
