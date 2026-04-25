'use client';

import { useEffect, useState, useRef } from 'react';
import Navigation from '@/components/Navigation';
import { fetchJson, formatLocalDate, getStatusLabel, SUPABASE_URL } from '@/lib/supabase';
import { supabase } from '@/lib/supabase-client';
import { AnimatedSection, AnimatedCard, SkeletonLoader } from '@/components/PageTransition';

interface StatData {
  totalMonth: number;
  totalToday: number;
  invoiceCount: number;
  unpaidAmount: number;
  topCategories: Array<{ key: string; amount: number }>;
  recentExpenses: Array<{
    expense_date: string;
    item_name: string;
    total_amount: number;
    payment_status: string;
  }>;
  monthlyData: Array<{ month: string; amount: number }>;
  statusBreakdown: { paid: number; unpaid: number; pending: number };
}

function AnimatedNumber({ value, duration = 1500, suffix = '' }: { value: number; duration?: number; suffix?: string }) {
  const [displayValue, setDisplayValue] = useState(0);
  const ref = useRef<HTMLSpanElement>(null);
  const [hasAnimated, setHasAnimated] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !hasAnimated) {
          setHasAnimated(true);
          let startTime: number | null = null;

          const animate = (timestamp: number) => {
            if (!startTime) startTime = timestamp;
            const progress = Math.min((timestamp - startTime) / duration, 1);
            const easeOutQuart = 1 - Math.pow(1 - progress, 4);
            setDisplayValue(Math.floor(easeOutQuart * value));

            if (progress < 1) {
              requestAnimationFrame(animate);
            }
          };

          requestAnimationFrame(animate);
        }
      },
      { threshold: 0.5 }
    );

    observer.observe(element);
    return () => observer.disconnect();
  }, [value, duration, hasAnimated]);

  return (
    <span ref={ref} className="counter-value inline-block">
      {displayValue.toLocaleString('vi-VN')}{suffix}
    </span>
  );
}

function DonutChart({ data, size = 200 }: { data: { label: string; value: number; color: string }[]; size?: number }) {
  const [animated, setAnimated] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setAnimated(true);
          observer.unobserve(element);
        }
      },
      { threshold: 0.3 }
    );

    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const total = data.reduce((sum, d) => sum + d.value, 0);
  if (total === 0) return <div className="empty">Không có dữ liệu</div>;

  const strokeWidth = size * 0.18;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const center = size / 2;

  let currentOffset = 0;

  return (
    <div ref={ref} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '20px' }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke="#e5e7eb"
          strokeWidth={strokeWidth}
        />
        {data.map((item, i) => {
          const percentage = item.value / total;
          const dashLength = circumference * percentage;
          const dashOffset = circumference - currentOffset;
          currentOffset += dashLength;

          return (
            <circle
              key={item.label}
              cx={center}
              cy={center}
              r={radius}
              fill="none"
              stroke={item.color}
              strokeWidth={strokeWidth}
              strokeDasharray={`${animated ? dashLength : 0} ${circumference}`}
              strokeDashoffset={animated ? -dashOffset + circumference : circumference}
              style={{
                transition: `stroke-dasharray 1s ease-out ${i * 0.15}s`,
              }}
            />
          );
        })}
      </svg>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '12px', marginTop: '-8px' }}>
        {data.map(item => (
          <div key={item.label} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: item.color }} />
            <span style={{ fontSize: '13px', color: '#6b7280' }}>{item.label}</span>
            <span style={{ fontSize: '13px', fontWeight: 600 }}>{item.value.toLocaleString('vi-VN')} đ</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function BarChart({ data, maxValue }: { data: { label: string; value: number; color: string }[]; maxValue: number }) {
  const [animated, setAnimated] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setAnimated(true);
          observer.unobserve(element);
        }
      },
      { threshold: 0.3 }
    );

    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      {data.map((item, i) => (
        <div key={item.label} style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <span style={{ width: '80px', fontSize: '13px', color: '#6b7280', textAlign: 'right', flexShrink: 0 }}>
            {item.label}
          </span>
          <div style={{ flex: 1, height: '28px', background: '#f3f4f6', borderRadius: '8px', overflow: 'hidden', position: 'relative' }}>
            <div
              style={{
                height: '100%',
                width: animated ? `${(item.value / maxValue) * 100}%` : '0%',
                background: item.color,
                borderRadius: '8px',
                transition: `width 0.8s cubic-bezier(0.4, 0, 0.2, 1) ${i * 0.1}s`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'flex-end',
                paddingRight: '12px',
              }}
            >
              {item.value > 0 && (
                <span style={{ fontSize: '12px', fontWeight: 600, color: '#fff' }}>
                  {item.value >= 1000000 ? `${(item.value / 1000000).toFixed(1)}M` : item.value.toLocaleString('vi-VN')}
                </span>
              )}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function VerticalBarChart({ data, maxValue }: { data: { label: string; value: number; color: string }[]; maxValue: number }) {
  const [animated, setAnimated] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setAnimated(true);
          observer.unobserve(element);
        }
      },
      { threshold: 0.3 }
    );

    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-around', height: '200px', gap: '8px' }}>
      {data.map((item, i) => (
        <div key={item.label} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px', flex: 1 }}>
          <div
            style={{
              width: '100%',
              height: animated ? `${(item.value / maxValue) * 180}px` : '0px',
              background: item.color,
              borderRadius: '8px 8px 4px 4px',
              transition: `height 0.8s cubic-bezier(0.4, 0, 0.2, 1) ${i * 0.08}s`,
              minHeight: item.value > 0 ? '4px' : '0',
            }}
          />
          <span style={{ fontSize: '11px', color: '#6b7280' }}>{item.label}</span>
        </div>
      ))}
    </div>
  );
}

