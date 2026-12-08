// Query processing service for natural language and SQL queries

interface QueryResult {
  data: any[];
  columns: string[];
  message?: string;
  explanation?: string;
  insights?: string[];
}

interface DataContext {
  configuration: any;
  quotes: any[];
}

/**
 * Generate natural language explanation for query results
 */
function generateExplanation(
  query: string,
  data: any[],
  dataset: string,
  context: DataContext
): { explanation: string; insights: string[] } {
  const lowerQuery = query.toLowerCase();
  const insights: string[] = [];
  let explanation = '';

  if (data.length === 0) {
    explanation = `No ${dataset} matched your query criteria. Try adjusting your search parameters or filters.`;
    return { explanation, insights };
  }

  // Products explanations
  if (dataset === 'products') {
    if (lowerQuery.includes('margin')) {
      const avgMargin = data.reduce((sum, p) => sum + (p.margin || 0), 0) / data.length;
      const numberMatch = lowerQuery.match(/(\d+(?:\.\d+)?)/);
      const threshold = numberMatch ? parseFloat(numberMatch[1]) : null;

      if (lowerQuery.includes('below') && threshold) {
        explanation = `Found ${data.length} products with profit margins below ${threshold}%. These products may need pricing review or cost optimization.`;
        insights.push(`Average margin of these products is ${avgMargin.toFixed(1)}%`);

        const lowestMargin = Math.min(...data.map((p: any) => p.margin || 0));
        insights.push(`Lowest margin is ${lowestMargin.toFixed(1)}% - consider repricing this product`);

        if (avgMargin < 15) {
          insights.push('⚠️ Several products are below healthy margin thresholds (15-20%)');
        }
      } else if (lowerQuery.includes('above') && threshold) {
        explanation = `Found ${data.length} products with strong profit margins above ${threshold}%. These are your most profitable products.`;
        insights.push(`Average margin of these products is ${avgMargin.toFixed(1)}%`);
        insights.push(`These products contribute significantly to overall profitability`);
      }
    } else if (lowerQuery.includes('low stock') || lowerQuery.includes('stock')) {
      const totalStock = data.reduce((sum, p) => sum + (p.stock || 0), 0);
      explanation = `Found ${data.length} products with low inventory levels. Total stock across these items is ${totalStock} units.`;
      insights.push('Consider placing replenishment orders to avoid stockouts');

      const criticalStock = data.filter((p: any) => p.stock < 5);
      if (criticalStock.length > 0) {
        insights.push(`⚠️ ${criticalStock.length} products have critically low stock (< 5 units)`);
      }
    } else if (lowerQuery.includes('inactive')) {
      explanation = `Found ${data.length} inactive products in your catalog. These products are not currently available for quoting.`;
      insights.push('Review these products to determine if they should be reactivated or removed');
    } else if (lowerQuery.includes('top') || lowerQuery.includes('highest') || lowerQuery.includes('expensive')) {
      const totalValue = data.reduce((sum, p) => sum + (p.listPrice || 0), 0);
      explanation = `Showing your ${data.length} most expensive products with a combined list price value of $${totalValue.toLocaleString()}.`;
      insights.push('These premium products typically have higher margins');
    } else {
      const totalProducts = context.configuration.productCatalog.length;
      const percentageShown = ((data.length / totalProducts) * 100).toFixed(0);
      explanation = `Showing ${data.length} products (${percentageShown}% of your catalog). Your product inventory is ready for quoting.`;
    }
  }

  // Quotes explanations
  else if (dataset === 'quotes') {
    const totalValue = data.reduce((sum, q) => sum + (q.total || q.totalAmount || 0), 0);

    if (lowerQuery.includes('week') || lowerQuery.includes('7 days')) {
      explanation = `${data.length} quotes were created in the last 7 days with a total value of $${totalValue.toLocaleString()}.`;
      insights.push(`Average quote value: $${(totalValue / data.length).toLocaleString()}`);

      const approved = data.filter((q: any) => q.status === 'approved').length;
      const approvalRate = ((approved / data.length) * 100).toFixed(0);
      insights.push(`${approvalRate}% approval rate this week`);
    } else if (lowerQuery.includes('month') || lowerQuery.includes('30 days')) {
      explanation = `${data.length} quotes were created in the last 30 days, representing $${totalValue.toLocaleString()} in potential revenue.`;
      insights.push(`Average quote value: $${(totalValue / data.length).toLocaleString()}`);
    } else if (lowerQuery.includes('draft')) {
      explanation = `You have ${data.length} draft quotes worth $${totalValue.toLocaleString()} waiting to be finalized and sent to customers.`;
      insights.push('Complete and send these quotes to increase conversion rate');
    } else if (lowerQuery.includes('sent')) {
      explanation = `${data.length} quotes have been sent to customers, totaling $${totalValue.toLocaleString()} in potential revenue.`;
      insights.push('Follow up with customers to close these opportunities');
    } else if (lowerQuery.includes('above') || lowerQuery.includes('below')) {
      explanation = `Found ${data.length} quotes matching your value criteria, with a combined total of $${totalValue.toLocaleString()}.`;
      insights.push(`Average quote value: $${(totalValue / data.length).toLocaleString()}`);
    } else if (lowerQuery.includes('total') || lowerQuery.includes('revenue')) {
      explanation = `Your total pipeline value across ${data[0].quoteCount} quotes is $${data[0].totalRevenue.toLocaleString()}.`;
      insights.push('This represents the sum of all quotes regardless of status');
    } else {
      explanation = `Showing ${data.length} quotes from your pipeline with a total value of $${totalValue.toLocaleString()}.`;

      const statusBreakdown = data.reduce((acc: any, q: any) => {
        acc[q.status] = (acc[q.status] || 0) + 1;
        return acc;
      }, {});

      Object.entries(statusBreakdown).forEach(([status, count]) => {
        insights.push(`${count} ${status} quotes`);
      });
    }
  }

  // Business Rules explanations
  else if (dataset === 'rules') {
    if (lowerQuery.includes('inactive')) {
      explanation = `Found ${data.length} inactive business rules that are not currently being applied to quotes.`;
      insights.push('Review these rules to determine if they should be reactivated');
    } else if (lowerQuery.includes('active')) {
      explanation = `You have ${data.length} active business rules that are automatically applied during quote generation.`;
      insights.push('These rules help ensure consistent pricing and discounting');
    } else if (lowerQuery.includes('percentage')) {
      explanation = `Found ${data.length} percentage-based discount rules in your system.`;
      const avgValue = data.reduce((sum, r) => sum + (r.value || 0), 0) / data.length;
      insights.push(`Average discount value: ${avgValue.toFixed(1)}%`);
    } else {
      const activeCount = data.filter((r: any) => r.active).length;
      explanation = `Showing all ${data.length} business rules. ${activeCount} are currently active and will be applied to new quotes.`;
    }
  }

  // Integrations explanations
  else if (dataset === 'integrations') {
    if (data.length === 0) {
      explanation = 'No integrations are currently configured. Connect your ERP or CRM system to sync data automatically.';
    } else {
      const syncEnabled = data.filter((i: any) => i.syncEnabled).length;
      explanation = `You have ${data.length} integration${data.length > 1 ? 's' : ''} configured. ${syncEnabled} ${syncEnabled === 1 ? 'is' : 'are'} actively syncing data.`;

      data.forEach((integration: any) => {
        if (integration.syncEnabled) {
          insights.push(`${integration.system} (${integration.type}) is syncing automatically`);
        }
      });
    }
  }

  return { explanation, insights };
}

