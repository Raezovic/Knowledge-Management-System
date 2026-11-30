import { parse as parseCsvSync } from 'csv-parse/sync';
import * as XLSX from 'xlsx';
import { env } from '../config/env.js';

export interface ParsedBusinessMetricRow {
  metricKey: string;
  metricLabel: string;
  metricValue: string; // Exact decimal string for PostgreSQL numeric(18, 4)
  unit: string;
  category: string;
  periodStart: Date;
  periodEnd: Date;
  dimensions: Record<string, string | number | boolean>;
}

export interface StructuredParseResult {
  metrics: ParsedBusinessMetricRow[];
  summaryTextForRag: string;
  rowCount: number;
  columns: string[];
}

function toMetricKeySlug(label: string): string {
  return label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80);
}

function inferUnitFromHeaderOrValue(header: string, rawVal: string): string {
  const lower = header.toLowerCase();
  const upperVal = rawVal.toUpperCase();

  // Detect explicit currency codes or symbols in header or cell value
  if (lower.includes('kes') || lower.includes('ksh') || upperVal.includes('KES') || upperVal.includes('KSH')) {
    return 'KES';
  }
  if (rawVal.includes('£') || lower.includes('gbp') || upperVal.includes('GBP')) {
    return 'GBP';
  }
  if (rawVal.includes('€') || lower.includes('eur') || upperVal.includes('EUR')) {
    return 'EUR';
  }
  if (rawVal.includes('$') || lower.includes('usd') || upperVal.includes('USD')) {
    return 'USD';
  }

  if (
    lower.includes('revenue') ||
    lower.includes('mrr') ||
    lower.includes('arr') ||
    lower.includes('cost') ||
    lower.includes('spend') ||
    lower.includes('expense') ||
    lower.includes('profit') ||
    lower.includes('price') ||
    lower.includes('budget')
  ) {
    return env.DEFAULT_CURRENCY;
  }
  if (
    rawVal.includes('%') ||
    lower.includes('rate') ||
    lower.includes('margin') ||
    lower.includes('churn') ||
    lower.includes('percent')
  ) {
    return 'PERCENT';
  }
  return 'COUNT';
}

function inferCategoryFromKey(metricKey: string): string {
  if (
    metricKey.includes('revenue') ||
    metricKey.includes('mrr') ||
    metricKey.includes('arr') ||
    metricKey.includes('sales')
  ) {
    return 'revenue';
  }
  if (
    metricKey.includes('churn') ||
    metricKey.includes('retention') ||
    metricKey.includes('nps') ||
    metricKey.includes('customer')
  ) {
    return 'customers';
  }
  if (
    metricKey.includes('cac') ||
    metricKey.includes('lead') ||
    metricKey.includes('marketing') ||
    metricKey.includes('ad_')
  ) {
    return 'marketing';
  }
  if (
    metricKey.includes('cost') ||
    metricKey.includes('burn') ||
    metricKey.includes('expense') ||
    metricKey.includes('margin')
  ) {
    return 'finance';
  }
  return 'general';
}

/**
 * Safely parses currency/percentage strings like "$142,500.75" or "4.8%" into an
 * exact fixed-point string ("142500.7500") suitable for PostgreSQL `numeric(18, 4)`.
 */
function parseNumericDecimal(raw: unknown): string | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return raw.toFixed(4);
  }
  if (typeof raw !== 'string') return null;

  const cleaned = raw
    .replace(/(\bKES\b|\bKSH\b|\bUSD\b|\bEUR\b|\bGBP\b|[$,£€%\s,])/gi, '')
    .trim();
  if (!cleaned || !/^-?\d+(\.\d+)?$/.test(cleaned)) {
    return null;
  }

  const num = Number(cleaned);
  if (!Number.isFinite(num)) return null;
  return num.toFixed(4);
}

function parseDateOrDefault(raw: unknown, fallbackDate: Date): Date {
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return raw;
  }
  if (typeof raw === 'string' || typeof raw === 'number') {
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }
  return fallbackDate;
}

/**
 * Parses either:
 * 1. Narrow Metric Schema CSV/XLSX: columns like `metric_key` / `metric`, `value`, `unit`, `category`, `date` / `period_start`, `period_end`
 * 2. Wide Financial/KPI Table CSV/XLSX: e.g. `date, mrr, active_customers, churn_rate, region`
 *    where each numeric column in a row becomes a normalized `business_metrics` record!
 */