export default function DashboardPage() {
  const [data, setData] = useState<StatData>({
    totalMonth: 0,
    totalToday: 0,
    invoiceCount: 0,
    unpaidAmount: 0,
    topCategories: [],
    recentExpenses: [],
    monthlyData: [],
    statusBreakdown: { paid: 0, unpaid: 0, pending: 0 },
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [visibleSections, setVisibleSections] = useState<Set<string>>(new Set());

  useEffect(() => {
    async function fetchStats() {
      const now = new Date();
      const firstDayMonth = formatLocalDate(new Date(now.getFullYear(), now.getMonth(), 1));
      const today = formatLocalDate(now);

      try {
        let res = await fetchJson(`${SUPABASE_URL}/rest/v1/expenses?select=total_amount&cost_month=eq.${firstDayMonth}`);
        const totalMonth = res.reduce((sum: number, e: { total_amount: number }) => sum + (e.total_amount || 0), 0);

        res = await fetchJson(`${SUPABASE_URL}/rest/v1/expenses?select=total_amount&expense_date=eq.${today}`);
        const totalToday = res.reduce((sum: number, e: { total_amount: number }) => sum + (e.total_amount || 0), 0);

        res = await fetchJson(`${SUPABASE_URL}/rest/v1/expenses?select=id&cost_month=eq.${firstDayMonth}&invoice_number=not.is.null`);
        const invoiceCount = res.length;

        res = await fetchJson(`${SUPABASE_URL}/rest/v1/expenses?select=total_amount&payment_status=eq.unpaid`);
        const unpaidAmount = res.reduce((sum: number, e: { total_amount: number }) => sum + (e.total_amount || 0), 0);

        res = await fetchJson(`${SUPABASE_URL}/rest/v1/expenses?select=category_id,total_amount&cost_month=eq.${firstDayMonth}`);
        const topMap = new Map<string, number>();
        res.forEach((item: { category_id: string; total_amount: number }) => {
          const key = item.category_id || 'other';
          topMap.set(key, (topMap.get(key) || 0) + (item.total_amount || 0));
        });
        const topCategories = Array.from(topMap.entries())
          .sort((a: [string, number], b: [string, number]) => b[1] - a[1])
          .slice(0, 5)
          .map(([key, amount]) => ({ key, amount }));

        res = await fetchJson(`${SUPABASE_URL}/rest/v1/expenses?select=expense_date,item_name,total_amount,payment_status&order=expense_date.desc&limit=5`);

        // Get monthly data for last 6 months
        const monthlyData: { month: string; amount: number }[] = [];
        for (let i = 5; i >= 0; i--) {
          const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
          const monthKey = formatLocalDate(d);
          const monthLabel = `${d.getMonth() + 1}/${d.getFullYear().toString().slice(-2)}`;
          const monthRes = await fetchJson(`${SUPABASE_URL}/rest/v1/expenses?select=total_amount&cost_month=eq.${monthKey}`);
          const total = monthRes.reduce((sum: number, e: { total_amount: number }) => sum + (e.total_amount || 0), 0);
          monthlyData.push({ month: monthLabel, amount: total });
        }

        // Get status breakdown
        const paidRes = await fetchJson(`${SUPABASE_URL}/rest/v1/expenses?select=total_amount&payment_status=eq.paid`);
        const unpaidRes = await fetchJson(`${SUPABASE_URL}/rest/v1/expenses?select=total_amount&payment_status=eq.unpaid`);
        const pendingRes = await fetchJson(`${SUPABASE_URL}/rest/v1/expenses?select=total_amount&payment_status=eq.pending`);
        const statusBreakdown = {
          paid: paidRes.reduce((sum: number, e: { total_amount: number }) => sum + (e.total_amount || 0), 0),
          unpaid: unpaidRes.reduce((sum: number, e: { total_amount: number }) => sum + (e.total_amount || 0), 0),
          pending: pendingRes.reduce((sum: number, e: { total_amount: number }) => sum + (e.total_amount || 0), 0),
        };

        setData({ totalMonth, totalToday, invoiceCount, unpaidAmount, topCategories, recentExpenses: res, monthlyData, statusBreakdown });

        setTimeout(() => setVisibleSections(new Set(['stats', 'chart1', 'chart2', 'chart3'])), 100);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unknown error');
      } finally {
        setLoading(false);
      }
    }

    fetchStats();

    // Real-time subscription for expenses table
    const channel = supabase
      .channel('expenses-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'expenses' }, () => {
        fetchStats();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const isVisible = (section: string) => visibleSections.has(section);

  const categoryColors = ['#0071e3', '#34c759', '#ff9500', '#af52de', '#ff3b30'];
  const categoryChartData = data.topCategories.map((cat, i) => ({
    label: cat.key === 'other' ? 'Chưa phân loại' : `Nhóm #${cat.key}`,
    value: cat.amount,
    color: categoryColors[i % categoryColors.length],
  }));

  const statusChartData = [
    { label: 'Đã thanh toán', value: data.statusBreakdown.paid, color: '#34c759' },
    { label: 'Chưa thanh toán', value: data.statusBreakdown.unpaid, color: '#ff3b30' },
    { label: 'Đang xử lý', value: data.statusBreakdown.pending, color: '#ff9500' },
  ].filter(d => d.value > 0);

  const monthlyColors = ['#0071e3', '#5ac8fa', '#34c759', '#ff9500', '#af52de', '#007aff'];
  const monthlyChartData = data.monthlyData.map((d, i) => ({
    label: d.month,
    value: d.amount,
    color: monthlyColors[i % monthlyColors.length],
  }));
  const maxMonthly = Math.max(...data.monthlyData.map(d => d.amount), 1);

  if (loading) {
    return (
      <div className="container">
        <div className="app-shell">
          <Navigation />
          <div className="page-head">
            <SkeletonLoader className="h-10 w-48 mb-2" />
            <SkeletonLoader className="h-5 w-64" />
          </div>
          <div className="stats-grid">
            {[1, 2, 3, 4].map(i => (
              <div key={i} className="stat-card">
                <SkeletonLoader className="h-4 w-32 mb-3" />
                <SkeletonLoader className="h-8 w-40" />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container">
      <div className="app-shell">
        <Navigation />

        <div className="page-head" style={{
          opacity: isVisible('stats') ? 1 : 0,
          transform: isVisible('stats') ? 'translateY(0)' : 'translateY(30px)',
          transition: 'opacity 0.6s ease-out, transform 0.6s ease-out'
        }}>
          <div>
            <h1>Dashboard</h1>
            <p>Tổng quan chi phí và thanh toán.</p>
          </div>
        </div>

        <div className="stats-grid">
          {[
            { label: 'Tổng chi tháng này', value: data.totalMonth, suffix: ' đ', className: '' },
            { label: 'Tổng chi hôm nay', value: data.totalToday, suffix: ' đ', className: '' },
            { label: 'Số hóa đơn tháng này', value: data.invoiceCount, suffix: '', className: '' },
            { label: 'Chưa thanh toán', value: data.unpaidAmount, suffix: ' đ', className: 'warning' },
          ].map((stat, i) => (
            <AnimatedCard key={stat.label} delay={i * 100}>
              <div className="stat-card" style={{
                opacity: isVisible('stats') ? 1 : 0,
                transform: isVisible('stats') ? 'translateY(0) scale(1)' : 'translateY(30px) scale(0.95)',
                transition: `opacity 0.5s ease-out ${i * 100}ms, transform 0.5s ease-out ${i * 100}ms`,
              }}>
                <div className="label">{stat.label}</div>
                <div className={`value ${stat.className}`}>
                  <AnimatedNumber value={stat.value} suffix={stat.suffix} />
                </div>
              </div>
            </AnimatedCard>
          ))}
        </div>

        <div className="two-col">
          {/* Bar Chart - Top Categories */}
          <AnimatedSection delay={200} direction="left">
            <div className="section" style={{
              opacity: isVisible('chart1') ? 1 : 0,
              transform: isVisible('chart1') ? 'translateX(0)' : 'translateX(-30px)',
              transition: 'opacity 0.6s ease-out, transform 0.6s ease-out'
            }}>
              <div className="section-head">
                <div className="section-intro">
                  <h2>Top nhóm chi phí</h2>
                  <p className="section-desc">Chi phí theo nhóm trong tháng</p>
                </div>
              </div>
              {categoryChartData.length > 0 ? (
                <BarChart data={categoryChartData} maxValue={categoryChartData[0]?.value || 1} />
              ) : (
                <div className="empty">Không có dữ liệu</div>
              )}
            </div>
          </AnimatedSection>

          {/* Donut Chart - Payment Status */}
          <AnimatedSection delay={300} direction="right">
            <div className="section" style={{
              opacity: isVisible('chart2') ? 1 : 0,
              transform: isVisible('chart2') ? 'translateX(0)' : 'translateX(30px)',
              transition: 'opacity 0.6s ease-out, transform 0.6s ease-out'
            }}>
              <div className="section-head">
                <div className="section-intro">
                  <h2>Trạng thái thanh toán</h2>
                  <p className="section-desc">Tổng quan các khoản theo trạng thái</p>
                </div>
              </div>
              {statusChartData.length > 0 ? (
                <DonutChart data={statusChartData} size={180} />
              ) : (
                <div className="empty">Không có dữ liệu</div>
              )}
            </div>
          </AnimatedSection>
        </div>

        {/* Monthly Bar Chart */}
        <AnimatedSection delay={400} direction="fade">
          <div className="section" style={{
            opacity: isVisible('chart3') ? 1 : 0,
            transform: isVisible('chart3') ? 'scale(1)' : 'scale(0.95)',
            transition: 'opacity 0.6s ease-out, transform 0.6s ease-out'
          }}>
            <div className="section-head">
              <div className="section-intro">
                <h2>Chi phí 6 tháng gần nhất</h2>
                <p className="section-desc">Tổng chi theo tháng</p>
              </div>
            </div>
            {data.monthlyData.some(d => d.amount > 0) ? (
              <VerticalBarChart data={monthlyChartData} maxValue={maxMonthly} />
            ) : (
              <div className="empty">Không có dữ liệu</div>
            )}
          </div>
        </AnimatedSection>

        {error && (
          <div className="section animate-shake" style={{ border: '1px solid var(--danger)', borderRadius: '16px' }}>
            <p style={{ color: 'var(--danger)' }}>Lỗi: {error}</p>
          </div>
        )}
      </div>
    </div>
  );
}