/**
 * Process natural language queries and convert them to data operations
 */
function processNaturalLanguageQuery(
  query: string,
  dataset: string,
  context: DataContext
): QueryResult {
  const lowerQuery = query.toLowerCase();

  // Business Rules queries
  if (dataset === 'rules') {
    const rules = context.configuration.businessRules.discountRules;
    let data = rules;
    let columns = ['id', 'name', 'type', 'value', 'minQuantity', 'maxQuantity', 'active'];
    let message = '';

    if (lowerQuery.includes('inactive') || lowerQuery.includes('disabled')) {
      data = rules.filter((r: any) => !r.active);
      message = `Found ${data.length} inactive business rule${data.length !== 1 ? 's' : ''}`;
    } else if (lowerQuery.includes('active') || lowerQuery.includes('enabled')) {
      data = rules.filter((r: any) => r.active);
      message = `Found ${data.length} active business rule${data.length !== 1 ? 's' : ''}`;
    } else if (lowerQuery.includes('percentage') || lowerQuery.includes('%')) {
      data = rules.filter((r: any) => r.type === 'percentage');
      message = `Found ${data.length} percentage-based rule${data.length !== 1 ? 's' : ''}`;
    } else {
      message = `Showing all ${rules.length} business rules`;
    }

    const { explanation, insights } = generateExplanation(query, data, dataset, context);

    return {
      data,
      columns,
      message,
      explanation,
      insights,
    };
  }

  // Product Catalog queries
  if (dataset === 'products') {
    const products = context.configuration.productCatalog;
    const columns = ['sku', 'name', 'category', 'listPrice', 'costPrice', 'margin', 'stock', 'active'];

    // Extract numeric threshold if present
    const numberMatch = lowerQuery.match(/(\d+(?:\.\d+)?)/);
    const threshold = numberMatch ? parseFloat(numberMatch[1]) : null;

    let data: any[] = [];
    let message = '';

    if (lowerQuery.includes('margin') && lowerQuery.includes('below') && threshold) {
      data = products
        .map((p: any) => ({
          ...p,
          margin: p.listPrice > 0 ? ((p.listPrice - p.costPrice) / p.listPrice * 100) : 0,
        }))
        .filter((p: any) => p.margin < threshold);
      message = `Found ${data.length} product${data.length !== 1 ? 's' : ''} with margins below ${threshold}%`;
    } else if (lowerQuery.includes('margin') && lowerQuery.includes('above') && threshold) {
      data = products
        .map((p: any) => ({
          ...p,
          margin: p.listPrice > 0 ? ((p.listPrice - p.costPrice) / p.listPrice * 100) : 0,
        }))
        .filter((p: any) => p.margin > threshold);
      message = `Found ${data.length} product${data.length !== 1 ? 's' : ''} with margins above ${threshold}%`;
    } else if (lowerQuery.includes('low stock') || (lowerQuery.includes('stock') && lowerQuery.includes('below') && threshold)) {
      const stockThreshold = threshold || 10;
      data = products.filter((p: any) => p.stock < stockThreshold);
      message = `Found ${data.length} product${data.length !== 1 ? 's' : ''} with stock below ${stockThreshold}`;
    } else if (lowerQuery.includes('inactive') || lowerQuery.includes('disabled')) {
      data = products.filter((p: any) => !p.active);
      message = `Found ${data.length} inactive product${data.length !== 1 ? 's' : ''}`;
    } else if (lowerQuery.includes('active') || lowerQuery.includes('enabled')) {
      data = products.filter((p: any) => p.active);
      message = `Found ${data.length} active product${data.length !== 1 ? 's' : ''}`;
    } else if (lowerQuery.includes('category') || lowerQuery.includes('categories')) {
      const categories = [...new Set(products.map((p: any) => p.category))] as string[];
      data = categories.map((cat: string) => ({
        category: cat,
        count: products.filter((p: any) => p.category === cat).length,
      }));
      message = `Found ${categories.length} unique product categories`;

      const { explanation, insights } = generateExplanation(query, data, dataset, context);
      return {
        data,
        columns: ['category', 'count'],
        message,
        explanation,
        insights,
      };
    } else if (lowerQuery.includes('top') || lowerQuery.includes('highest') || lowerQuery.includes('most expensive')) {
      const count = threshold || 10;
      data = [...products]
        .sort((a: any, b: any) => b.listPrice - a.listPrice)
        .slice(0, count);
      message = `Showing top ${data.length} most expensive products`;
    } else {
      // Add margin to all products for display
      data = products.map((p: any) => ({
        ...p,
        margin: p.listPrice > 0 ? ((p.listPrice - p.costPrice) / p.listPrice * 100) : 0,
      }));
      message = `Showing all ${products.length} products`;
    }

    const { explanation, insights } = generateExplanation(query, data, dataset, context);

    return {
      data,
      columns,
      message,
      explanation,
      insights,
    };
  }

  // Quotes queries
  if (dataset === 'quotes') {
    const quotes = context.quotes;
    const columns = ['id', 'customerName', 'status', 'items', 'totalAmount', 'createdAt'];
    let data: any[] = [];
    let message = '';

    if (lowerQuery.includes('this week') || lowerQuery.includes('last 7 days')) {
      const weekAgo = new Date();
      weekAgo.setDate(weekAgo.getDate() - 7);
      data = quotes.filter((q: any) => new Date(q.createdAt) >= weekAgo);
      message = `Found ${data.length} quote${data.length !== 1 ? 's' : ''} created in the last 7 days`;
    } else if (lowerQuery.includes('this month') || lowerQuery.includes('last 30 days')) {
      const monthAgo = new Date();
      monthAgo.setDate(monthAgo.getDate() - 30);
      data = quotes.filter((q: any) => new Date(q.createdAt) >= monthAgo);
      message = `Found ${data.length} quote${data.length !== 1 ? 's' : ''} created in the last 30 days`;
    } else if (lowerQuery.includes('draft')) {
      data = quotes.filter((q: any) => q.status === 'draft');
      message = `Found ${data.length} draft quote${data.length !== 1 ? 's' : ''}`;
    } else if (lowerQuery.includes('sent')) {
      data = quotes.filter((q: any) => q.status === 'sent');
      message = `Found ${data.length} sent quote${data.length !== 1 ? 's' : ''}`;
    } else if (lowerQuery.includes('pending')) {
      data = quotes.filter((q: any) => q.status === 'pending');
      message = `Found ${data.length} pending quote${data.length !== 1 ? 's' : ''}`;
    } else {
      const numberMatch = lowerQuery.match(/(\d+(?:\.\d+)?)/);
      const threshold = numberMatch ? parseFloat(numberMatch[1]) : null;

      if (lowerQuery.includes('above') && threshold) {
        data = quotes.filter((q: any) => q.totalAmount > threshold);
        message = `Found ${data.length} quote${data.length !== 1 ? 's' : ''} above $${threshold}`;
      } else if (lowerQuery.includes('below') && threshold) {
        data = quotes.filter((q: any) => q.totalAmount < threshold);
        message = `Found ${data.length} quote${data.length !== 1 ? 's' : ''} below $${threshold}`;
      } else if (lowerQuery.includes('total') || lowerQuery.includes('sum') || lowerQuery.includes('revenue')) {
        const total = quotes.reduce((sum: number, q: any) => sum + q.totalAmount, 0);
        data = [{ totalRevenue: total, quoteCount: quotes.length }];
        message = `Total revenue from ${quotes.length} quotes`;

        const { explanation, insights } = generateExplanation(query, data, dataset, context);
        return {
          data,
          columns: ['totalRevenue', 'quoteCount'],
          message,
          explanation,
          insights,
        };
      } else {
        data = quotes;
        message = `Showing all ${quotes.length} quotes`;
      }
    }

    const { explanation, insights } = generateExplanation(query, data, dataset, context);

    return {
      data,
      columns,
      message,
      explanation,
      insights,
    };
  }

  // Integrations queries
  if (dataset === 'integrations') {
    const integrations: any[] = [];
    const erpConfig = (window as any).integrationService?.getConfig();

    if (erpConfig?.erp) {
      integrations.push({
        type: 'ERP',
        system: erpConfig.erp.type,
        endpoint: erpConfig.erp.endpoint,
        connected: true,
        syncEnabled: erpConfig.erp.syncEnabled,
      });
    }

    if (erpConfig?.crm) {
      integrations.push({
        type: 'CRM',
        system: erpConfig.crm.type,
        endpoint: erpConfig.crm.endpoint,
        connected: true,
        syncEnabled: erpConfig.crm.syncEnabled,
      });
    }

    const columns = ['type', 'system', 'endpoint', 'connected', 'syncEnabled'];
    let data = integrations;
    let message = '';

    if (lowerQuery.includes('enabled') || lowerQuery.includes('active')) {
      data = integrations.filter((i: any) => i.syncEnabled);
      message = `Found ${data.length} enabled integration${data.length !== 1 ? 's' : ''}`;
    } else if (lowerQuery.includes('disabled') || lowerQuery.includes('inactive')) {
      data = integrations.filter((i: any) => !i.syncEnabled);
      message = `Found ${data.length} disabled integration${data.length !== 1 ? 's' : ''}`;
    } else {
      message = integrations.length === 0
        ? 'No integrations configured'
        : `Showing ${integrations.length} configured integration${integrations.length !== 1 ? 's' : ''}`;
    }

    const { explanation, insights } = generateExplanation(query, data, dataset, context);

    return {
      data,
      columns,
      message,
      explanation,
      insights,
    };
  }

  return {
    data: [],
    columns: [],
    message: 'Could not process query. Try rephrasing or use SQL mode.',
  };
}

