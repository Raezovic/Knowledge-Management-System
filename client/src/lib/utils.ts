import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

export function formatIsoDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return iso.slice(0, 10);
  }
}

export function getTimeOfDayGreeting(): string {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return 'Good morning';
  if (hour >= 12 && hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export const APP_BRAND_NAME =
  (import.meta.env.VITE_APP_BRAND_NAME as string | undefined)?.trim() ||
  'Vespera Dispatch';

export const APP_TAGLINE =
  (import.meta.env.VITE_APP_TAGLINE as string | undefined)?.trim() ||
  'Executive Knowledge & Morning Briefing Studio';

/**
 * Formats any currency (USD, KES, EUR, GBP, ZAR, NGN), percentage, or count cleanly.
 */
export function formatDynamicMetricValue(rawVal: string, unit: string): string {
  const num = Number(rawVal);
  if (!Number.isFinite(num)) return rawVal;

  const upperUnit = unit.trim().toUpperCase();
  const knownIsoCurrencies = ['USD', 'KES', 'EUR', 'GBP', 'ZAR', 'NGN', 'CAD', 'AUD', 'UGX', 'TZS'];

  if (knownIsoCurrencies.includes(upperUnit)) {
    try {
      return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: upperUnit,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(num);
    } catch {
      return `${upperUnit} ${num.toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`;
    }
  }

  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(num);

  return upperUnit === 'PERCENT' ? `${formatted}%` : formatted;
}
