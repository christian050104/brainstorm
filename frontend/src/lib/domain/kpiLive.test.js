import { describe, expect, it } from 'vitest';
import { formatKpiNumber, formatPp, liveVsTarget, scopeLabel, scopeOptions, trendOf, vsPrevMonth } from './kpiLive';

describe('kpiLive helpers', () => {
  it('labels and orders scopes area → region → branch', () => {
    const kpi = { values: { k: { 'branch:MEDAN': {}, area: {}, 'region:SUMBAGUT': {}, 'branch:ACEH': {} } } };
    expect(scopeOptions(kpi, 'k')).toEqual(['area', 'region:SUMBAGUT', 'branch:ACEH', 'branch:MEDAN']);
    expect(scopeLabel('area')).toBe('Seluruh area');
    expect(scopeLabel('branch:MEDAN')).toBe('Branch MEDAN');
  });

  it('formats percentages, rupiah and counts', () => {
    expect(formatKpiNumber(40.25, '%')).toBe('40,25%');
    expect(formatKpiNumber(8.36, '%')).toBe('8,36%');
    expect(formatKpiNumber(971.9, 'Rp juta')).toBe('Rp 971,9 jt');
    expect(formatKpiNumber(2028, 'SND')).toBe('2.028 SND');
    expect(formatKpiNumber(null, '%')).toBe('—');
  });

  it('judges trend and target by KPI direction', () => {
    expect(trendOf([{ value: 10 }, { value: 12 }], 'up')).toEqual({ delta: 2, good: true });
    expect(trendOf([{ value: 10 }, { value: 12 }], 'down')).toEqual({ delta: 2, good: false });
    expect(liveVsTarget({ target: 55, direction: 'up' }, 40)).toEqual({ met: false, gap: -15 });
    expect(liveVsTarget({ target: 100, direction: 'down' }, 90).met).toBe(true);
    expect(liveVsTarget({ target: null, direction: '' }, 90)).toBeNull();
    // Issue terhubung KPI tanpa target: arah terisi dari KPI, tapi target kosong tidak boleh dibaca 0.
    expect(liveVsTarget({ target: null, direction: 'up' }, 29.9)).toBeNull();
    expect(liveVsTarget({ target: '', direction: 'up' }, 29.9)).toBeNull();
  });
});

describe('vsPrevMonth', () => {
  it('menghitung selisih pp dan arah baik/buruk', () => {
    expect(vsPrevMonth(8.36, 8.97, 'up')).toEqual({ prev: 8.97, delta: -0.61, good: false });
    expect(vsPrevMonth(120, 100, 'down')).toEqual({ prev: 100, delta: 20, good: false });
    expect(vsPrevMonth(8.36, null, 'up')).toBeNull();
    expect(formatPp(-0.61)).toBe('−0,61 pp');
    expect(formatPp(1.5)).toBe('+1,50 pp');
  });
});
