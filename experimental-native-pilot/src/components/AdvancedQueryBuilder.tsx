import React, { useState } from 'react';
import {
  Plus,
  X,
  Filter,
  Code,
  Wand2,
} from 'lucide-react';

interface QueryCondition {
  id: string;
  field: string;
  operator: string;
  value: string;
  logicalOperator?: 'AND' | 'OR';
}

interface AdvancedQueryBuilderProps {
  dataset: string;
  availableFields: string[];
  onQueryGenerated: (query: string) => void;
  onClose: () => void;
}

const AdvancedQueryBuilder: React.FC<AdvancedQueryBuilderProps> = ({
  dataset,
  availableFields,
  onQueryGenerated,
  onClose,
}) => {
  const [conditions, setConditions] = useState<QueryCondition[]>([
    {
      id: Date.now().toString(),
      field: availableFields[0] || '',
      operator: 'equals',
      value: '',
      logicalOperator: 'AND',
    },
  ]);
  const [showSQL, setShowSQL] = useState(false);

  const operators = [
    { value: 'equals', label: 'Equals (=)', types: ['string', 'number', 'boolean'] },
    { value: 'not_equals', label: 'Not Equals (≠)', types: ['string', 'number', 'boolean'] },
    { value: 'contains', label: 'Contains', types: ['string'] },
    { value: 'not_contains', label: 'Does Not Contain', types: ['string'] },
    { value: 'starts_with', label: 'Starts With', types: ['string'] },
    { value: 'ends_with', label: 'Ends With', types: ['string'] },
    { value: 'greater_than', label: 'Greater Than (>)', types: ['number', 'date'] },
    { value: 'less_than', label: 'Less Than (<)', types: ['number', 'date'] },
    { value: 'greater_or_equal', label: 'Greater or Equal (≥)', types: ['number', 'date'] },
    { value: 'less_or_equal', label: 'Less or Equal (≤)', types: ['number', 'date'] },
    { value: 'between', label: 'Between', types: ['number', 'date'] },
    { value: 'is_null', label: 'Is Empty', types: ['string', 'number', 'boolean'] },
    { value: 'is_not_null', label: 'Is Not Empty', types: ['string', 'number', 'boolean'] },
    { value: 'in', label: 'In List', types: ['string', 'number'] },
    { value: 'not_in', label: 'Not In List', types: ['string', 'number'] },
  ];

  const addCondition = () => {
    const newCondition: QueryCondition = {
      id: Date.now().toString(),
      field: availableFields[0] || '',
      operator: 'equals',
      value: '',
      logicalOperator: 'AND',
    };
    setConditions([...conditions, newCondition]);
  };

  const removeCondition = (id: string) => {
    if (conditions.length > 1) {
      setConditions(conditions.filter((c) => c.id !== id));
    }
  };

  const updateCondition = (id: string, updates: Partial<QueryCondition>) => {
    setConditions(
      conditions.map((c) => (c.id === id ? { ...c, ...updates } : c))
    );
  };

  const generateNaturalLanguageQuery = (): string => {
    if (conditions.length === 0) return '';

    const parts: string[] = [];

    conditions.forEach((condition, index) => {
      if (!condition.field || !condition.value) return;

      let part = '';

      // Add logical operator for subsequent conditions
      if (index > 0 && condition.logicalOperator) {
        part += condition.logicalOperator.toLowerCase() + ' ';
      }

      // Generate natural language based on operator
      switch (condition.operator) {
        case 'equals':
          part += `${condition.field} equals "${condition.value}"`;
          break;
        case 'not_equals':
          part += `${condition.field} does not equal "${condition.value}"`;
          break;
        case 'contains':
          part += `${condition.field} contains "${condition.value}"`;
          break;
        case 'not_contains':
          part += `${condition.field} does not contain "${condition.value}"`;
          break;
        case 'starts_with':
          part += `${condition.field} starts with "${condition.value}"`;
          break;
        case 'ends_with':
          part += `${condition.field} ends with "${condition.value}"`;
          break;
        case 'greater_than':
          part += `${condition.field} greater than ${condition.value}`;
          break;
        case 'less_than':
          part += `${condition.field} less than ${condition.value}`;
          break;
        case 'greater_or_equal':
          part += `${condition.field} greater than or equal to ${condition.value}`;
          break;
        case 'less_or_equal':
          part += `${condition.field} less than or equal to ${condition.value}`;
          break;
        case 'between':
          const [min, max] = condition.value.split(',');
          part += `${condition.field} between ${min} and ${max}`;
          break;
        case 'is_null':
          part += `${condition.field} is empty`;
          break;
        case 'is_not_null':
          part += `${condition.field} is not empty`;
          break;
        case 'in':
          part += `${condition.field} in [${condition.value}]`;
          break;
        case 'not_in':
          part += `${condition.field} not in [${condition.value}]`;
          break;
        default:
          part += `${condition.field} ${condition.operator} "${condition.value}"`;
      }

      if (part) parts.push(part);
    });

    return `Show ${dataset} where ${parts.join(' ')}`;
  };

  const generateSQLQuery = (): string => {
    if (conditions.length === 0) return '';

    const whereClauses: string[] = [];

    conditions.forEach((condition, index) => {
      if (!condition.field || !condition.value) return;

      let clause = '';
      const field = condition.field;
      const value = condition.value;

      switch (condition.operator) {
        case 'equals':
          clause = `${field} = '${value}'`;
          break;
        case 'not_equals':
          clause = `${field} != '${value}'`;
          break;
        case 'contains':
          clause = `${field} LIKE '%${value}%'`;
          break;
        case 'not_contains':
          clause = `${field} NOT LIKE '%${value}%'`;
          break;
        case 'starts_with':
          clause = `${field} LIKE '${value}%'`;
          break;
        case 'ends_with':
          clause = `${field} LIKE '%${value}'`;
          break;
        case 'greater_than':
          clause = `${field} > ${value}`;
          break;
        case 'less_than':
          clause = `${field} < ${value}`;
          break;
        case 'greater_or_equal':
          clause = `${field} >= ${value}`;
          break;
        case 'less_or_equal':
          clause = `${field} <= ${value}`;
          break;
        case 'between':
          const [min, max] = value.split(',');
          clause = `${field} BETWEEN ${min} AND ${max}`;
          break;
        case 'is_null':
          clause = `${field} IS NULL`;
          break;
        case 'is_not_null':
          clause = `${field} IS NOT NULL`;
          break;
        case 'in':
          clause = `${field} IN (${value})`;
          break;
        case 'not_in':
          clause = `${field} NOT IN (${value})`;
          break;
      }

      if (clause) {
        if (index > 0 && condition.logicalOperator) {
          clause = ` ${condition.logicalOperator} ${clause}`;
        }
        whereClauses.push(clause);
      }
    });

    return `SELECT * FROM ${dataset} WHERE ${whereClauses.join('')}`;
  };

  const handleApplyQuery = () => {
    const query = generateNaturalLanguageQuery();
    if (query) {
      onQueryGenerated(query);
    }
  };

  const naturalLanguageQuery = generateNaturalLanguageQuery();
  const sqlQuery = generateSQLQuery();

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fade-in">
      <div className="bg-white rounded-3xl max-w-5xl w-full max-h-[90vh] overflow-hidden shadow-2xl animate-slide-up">
        {/* Header */}
        <div className="p-6 border-b border-gray-200 bg-gradient-to-r from-blue-50 to-indigo-50">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center">
                <Filter className="w-5 h-5 text-white" />
              </div>
              <div>
                <h2 className="text-2xl font-semibold text-gray-900">Advanced Query Builder</h2>
                <p className="text-sm text-gray-600">Build complex queries visually</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 hover:bg-white/50 rounded-lg transition-all"
            >
              <X className="w-5 h-5 text-gray-600" />
            </button>
          </div>
        </div>

        {/* Query Conditions */}
        <div className="p-6 max-h-[50vh] overflow-y-auto">
          <div className="space-y-4">
            {conditions.map((condition, index) => (
              <div key={condition.id} className="space-y-3">
                {/* Logical Operator (for 2nd+ conditions) */}
                {index > 0 && (
                  <div className="flex items-center gap-2">
                    <div className="h-px flex-1 bg-gray-200"></div>
                    <div className="flex gap-2 bg-gray-50 rounded-lg p-1">
                      <button
                        onClick={() => updateCondition(condition.id, { logicalOperator: 'AND' })}
                        className={`px-3 py-1 rounded-md text-sm font-semibold transition-all ${
                          condition.logicalOperator === 'AND'
                            ? 'bg-blue-600 text-white shadow-sm'
                            : 'text-gray-600 hover:bg-gray-100'
                        }`}
                      >
                        AND
                      </button>
                      <button
                        onClick={() => updateCondition(condition.id, { logicalOperator: 'OR' })}
                        className={`px-3 py-1 rounded-md text-sm font-semibold transition-all ${
                          condition.logicalOperator === 'OR'
                            ? 'bg-blue-600 text-white shadow-sm'
                            : 'text-gray-600 hover:bg-gray-100'
                        }`}
                      >
                        OR
                      </button>
                    </div>
                    <div className="h-px flex-1 bg-gray-200"></div>
                  </div>
                )}

                {/* Condition Builder */}
                <div className="flex items-start gap-3 p-4 bg-gray-50 rounded-xl border border-gray-200">
                  <div className="flex-1 grid grid-cols-1 md:grid-cols-3 gap-3">
                    {/* Field Select */}
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Field</label>
                      <select
                        value={condition.field}
                        onChange={(e) => updateCondition(condition.id, { field: e.target.value })}
                        className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        {availableFields.map((field) => (
                          <option key={field} value={field}>
                            {field}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Operator Select */}
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Operator</label>
                      <select
                        value={condition.operator}
                        onChange={(e) => updateCondition(condition.id, { operator: e.target.value })}
                        className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        {operators.map((op) => (
                          <option key={op.value} value={op.value}>
                            {op.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Value Input */}
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">
                        Value {condition.operator === 'between' && '(min,max)'}
                      </label>
                      <input
                        type="text"
                        value={condition.value}
                        onChange={(e) => updateCondition(condition.id, { value: e.target.value })}
                        placeholder={
                          condition.operator === 'between'
                            ? 'e.g., 100,500'
                            : condition.operator === 'in' || condition.operator === 'not_in'
                            ? 'e.g., value1,value2'
                            : 'Enter value...'
                        }
                        disabled={condition.operator === 'is_null' || condition.operator === 'is_not_null'}
                        className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100 disabled:cursor-not-allowed"
                      />
                    </div>
                  </div>

                  {/* Remove Button */}
                  {conditions.length > 1 && (
                    <button
                      onClick={() => removeCondition(condition.id)}
                      className="mt-6 p-2 text-red-600 hover:bg-red-50 rounded-lg transition-all"
                      title="Remove condition"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Add Condition Button */}
          <button
            onClick={addCondition}
            className="mt-4 w-full py-3 border-2 border-dashed border-gray-300 rounded-xl text-gray-600 hover:border-blue-500 hover:text-blue-600 hover:bg-blue-50 transition-all flex items-center justify-center gap-2 font-medium"
          >
            <Plus className="w-4 h-4" />
            Add Condition
          </button>
        </div>

        {/* Query Preview */}
        <div className="p-6 border-t border-gray-200 bg-gray-50">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-gray-700 flex items-center gap-2">
              <Wand2 className="w-4 h-4" />
              Generated Query
            </h3>
            <button
              onClick={() => setShowSQL(!showSQL)}
              className="flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-gray-600 hover:text-gray-900 hover:bg-white rounded-lg transition-all"
            >
              <Code className="w-3.5 h-3.5" />
              {showSQL ? 'Show Natural Language' : 'Show SQL'}
            </button>
          </div>

          {showSQL ? (
            <div className="bg-gray-900 rounded-xl p-4 font-mono text-sm text-green-400 overflow-x-auto">
              {sqlQuery || 'Configure conditions above to generate SQL query...'}
            </div>
          ) : (
            <div className="bg-white rounded-xl p-4 text-sm text-gray-800 border border-gray-200">
              {naturalLanguageQuery || 'Configure conditions above to generate query...'}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-6 border-t border-gray-200 flex items-center justify-end gap-3">
          <button
            onClick={onClose}
            className="px-6 py-2.5 text-gray-700 hover:bg-gray-100 rounded-xl transition-all font-medium"
          >
            Cancel
          </button>
          <button
            onClick={handleApplyQuery}
            disabled={!naturalLanguageQuery}
            className="px-6 py-2.5 bg-blue-600 text-white rounded-xl hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all font-medium shadow-sm flex items-center gap-2"
          >
            <Filter className="w-4 h-4" />
            Apply Query
          </button>
        </div>
      </div>
    </div>
  );
};

export default AdvancedQueryBuilder;