export function parseStructuredMetricsBuffer(
  buffer: Buffer,
  fileType: 'CSV' | 'XLSX',
  documentTitle: string
): StructuredParseResult {
  let records: Record<string, unknown>[] = [];

  if (fileType === 'CSV') {
    const csvText = buffer.toString('utf8');
    records = parseCsvSync(csvText, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    }) as Record<string, unknown>[];
  } else {
    const workbook = XLSX.read(buffer, { type: 'buffer', cellDates: true });
    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) {
      throw new Error('Uploaded XLSX workbook contains no sheets.');
    }
    const worksheet = workbook.Sheets[firstSheetName]!;
    records = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, {
      defval: '',
    });
  }

  if (records.length === 0) {
    throw new Error('Spreadsheet contains 0 data rows.');
  }

  const columns = Object.keys(records[0] ?? {});
  const lowerColMap = new Map<string, string>();
  for (const col of columns) {
    lowerColMap.set(col.toLowerCase().trim(), col);
  }

  const metrics: ParsedBusinessMetricRow[] = [];
  const now = new Date();

  // Check if file uses explicit narrow metric schema (metric + value columns)
  const metricNameCol =
    lowerColMap.get('metric_key') ??
    lowerColMap.get('metric_name') ??
    lowerColMap.get('metric') ??
    lowerColMap.get('kpi');
  const metricValueCol =
    lowerColMap.get('metric_value') ??
    lowerColMap.get('value') ??
    lowerColMap.get('amount');

  const dateCol =
    lowerColMap.get('period_start') ??
    lowerColMap.get('date') ??
    lowerColMap.get('month') ??
    lowerColMap.get('period');
  const periodEndCol = lowerColMap.get('period_end');
  const unitCol = lowerColMap.get('unit');
  const categoryCol = lowerColMap.get('category');

  for (const row of records) {
    const periodStart = dateCol ? parseDateOrDefault(row[dateCol], now) : now;
    const periodEnd = periodEndCol
      ? parseDateOrDefault(row[periodEndCol], periodStart)
      : periodStart;
    const safePeriodEnd = periodEnd >= periodStart ? periodEnd : periodStart;

    if (metricNameCol && metricValueCol) {
      // Narrow format
      const rawLabel = String(row[metricNameCol] ?? '').trim();
      const rawVal = row[metricValueCol];
      const decimalVal = parseNumericDecimal(rawVal);

      if (rawLabel && decimalVal !== null) {
        const metricKey = toMetricKeySlug(rawLabel);
        const unit = unitCol
          ? String(row[unitCol] || 'COUNT').toUpperCase()
          : inferUnitFromHeaderOrValue(rawLabel, String(rawVal));
        const category = categoryCol
          ? String(row[categoryCol] || 'general').toLowerCase()
          : inferCategoryFromKey(metricKey);

        const dimensions: Record<string, string | number | boolean> = {};
        for (const col of columns) {
          if (
            ![
              metricNameCol,
              metricValueCol,
              dateCol,
              periodEndCol,
              unitCol,
              categoryCol,
            ].includes(col)
          ) {
            const val = row[col];
            if (val !== undefined && val !== '') {
              dimensions[col] = String(val);
            }
          }
        }

        metrics.push({
          metricKey,
          metricLabel: rawLabel,
          metricValue: decimalVal,
          unit,
          category,
          periodStart,
          periodEnd: safePeriodEnd,
          dimensions,
        });
      }
    } else {
      // Wide KPI format: separate non-numeric dimension columns from numeric KPI columns
      const dimensions: Record<string, string | number | boolean> = {};
      const numericCols: Array<{ col: string; decimalVal: string; rawStr: string }> = [];

      for (const col of columns) {
        if (col === dateCol || col === periodEndCol) continue;
        const cellVal = row[col];
        const decimalVal = parseNumericDecimal(cellVal);

        if (decimalVal !== null) {
          numericCols.push({ col, decimalVal, rawStr: String(cellVal) });
        } else if (cellVal !== undefined && String(cellVal).trim() !== '') {
          dimensions[col] = String(cellVal).trim();
        }
      }

      for (const numCol of numericCols) {
        const metricKey = toMetricKeySlug(numCol.col);
        if (!metricKey) continue;

        metrics.push({
          metricKey,
          metricLabel: numCol.col.trim(),
          metricValue: numCol.decimalVal,
          unit: inferUnitFromHeaderOrValue(numCol.col, numCol.rawStr),
          category: inferCategoryFromKey(metricKey),
          periodStart,
          periodEnd: safePeriodEnd,
          dimensions,
        });
      }
    }
  }

  // Build a concise textual summary of the structured sheet so hybrid RAG semantic search
  // also knows this dataset exists alongside exact SQL aggregations
  const uniqueKeys = Array.from(new Set(metrics.map((m) => m.metricKey)));
  const summaryTextForRag = [
    `Structured Business Metrics Dataset: ${documentTitle}`,
    `Total Rows Parsed: ${records.length} | Total Metric Data Points Inserted: ${metrics.length}`,
    `Columns: ${columns.join(', ')}`,
    `Tracked Metric Keys: ${uniqueKeys.join(', ')}`,
  ].join('\n');

  return {
    metrics,
    summaryTextForRag,
    rowCount: records.length,
    columns,
  };
}
