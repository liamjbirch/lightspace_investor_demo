import type { QuoteTemplate, Quote, QuoteItem } from '../types';

class TemplateService {
  private templates: Map<string, QuoteTemplate> = new Map();
  private readonly STORAGE_KEY = 'docuscout_quote_templates';

  constructor() {
    this.loadFromStorage();
    this.initializeDefaultTemplates();
  }

  // ===== Storage Management =====
  private loadFromStorage(): void {
    const stored = localStorage.getItem(this.STORAGE_KEY);
    if (stored) {
      const data = JSON.parse(stored);
      this.templates = new Map(
        data.map((template: QuoteTemplate) => [template.id, {
          ...template,
          createdAt: new Date(template.createdAt),
          updatedAt: new Date(template.updatedAt)
        }])
      );
    }
  }

  private saveToStorage(): void {
    const data = Array.from(this.templates.values());
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(data));
  }

  // ===== Initialize Default Templates =====
  private initializeDefaultTemplates(): void {
    // Templates are user-managed only; no default sample templates.
  }

  // ===== CRUD Operations =====
  createTemplate(template: Omit<QuoteTemplate, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'usageCount'>): QuoteTemplate {
    const newTemplate: QuoteTemplate = {
      ...template,
      id: this.generateId(),
      createdAt: new Date(),
      updatedAt: new Date(),
      createdBy: 'current-user',  // Will be replaced with actual user
      usageCount: 0
    };

    this.templates.set(newTemplate.id, newTemplate);
    this.saveToStorage();
    return newTemplate;
  }

  getTemplate(id: string): QuoteTemplate | undefined {
    return this.templates.get(id);
  }

  getAllTemplates(): QuoteTemplate[] {
    return Array.from(this.templates.values())
      .sort((a, b) => b.usageCount - a.usageCount); // Most used first
  }

  getTemplatesByTier(tier: QuoteTemplate['customerTier']): QuoteTemplate[] {
    return this.getAllTemplates().filter(t => t.customerTier === tier);
  }

  getTemplatesByTag(tag: string): QuoteTemplate[] {
    return this.getAllTemplates().filter(t => t.tags.includes(tag));
  }

  updateTemplate(id: string, updates: Partial<QuoteTemplate>): QuoteTemplate | null {
    const template = this.templates.get(id);
    if (!template) return null;

    const updated = {
      ...template,
      ...updates,
      updatedAt: new Date()
    };

    this.templates.set(id, updated);
    this.saveToStorage();
    return updated;
  }

  deleteTemplate(id: string): boolean {
    const deleted = this.templates.delete(id);
    if (deleted) {
      this.saveToStorage();
    }
    return deleted;
  }

  // ===== Template to Quote Conversion =====
  createQuoteFromTemplate(
    templateId: string,
    customerName: string,
    customizations?: {
      customerEmail?: string;
      customerTier?: Quote['customerTier'];
      quantityMultiplier?: number;
      additionalItems?: Omit<QuoteItem, 'id'>[];
      customDiscount?: number;
    }
  ): Partial<Quote> | null {
    const template = this.templates.get(templateId);
    if (!template) return null;

    // Increment usage count
    template.usageCount++;
    this.saveToStorage();

    // Build quote items from template
    const items: Omit<QuoteItem, 'id'>[] = template.items.map(item => ({
      ...item,
      quantity: item.quantity * (customizations?.quantityMultiplier || 1)
    }));

    // Add additional items if provided
    if (customizations?.additionalItems) {
      items.push(...customizations.additionalItems);
    }

    // Calculate totals
    const subtotal = items.reduce((sum, item) => sum + item.total, 0);
    const discountPercent = customizations?.customDiscount ?? template.defaultDiscount ?? 0;
    const discount = subtotal * (discountPercent / 100);
    const total = subtotal - discount;

    // Calculate validation date
    const validUntil = new Date();
    validUntil.setDate(validUntil.getDate() + (template.validityDays || 30));

    return {
      customerName,
      customerEmail: customizations?.customerEmail,
      customerTier: customizations?.customerTier || template.customerTier,
      // items will be added with IDs by the calling code
      subtotal,
      discount,
      discountPercentage: discountPercent,
      tax: 0,
      total,
      terms: template.terms,
      validUntil,
      templateId: template.id,
      tags: template.tags,
      status: 'draft'
    };
  }

  // ===== Search & Filter =====
  searchTemplates(query: string): QuoteTemplate[] {
    const lowerQuery = query.toLowerCase();
    return this.getAllTemplates().filter(template =>
      template.name.toLowerCase().includes(lowerQuery) ||
      template.description.toLowerCase().includes(lowerQuery) ||
      template.tags.some(tag => tag.toLowerCase().includes(lowerQuery))
    );
  }

  // ===== Analytics =====
  getTemplateStats() {
    const templates = this.getAllTemplates();
    return {
      totalTemplates: templates.length,
      totalUsage: templates.reduce((sum, t) => sum + t.usageCount, 0),
      avgUsagePerTemplate: templates.length > 0
        ? templates.reduce((sum, t) => sum + t.usageCount, 0) / templates.length
        : 0,
      mostUsedTemplate: templates.length > 0
        ? templates.reduce((prev, current) =>
            current.usageCount > prev.usageCount ? current : prev
          )
        : null,
      templatesByTier: {
        standard: templates.filter(t => t.customerTier === 'standard').length,
        distributor: templates.filter(t => t.customerTier === 'distributor').length,
        enterprise: templates.filter(t => t.customerTier === 'enterprise').length,
        vip: templates.filter(t => t.customerTier === 'vip').length
      }
    };
  }

  // ===== Utilities =====
  private generateId(): string {
    return `tpl_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  // Export/Import for backup
  exportTemplates(): string {
    return JSON.stringify(Array.from(this.templates.values()), null, 2);
  }

  importTemplates(json: string): { success: number; failed: number } {
    try {
      const templates = JSON.parse(json) as QuoteTemplate[];
      let success = 0;
      let failed = 0;

      templates.forEach(template => {
        try {
          this.templates.set(template.id, {
            ...template,
            createdAt: new Date(template.createdAt),
            updatedAt: new Date(template.updatedAt)
          });
          success++;
        } catch (e) {
          failed++;
        }
      });

      this.saveToStorage();
      return { success, failed };
    } catch (e) {
      return { success: 0, failed: 0 };
    }
  }
}

export const templateService = new TemplateService();
