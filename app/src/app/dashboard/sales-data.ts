export const REGIONS = ['Europe', 'North America', 'Asia'] as const;
export type Region = (typeof REGIONS)[number];
export type Metric = 'revenue' | 'orders' | 'conversion';

export interface DayStats {
  date: string;
  region: Region;
  revenue: number;
  orders: number;
  visits: number;
}

/** 90 days of deterministic sample data per region. */
function generate(): DayStats[] {
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const base: Record<Region, number> = { Europe: 140, 'North America': 190, Asia: 110 };
  const out: DayStats[] = [];
  for (let i = 89; i >= 0; i--) {
    const date = new Date(Date.UTC(2026, 9, 31) - i * 86_400_000).toISOString().slice(0, 10);
    for (const region of REGIONS) {
      const trend = 1 + (89 - i) / 300;
      const visits = Math.round(base[region] * 40 * trend * (0.85 + random() * 0.3));
      const orders = Math.round(visits * (0.025 + random() * 0.01));
      out.push({ date, region, visits, orders, revenue: Math.round(orders * (48 + random() * 20)) });
    }
  }
  return out;
}

export const SALES: readonly DayStats[] = generate();
