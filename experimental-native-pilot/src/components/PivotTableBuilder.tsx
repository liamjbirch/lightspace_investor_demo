import React, { useState, useMemo } from 'react';
import {
  X,
  Grid3x3,
  Calculator,
  Download,
  BarChart3,
} from 'lucide-react';

interface PivotTableBuilderProps {
  data: any[];
  columns: string[];
  onClose: () => void;
}

type AggregationType = 'sum' | 'avg' | 'count' | 'min' | 'max';

const PivotTableBuilder: React.FC<PivotTableBuilderProps> = ({
  data,
  columns,
  onClose,
}) => {
  const [rowFields, setRowFields] = useState<string[]>([]);
  const [columnFields, setColumnFields] = useState<string[]>([]);
  const [valueField, setValueField] = useState<string>('');
  const [aggregation, setAggregation] = useState<AggregationType>('sum');

  const numericColumns = useMemo(() => {
    if (data.length === 0) return [];
    return columns.filter((col) => {
      const value = data[0][col];
      return typeof value === 'number' || !isNaN(parseFloat(value));
    });
  }, [data, columns]);

  const categoricalColumns = useMemo(() => {
    return columns.filter((col) => !numericColumns.includes(col));
  }, [columns, numericColumns]);

  const pivotData = useMemo(() => {
    if (rowFields.length === 0 || !valueField) return null;

    const pivotMap = new Map<string, Map<string, any[]>>();

    // Group data
    data.forEach((row) => {
      const rowKey = rowFields.map((field) => row[field] || 'N/A').join(' | ');
      const colKey = columnFields.length > 0
        ? columnFields.map((field) => row[field] || 'N/A').join(' | ')
        : 'Total';

      if (!pivotMap.has(rowKey)) {
        pivotMap.set(rowKey, new Map());
      }

      const rowData = pivotMap.get(rowKey)!;
      if (!rowData.has(colKey)) {
        rowData.set(colKey, []);
      }

      rowData.get(colKey)!.push(row[valueField]);
    });

    // Calculate aggregations
    const result: any[] = [];
    const columnKeys = new Set<string>();

    pivotMap.forEach((colMap, rowKey) => {
      const rowData: any = { _rowKey: rowKey };

      colMap.forEach((values, colKey) => {
        columnKeys.add(colKey);
        rowData[colKey] = calculateAggregation(values, aggregation);
      });

      result.push(rowData);
    });

    return {
      rows: result,
      columnKeys: Array.from(columnKeys).sort(),
    };
  }, [data, rowFields, columnFields, valueField, aggregation]);

  const calculateAggregation = (values: any[], type: AggregationType): number => {
    const numericValues = values
      .map((v) => parseFloat(v))
      .filter((v) => !isNaN(v));

    if (numericValues.length === 0) return 0;

    switch (type) {
      case 'sum':
        return numericValues.reduce((sum, val) => sum + val, 0);
      case 'avg':
        return numericValues.reduce((sum, val) => sum + val, 0) / numericValues.length;
      case 'count':
        return numericValues.length;
      case 'min':
        return Math.min(...numericValues);
      case 'max':
        return Math.max(...numericValues);
      default:
        return 0;
    }
  };

  const handleFieldToggle = (field: string, type: 'row' | 'column') => {
    if (type === 'row') {
      setRowFields((prev) =>
        prev.includes(field) ? prev.filter((f) => f !== field) : [...prev, field]
      );
    } else {
      setColumnFields((prev) =>
        prev.includes(field) ? prev.filter((f) => f !== field) : [...prev, field]
      );
    }
  };

  const exportPivot = () => {
    if (!pivotData) return;

    const headers = ['', ...pivotData.columnKeys].join(',');
    const rows = pivotData.rows
      .map((row) => {
        const values = [
          row._rowKey,
          ...pivotData.columnKeys.map((key) => row[key] || 0),
        ];
        return values.join(',');
      })
      .join('\n');

    const csv = `${headers}\n${rows}`;
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pivot-table-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fade-in">
      <div className="bg-white rounded-3xl max-w-7xl w-full max-h-[90vh] overflow-hidden shadow-2xl animate-slide-up">
        {/* Header */}
        <div className="p-6 border-b border-gray-200 bg-gradient-to-r from-green-50 to-teal-50">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-green-600 rounded-xl flex items-center justify-center">
                <Grid3x3 className="w-5 h-5 text-white" />
              </div>
              <div>
                <h2 className="text-2xl font-semibold text-gray-900">Pivot Table Builder</h2>
                <p className="text-sm text-gray-600">Analyze and summarize your data</p>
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

        <div className="flex h-[calc(90vh-8rem)]">
          {/* Configuration Panel */}
          <div className="w-80 border-r border-gray-200 p-6 overflow-y-auto bg-gray-50">
            <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-4">
              Configuration
            </h3>

            {/* Row Fields */}
            <div className="mb-6">
              <label className="block text-sm font-medium text-gray-700 mb-3">
                Row Fields
              </label>
              <div className="space-y-2">
                {categoricalColumns.map((col) => (
                  <button
                    key={col}
                    onClick={() => handleFieldToggle(col, 'row')}
                    className={`w-full px-3 py-2 text-left text-sm rounded-lg transition-all ${
                      rowFields.includes(col)
                        ? 'bg-green-600 text-white shadow-sm'
                        : 'bg-white text-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    {col}
                  </button>
                ))}
              </div>
            </div>

            {/* Column Fields */}
            <div className="mb-6">
              <label className="block text-sm font-medium text-gray-700 mb-3">
                Column Fields (Optional)
              </label>
              <div className="space-y-2">
                {categoricalColumns
                  .filter((col) => !rowFields.includes(col))
                  .map((col) => (
                    <button
                      key={col}
                      onClick={() => handleFieldToggle(col, 'column')}
                      className={`w-full px-3 py-2 text-left text-sm rounded-lg transition-all ${
                        columnFields.includes(col)
                          ? 'bg-blue-600 text-white shadow-sm'
                          : 'bg-white text-gray-700 hover:bg-gray-100'
                      }`}
                    >
                      {col}
                    </button>
                  ))}
              </div>
            </div>

            {/* Value Field */}
            <div className="mb-6">
              <label className="block text-sm font-medium text-gray-700 mb-3">
                Value Field
              </label>
              <select
                value={valueField}
                onChange={(e) => setValueField(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
              >
                <option value="">Select field...</option>
                {numericColumns.map((col) => (
                  <option key={col} value={col}>
                    {col}
                  </option>
                ))}
              </select>
            </div>

            {/* Aggregation */}
            <div className="mb-6">
              <label className="block text-sm font-medium text-gray-700 mb-3">
                Aggregation
              </label>
              <select
                value={aggregation}
                onChange={(e) => setAggregation(e.target.value as AggregationType)}
                className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
              >
                <option value="sum">Sum</option>
                <option value="avg">Average</option>
                <option value="count">Count</option>
                <option value="min">Minimum</option>
                <option value="max">Maximum</option>
              </select>
            </div>

            {/* Export Button */}
            {pivotData && (
              <button
                onClick={exportPivot}
                className="w-full px-4 py-2.5 bg-green-600 text-white rounded-xl hover:bg-green-700 transition-all font-medium shadow-sm flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4" />
                Export CSV
              </button>
            )}
          </div>

          {/* Pivot Table Display */}
          <div className="flex-1 p-6 overflow-auto">
            {pivotData ? (
              <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                <table className="w-full">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wide border-b border-r border-gray-200">
                        {rowFields.join(' / ')}
                      </th>
                      {pivotData.columnKeys.map((key) => (
                        <th
                          key={key}
                          className="px-4 py-3 text-center text-xs font-semibold text-gray-600 uppercase tracking-wide border-b border-gray-200"
                        >
                          {key}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {pivotData.rows.map((row, idx) => (
                      <tr key={idx} className="hover:bg-gray-50 transition-colors">
                        <td className="px-4 py-3 text-sm font-medium text-gray-900 border-b border-r border-gray-200">
                          {row._rowKey}
                        </td>
                        {pivotData.columnKeys.map((key) => (
                          <td
                            key={key}
                            className="px-4 py-3 text-sm text-center text-gray-700 border-b border-gray-200"
                          >
                            {typeof row[key] === 'number'
                              ? aggregation === 'avg'
                                ? row[key].toFixed(2)
                                : row[key].toLocaleString()
                              : row[key] || '-'}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>

                {/* Summary Stats */}
                <div className="p-4 bg-gray-50 border-t border-gray-200 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm text-gray-600">
                    <Calculator className="w-4 h-4" />
                    <span>
                      {pivotData.rows.length} rows × {pivotData.columnKeys.length} columns
                    </span>
                  </div>
                  <div className="text-sm text-gray-600">
                    Aggregation: <span className="font-semibold">{aggregation.toUpperCase()}</span> of{' '}
                    <span className="font-semibold">{valueField}</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="h-full flex items-center justify-center">
                <div className="text-center">
                  <Grid3x3 className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">
                    Configure Your Pivot Table
                  </h3>
                  <p className="text-gray-600 mb-4 max-w-md">
                    Select at least one row field and a value field to generate your pivot table.
                  </p>
                  <div className="flex items-center justify-center gap-2 text-sm text-gray-500">
                    <BarChart3 className="w-4 h-4" />
                    <span>
                      {categoricalColumns.length} categorical fields • {numericColumns.length} numeric fields
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default PivotTableBuilder;
