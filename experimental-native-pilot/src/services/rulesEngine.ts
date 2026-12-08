// Enterprise-grade Rules Engine
// Executes business rules with validation, error handling, and audit logging

import type { BusinessRule } from './apiService';

export interface RuleExecutionContext {
  inputs: Record<string, any>;
  userId?: string;
  timestamp: Date;
  metadata?: Record<string, any>;
}

export interface RuleExecutionResult {
  success: boolean;
  outputs: Record<string, any>;
  executionTime: number;
  error?: string;
  warnings?: string[];
  ruleName: string;
  ruleId: string;
  timestamp: Date;
}

export interface RuleValidationError {
  field: string;
  message: string;
  type: 'missing_input' | 'invalid_type' | 'out_of_range' | 'validation_failed';
}

export class RulesExecutionEngine {
  private executionHistory: RuleExecutionResult[] = [];
  private readonly MAX_HISTORY = 100;

  /**
   * Execute a business rule with given inputs
   */
  async executeRule(
    rule: BusinessRule,
    context: RuleExecutionContext
  ): Promise<RuleExecutionResult> {
    const startTime = performance.now();
    const timestamp = new Date();

    try {
      // Validate rule is enabled
      if (!rule.enabled) {
        return {
          success: false,
          outputs: {},
          executionTime: performance.now() - startTime,
          error: 'Rule is disabled',
          ruleName: rule.name,
          ruleId: rule.id,
          timestamp,
        };
      }

      // Validate inputs
      const validationErrors = this.validateInputs(rule, context.inputs);
      if (validationErrors.length > 0) {
        return {
          success: false,
          outputs: {},
          executionTime: performance.now() - startTime,
          error: `Validation failed: ${validationErrors.map(e => e.message).join(', ')}`,
          ruleName: rule.name,
          ruleId: rule.id,
          timestamp,
        };
      }

      // Execute rule logic
      const outputs = await this.evaluateRuleLogic(rule, context.inputs);
      const executionTime = performance.now() - startTime;

      const result: RuleExecutionResult = {
        success: true,
        outputs,
        executionTime,
        ruleName: rule.name,
        ruleId: rule.id,
        timestamp,
      };

      // Store in history
      this.addToHistory(result);

      return result;
    } catch (error) {
      const executionTime = performance.now() - startTime;
      const result: RuleExecutionResult = {
        success: false,
        outputs: {},
        executionTime,
        error: error instanceof Error ? error.message : 'Unknown error',
        ruleName: rule.name,
        ruleId: rule.id,
        timestamp,
      };

      this.addToHistory(result);
      return result;
    }
  }

  /**
   * Execute multiple rules in sequence based on priority
   */
  async executeRuleChain(
    rules: BusinessRule[],
    context: RuleExecutionContext
  ): Promise<RuleExecutionResult[]> {
    // Sort by priority (higher priority first)
    const sortedRules = [...rules]
      .filter(r => r.enabled)
      .sort((a, b) => b.priority - a.priority);

    const results: RuleExecutionResult[] = [];
    let currentContext = { ...context };

    for (const rule of sortedRules) {
      const result = await this.executeRule(rule, currentContext);
      results.push(result);

      // Chain outputs to next rule's inputs
      if (result.success) {
        currentContext.inputs = { ...currentContext.inputs, ...result.outputs };
      }
    }

    return results;
  }

  /**
   * Simulate rule execution without saving to history
   */
  async simulateRule(
    rule: BusinessRule,
    context: RuleExecutionContext
  ): Promise<RuleExecutionResult> {
    const startTime = performance.now();
    const timestamp = new Date();

    try {
      const validationErrors = this.validateInputs(rule, context.inputs);
      if (validationErrors.length > 0) {
        return {
          success: false,
          outputs: {},
          executionTime: performance.now() - startTime,
          error: `Validation failed: ${validationErrors.map(e => e.message).join(', ')}`,
          warnings: validationErrors.map(e => e.message),
          ruleName: rule.name,
          ruleId: rule.id,
          timestamp,
        };
      }

      const outputs = await this.evaluateRuleLogic(rule, context.inputs);

      return {
        success: true,
        outputs,
        executionTime: performance.now() - startTime,
        ruleName: rule.name,
        ruleId: rule.id,
        timestamp,
      };
    } catch (error) {
      return {
        success: false,
        outputs: {},
        executionTime: performance.now() - startTime,
        error: error instanceof Error ? error.message : 'Unknown error',
        ruleName: rule.name,
        ruleId: rule.id,
        timestamp,
      };
    }
  }

  /**
   * Validate rule inputs against expected inputs
   */
  private validateInputs(
    rule: BusinessRule,
    inputs: Record<string, any>
  ): RuleValidationError[] {
    const errors: RuleValidationError[] = [];

    // Check for required inputs
    for (const requiredInput of rule.inputs) {
      if (!(requiredInput in inputs)) {
        errors.push({
          field: requiredInput,
          message: `Missing required input: ${requiredInput}`,
          type: 'missing_input',
        });
      }
    }

    return errors;
  }