/**
 * Process SQL queries (basic implementation for local datasets)
 */
function processSQLQuery(
  query: string,
  dataset: string,
  context: DataContext
): QueryResult {
  const lowerQuery = query.toLowerCase().trim();

  // Get the appropriate dataset
  let data: any[] = [];
  let columns: string[] = [];

  if (dataset === 'rules') {
    data = context.configuration.businessRules.discountRules;
    columns = ['id', 'name', 'type', 'value', 'minQuantity', 'maxQuantity', 'active'];
  } else if (dataset === 'products') {
    data = context.configuration.productCatalog.map((p: any) => ({
      ...p,
      margin: p.listPrice > 0 ? ((p.listPrice - p.costPrice) / p.listPrice * 100) : 0,
    }));
    columns = ['sku', 'name', 'category', 'listPrice', 'costPrice', 'margin', 'stock', 'active'];
  } else if (dataset === 'quotes') {
    data = context.quotes;
    columns = ['id', 'customerName', 'status', 'items', 'totalAmount', 'createdAt'];
  } else if (dataset === 'integrations') {
    const erpConfig = (window as any).integrationService?.getConfig();
    data = [];
    if (erpConfig?.erp) {
      data.push({
        type: 'ERP',
        system: erpConfig.erp.type,
        endpoint: erpConfig.erp.endpoint,
        connected: true,
        syncEnabled: erpConfig.erp.syncEnabled,
      });
    }
    if (erpConfig?.crm) {
      data.push({
        type: 'CRM',
        system: erpConfig.crm.type,
        endpoint: erpConfig.crm.endpoint,
        connected: true,
        syncEnabled: erpConfig.crm.syncEnabled,
      });
    }
    columns = ['type', 'system', 'endpoint', 'connected', 'syncEnabled'];
  }

  // Basic WHERE clause parsing
  if (lowerQuery.includes('where')) {
    const whereMatch = lowerQuery.match(/where\s+(.+?)(?:order by|limit|$)/);
    if (whereMatch) {
      const whereClause = whereMatch[1].trim();

      // Parse simple conditions (field = value, field > value, etc.)
      const conditionMatch = whereClause.match(/(\w+)\s*([=<>]+)\s*(.+)/);
      if (conditionMatch) {
        const [, field, operator, valueStr] = conditionMatch;
        const value = valueStr.replace(/['"`]/g, '').trim();

        data = data.filter((row: any) => {
          const rowValue = row[field];

          if (operator === '=') {
            return String(rowValue).toLowerCase() === value.toLowerCase();
          } else if (operator === '>') {
            return parseFloat(rowValue) > parseFloat(value);
          } else if (operator === '<') {
            return parseFloat(rowValue) < parseFloat(value);
          } else if (operator === '>=') {
            return parseFloat(rowValue) >= parseFloat(value);
          } else if (operator === '<=') {
            return parseFloat(rowValue) <= parseFloat(value);
          }

          return true;
        });
      }
    }
  }

  // Basic ORDER BY parsing
  if (lowerQuery.includes('order by')) {
    const orderMatch = lowerQuery.match(/order by\s+(\w+)(?:\s+(asc|desc))?/);
    if (orderMatch) {
      const [, field, direction] = orderMatch;
      const isDesc = direction?.toLowerCase() === 'desc';

      data = [...data].sort((a: any, b: any) => {
        const aVal = a[field];
        const bVal = b[field];

        if (typeof aVal === 'number' && typeof bVal === 'number') {
          return isDesc ? bVal - aVal : aVal - bVal;
        }

        return isDesc
          ? String(bVal).localeCompare(String(aVal))
          : String(aVal).localeCompare(String(bVal));
      });
    }
  }

  // Basic LIMIT parsing
  if (lowerQuery.includes('limit')) {
    const limitMatch = lowerQuery.match(/limit\s+(\d+)/);
    if (limitMatch) {
      const limit = parseInt(limitMatch[1]);
      data = data.slice(0, limit);
    }
  }

  // Parse SELECT columns
  if (lowerQuery.startsWith('select')) {
    const selectMatch = lowerQuery.match(/select\s+(.+?)\s+from/);
    if (selectMatch) {
      const selectClause = selectMatch[1].trim();
      if (selectClause !== '*') {
        const selectedColumns = selectClause.split(',').map(c => c.trim());
        columns = selectedColumns;

        // Filter data to only include selected columns
        data = data.map((row: any) => {
          const filteredRow: any = {};
          selectedColumns.forEach(col => {
            filteredRow[col] = row[col];
          });
          return filteredRow;
        });
      }
    }
  }

  const { explanation, insights } = generateExplanation(query, data, dataset, context);

  return {
    data,
    columns,
    message: `Query executed successfully. ${data.length} row${data.length !== 1 ? 's' : ''} returned.`,
    explanation,
    insights,
  };
}

/**
 * Main query processing function
 */
export async function processQuery(
  query: string,
  mode: 'natural' | 'sql',
  dataset: string,
  context: DataContext
): Promise<QueryResult> {
  try {
    if (mode === 'natural') {
      return processNaturalLanguageQuery(query, dataset, context);
    } else {
      return processSQLQuery(query, dataset, context);
    }
  } catch (error) {
    console.error('Query processing error:', error);
    return {
      data: [],
      columns: [],
      message: `Error processing query: ${error instanceof Error ? error.message : 'Unknown error'}`,
    };
  }
}

export { processNaturalLanguageQuery };

export default {
  processQuery,
  processNaturalLanguageQuery,
};