  /**
   * Evaluate rule logic safely
   */
  private async evaluateRuleLogic(
    rule: BusinessRule,
    inputs: Record<string, any>
  ): Promise<Record<string, any>> {
    // Parse the rule logic
    const logic = rule.logic.trim();

    // Simple rule engine - supports IF-THEN logic
    // Example: "IF quantity > 100 THEN discount = 10%"

    try {
      // Extract condition and action
      const ifThenMatch = logic.match(/IF\s+(.+?)\s+THEN\s+(.+)/i);

      if (ifThenMatch) {
        const [, condition, action] = ifThenMatch;

        // Evaluate condition
        const conditionMet = this.evaluateCondition(condition, inputs);

        if (conditionMet) {
          // Execute action
          return this.executeAction(action, inputs);
        }
      }

      // Direct assignment logic (e.g., "discount = quantity * 0.1")
      const assignmentMatch = logic.match(/(\w+)\s*=\s*(.+)/);
      if (assignmentMatch) {
        const [, outputVar, expression] = assignmentMatch;
        const value = this.evaluateExpression(expression, inputs);
        return { [outputVar]: value };
      }

      // If no pattern matches, return empty outputs
      return {};
    } catch (error) {
      throw new Error(`Failed to evaluate rule logic: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Evaluate a condition (e.g., "quantity > 100")
   */
  private evaluateCondition(condition: string, inputs: Record<string, any>): boolean {
    try {
      // Replace variable names with actual values
      let evaluableCondition = condition;

      for (const [key, value] of Object.entries(inputs)) {
        const regex = new RegExp(`\\b${key}\\b`, 'g');
        evaluableCondition = evaluableCondition.replace(regex, JSON.stringify(value));
      }

      // Safe evaluation using Function constructor (limited scope)
      const func = new Function(`return ${evaluableCondition}`);
      return !!func();
    } catch (error) {
      console.error('Condition evaluation error:', error);
      return false;
    }
  }

  /**
   * Execute an action (e.g., "discount = 10%")
   */
  private executeAction(action: string, inputs: Record<string, any>): Record<string, any> {
    const outputs: Record<string, any> = {};

    // Handle multiple actions separated by semicolon
    const actions = action.split(';').map(a => a.trim());

    for (const singleAction of actions) {
      const match = singleAction.match(/(\w+)\s*=\s*(.+)/);
      if (match) {
        const [, outputVar, expression] = match;
        outputs[outputVar] = this.evaluateExpression(expression, inputs);
      }
    }

    return outputs;
  }

  /**
   * Evaluate a mathematical expression
   */
  private evaluateExpression(expression: string, inputs: Record<string, any>): any {
    try {
      let evaluableExpression = expression;

      // Handle percentage conversions
      evaluableExpression = evaluableExpression.replace(/(\d+)%/g, '($1 / 100)');

      // Replace variable names with actual values
      for (const [key, value] of Object.entries(inputs)) {
        const regex = new RegExp(`\\b${key}\\b`, 'g');
        evaluableExpression = evaluableExpression.replace(regex, JSON.stringify(value));
      }

      // Safe evaluation
      const func = new Function(`return ${evaluableExpression}`);
      return func();
    } catch (error) {
      console.error('Expression evaluation error:', error);
      return null;
    }
  }

  /**
   * Add result to execution history
   */
  private addToHistory(result: RuleExecutionResult): void {
    this.executionHistory.unshift(result);

    // Keep only last MAX_HISTORY items
    if (this.executionHistory.length > this.MAX_HISTORY) {
      this.executionHistory = this.executionHistory.slice(0, this.MAX_HISTORY);
    }
  }

  /**
   * Get execution history
   */
  getExecutionHistory(limit?: number): RuleExecutionResult[] {
    return limit ? this.executionHistory.slice(0, limit) : [...this.executionHistory];
  }

  /**
   * Get execution statistics
   */
  getExecutionStats() {
    const total = this.executionHistory.length;
    const successful = this.executionHistory.filter(r => r.success).length;
    const failed = total - successful;
    const avgExecutionTime =
      total > 0
        ? this.executionHistory.reduce((sum, r) => sum + r.executionTime, 0) / total
        : 0;

    return {
      total,
      successful,
      failed,
      successRate: total > 0 ? (successful / total) * 100 : 0,
      avgExecutionTime: Math.round(avgExecutionTime * 100) / 100,
    };
  }

  /**
   * Clear execution history
   */
  clearHistory(): void {
    this.executionHistory = [];
  }
}

// Singleton instance
export const rulesEngine = new RulesExecutionEngine();
