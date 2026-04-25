'use client';

import { useState, useEffect, useCallback } from 'react';
import Navigation from '@/components/Navigation';
import { SUPABASE_URL, SUPABASE_KEY, fetchJson, escapeHtml } from '@/lib/supabase';
import { supabase } from '@/lib/supabase-client';

const WEEKDAY_LABELS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const VIETNAM_TIMEZONE = 'Asia/Ho_Chi_Minh';

interface AttendanceRecord {
  id: number;
  user_id: string;
  user_name: string;
  work_date: string;
  salary: number | null;
  ung_tien: number | null;
  check_in_at: string | null;
  check_out_at: string | null;
  check_in_source: string | null;
  check_out_source: string | null;
  bank_code: string | null;
  bank_account: string | null;
  bank_holder: string | null;
}

interface Employee {
  user_id: string;
  user_name: string;
  records: Record<string, AttendanceRecord>;
}

interface DayInfo {
  key: string;
  day: string;
  weekday: string;
  isOffday: boolean;
}

interface Payroll {
  salaryRate: number;
  standardWorkingDays: number;
  workedDays: number;
  lateCount: number;
  earlyCount: number;
  pendingCount: number;
  deductedHours: number;
  overtimeHours: number;
  overtimePay: number;
  totalSalary: number;
}

export default function AttendancePage() {
  const [monthValue, setMonthValue] = useState('');
  const [keyword, setKeyword] = useState('');
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [days, setDays] = useState<DayInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'attendance' | 'payroll'>('attendance');
  const [payrollMeta, setPayrollMeta] = useState('Đang tải bảng lương...');
  const [boardMeta, setBoardMeta] = useState('Đang tải dữ liệu...');
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);
  const [showAttendanceModal, setShowAttendanceModal] = useState(false);
  const [showPayrollModal, setShowPayrollModal] = useState(false);
  const [qrModal, setQrModal] = useState<{ url: string; employeeName: string; amount: number; bankCode: string; bankAccount: string; bankHolder: string; type: 'salary' | 'advance' } | null>(null);
  const [advanceModalEmployee, setAdvanceModalEmployee] = useState<Employee | null>(null);
  const [advanceDraftAmount, setAdvanceDraftAmount] = useState('');
  const [advanceError, setAdvanceError] = useState('');
  const [savingAdvance, setSavingAdvance] = useState(false);

  useEffect(() => {
    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    setMonthValue(`${now.getFullYear()}-${month}`);
  }, []);

  useEffect(() => {
    if (monthValue) {
      loadAttendance();
    }
  }, [monthValue, keyword]);

  // Real-time subscription for attendance records
  useEffect(() => {
    const channel = supabase
      .channel('attendance-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'attendance' }, () => {
        if (monthValue) loadAttendance();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [monthValue]);

  function getVietnamDateParts(date: Date = new Date()) {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: VIETNAM_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    });
    const parts = formatter.formatToParts(date);
    return {
      year: parts.find(item => item.type === 'year')?.value || '',
      month: parts.find(item => item.type === 'month')?.value || '',
      day: parts.find(item => item.type === 'day')?.value || '',
    };
  }

  function getVietnamTodayKey() {
    const { year, month, day } = getVietnamDateParts();
    return `${year}-${month}-${day}`;
  }

  function formatDate(date: Date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  function getMonthRange(monthValue: string) {
    const [year, month] = monthValue.split('-').map(Number);
    return {
      start: new Date(year, month - 1, 1),
      end: new Date(year, month, 0)
    };
  }

  function buildDayList(monthValue: string): DayInfo[] {
    const { start, end } = getMonthRange(monthValue);
    const days: DayInfo[] = [];
    for (let date = new Date(start); date <= end; date.setDate(date.getDate() + 1)) {
      days.push({
        key: formatDate(date),
        day: String(date.getDate()).padStart(2, '0'),
        weekday: WEEKDAY_LABELS[date.getDay()],
        isOffday: date.getDay() === 0
      });
    }
    return days;
  }

  function isFutureDay(dayKey: string) {
    return dayKey > getVietnamTodayKey();
  }

  function isLate(value: string | null) {
    if (!value) return false;
    const date = new Date(value);
    return date.getHours() * 60 + date.getMinutes() > (8 * 60 + 5);
  }

  function isEarlyCheckout(value: string | null) {
    if (!value) return false;
    const date = new Date(value);
    return date.getHours() * 60 + date.getMinutes() < (18 * 60);
  }

  function getLunchBreakHours(checkInAt: string | null, checkOutAt: string | null) {
    if (!checkInAt || !checkOutAt) return 0;
    const start = new Date(checkInAt);
    const end = new Date(checkOutAt);
    const lunchStart = new Date(start);
    lunchStart.setHours(12, 0, 0, 0);
    const lunchEnd = new Date(start);
    lunchEnd.setHours(13, 0, 0, 0);
    const overlapStart = Math.max(start.getTime(), lunchStart.getTime());
    const overlapEnd = Math.min(end.getTime(), lunchEnd.getTime());
    return overlapEnd > overlapStart ? (overlapEnd - overlapStart) / 3600000 : 0;
  }

  function getWorkedHours(record: AttendanceRecord) {
    if (!record?.check_in_at) return 0;
    if (!record?.check_out_at) return 9;
    if (!isLate(record.check_in_at) && !isEarlyCheckout(record.check_out_at)) return 9;

    const start = new Date(record.check_in_at);
    const end = new Date(record.check_out_at);
    const rawHours = (end.getTime() - start.getTime()) / 3600000;
    const workedHours = rawHours - getLunchBreakHours(record.check_in_at, record.check_out_at);
    return Math.max(0, Math.min(9, workedHours));
  }

  function getEmployeeSalary(employee: Employee) {
    const records = Object.values(employee.records)
      .filter(r => r && r.salary != null)
      .sort((a, b) => String(b.work_date || '').localeCompare(String(a.work_date || '')));
    return records.length ? Number(records[0].salary) : 0;
  }

  function getEmployeeAdvance(employee: Employee) {
    const records = Object.values(employee.records)
      .filter(r => r && r.ung_tien != null)
      .sort((a, b) => String(b.work_date || '').localeCompare(String(a.work_date || '')));
    return records.length ? Number(records[0].ung_tien) : 0;
  }

  function getEmployeeBankInfo(employee: Employee) {
    const records = Object.values(employee.records)
      .filter(r => r && (r.bank_code || r.bank_account || r.bank_holder))
      .sort((a, b) => String(b.work_date || '').localeCompare(String(a.work_date || '')));
    if (!records.length) return { bank_code: 'vietinbank', bank_account: '101874847852', bank_holder: 'Truong thi thuy Linh' };
    const r = records[0];
    return {
      bank_code: r.bank_code || 'vietinbank',
      bank_account: r.bank_account || '101874847852',
      bank_holder: r.bank_holder || 'Truong thi thuy Linh'
    };
  }

  function getEmployeePayroll(employee: Employee, daysList: DayInfo[]): Payroll {
    const standardWorkingDays = daysList.filter(d => !d.isOffday).length;
    let workedDays = 0;
    let lateCount = 0;
    let earlyCount = 0;
    let pendingCount = 0;
    let deductedHours = 0;
    let overtimeHours = 0;
    const salaryRate = getEmployeeSalary(employee);

    daysList.forEach(day => {
      if (day.isOffday || isFutureDay(day.key)) return;
      const record = employee.records[day.key];
      if (!record || !record.check_in_at) {
        deductedHours += 9;
        return;
      }
      workedDays += 1;
      deductedHours += Math.max(0, 9 - getWorkedHours(record));
      if (isLate(record.check_in_at)) lateCount += 1;
      if (isEarlyCheckout(record.check_out_at)) earlyCount += 1;
      if (!record.check_out_at) pendingCount += 1;

      // Calculate overtime (after 18:00, but only count if > 30 minutes)
      if (record.check_out_at) {
        const checkout = new Date(record.check_out_at);
        const standardEnd = new Date(checkout);
        standardEnd.setHours(18, 0, 0, 0);
        if (checkout > standardEnd) {
          const otMs = checkout.getTime() - standardEnd.getTime();
          const otHours = otMs / 3600000;
          // Only count as overtime if more than 30 minutes past 18:00
          if (otHours > 0.5) {
            overtimeHours += otHours;
          }
        }
      }
    });

    const hourlySalary = standardWorkingDays ? salaryRate / (standardWorkingDays * 9) : 0;
    const overtimePay = overtimeHours * hourlySalary * 1.5;
    const baseSalary = standardWorkingDays
      ? salaryRate - ((salaryRate * deductedHours) / (standardWorkingDays * 9))
      : 0;
    const totalSalary = baseSalary + overtimePay;

    return {
      salaryRate,
      standardWorkingDays,
      workedDays,
      lateCount,
      earlyCount,
      pendingCount,
      deductedHours,
      overtimeHours,
      overtimePay: roundUpToTenThousand(overtimePay),
      totalSalary: roundUpToTenThousand(Math.max(0, totalSalary))
    };
  }

  function roundUpToTenThousand(value: number) {
    return value > 0 ? Math.ceil(value / 10000) * 10000 : 0;
  }

  function formatCurrency(value: number) {
    return `${value.toLocaleString('vi-VN')} đ`;
  }

  function formatMoneyInput(value: number | string) {
    const digits = String(value).replace(/\D/g, '');
    return digits ? Number(digits).toLocaleString('vi-VN') : '';
  }

  function parseMoneyInput(value: string) {
    return Number(value.replace(/\D/g, ''));
  }

  function formatDateTimeLocalInput(value: string | null) {
    if (!value) return '';
    const date = new Date(value);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${year}-${month}-${day}T${hours}:${minutes}`;
  }

  function toVietnamIso(inputValue: string) {
    if (!inputValue) return null;
    return `${inputValue}:00+07:00`;
  }

  async function loadAttendance() {
    if (!monthValue) return;
    setLoading(true);
    const { start, end } = getMonthRange(monthValue);
    const url = `${SUPABASE_URL}/rest/v1/attendance?select=*&work_date=gte.${formatDate(start)}&work_date=lte.${formatDate(end)}&order=user_name.asc.nullslast,work_date.asc`;

    try {
      const rows: AttendanceRecord[] = await fetchJson(url);
      const employeeMap = new Map<string, Employee>();

      rows.forEach(row => {
        const key = row.user_id || `unknown-${row.id}`;
        if (!employeeMap.has(key)) {
          employeeMap.set(key, { user_id: row.user_id || '-', user_name: row.user_name || 'Chưa có tên', records: {} });
        }
        employeeMap.get(key)!.records[row.work_date] = row;
      });

      let emps = Array.from(employeeMap.values());
      if (keyword) {
        const search = keyword.toLowerCase();
        emps = emps.filter(e => e.user_name.toLowerCase().includes(search) || e.user_id.toLowerCase().includes(search));
      }

      const daysList = buildDayList(monthValue);
      setEmployees(emps);
      setDays(daysList);
      updateSummary(daysList, emps, rows);
    } catch (err) {
      console.error('Failed to load attendance:', err);
      setBoardMeta('Không tải được dữ liệu chấm công.');
      setPayrollMeta('Không tải được bảng lương.');
    } finally {
      setLoading(false);
    }
  }

  function updateSummary(daysList: DayInfo[], emps: Employee[], rows: AttendanceRecord[]) {
    const totalWorkingDays = daysList.filter(d => !d.isOffday).length;
    const vietnamToday = getVietnamTodayKey();

    const [year, month] = monthValue.split('-');
    setBoardMeta(`Hiển thị ${emps.length} nhân viên và ${rows.length} bản ghi trong tháng ${month}/${year}. Hôm nay theo giờ Việt Nam là ${vietnamToday}.`);

    const totals = { standardWorkingDays: totalWorkingDays, workedDays: 0, deductedHours: 0, lateCount: 0, earlyCount: 0, pendingCount: 0, totalSalary: 0 };
    emps.forEach(emp => {
      const payroll = getEmployeePayroll(emp, daysList);
      totals.workedDays += payroll.workedDays;
      totals.deductedHours += payroll.deductedHours;
      totals.lateCount += payroll.lateCount;
      totals.earlyCount += payroll.earlyCount;
      totals.pendingCount += payroll.pendingCount;
      totals.totalSalary += payroll.totalSalary;
    });
    setPayrollMeta(`Công chuẩn tháng: ${totals.standardWorkingDays} | Tổng giờ bị trừ: ${totals.deductedHours.toFixed(2)} | Tổng lương tạm tính: ${formatCurrency(totals.totalSalary)}`);
  }

  function getCellStatus(record: AttendanceRecord | undefined, day: DayInfo) {
    const hasCheckIn = record && record.check_in_at;
    const hasCheckOut = record && record.check_out_at;
    if (day.isOffday && !hasCheckIn) return { symbol: 'CN', className: 'attendance-cell--off', title: 'Chủ nhật nghỉ' };
    if (!hasCheckIn && isFutureDay(day.key)) return { symbol: '', className: 'attendance-cell--future', title: 'Ngày chưa diễn ra' };
    if (!hasCheckIn) return { symbol: '✕', className: 'attendance-cell--absent', title: 'Vắng mặt' };
    if (hasCheckIn && !hasCheckOut) return { symbol: '−', className: 'attendance-cell--pending', title: 'Chưa chấm ra' };
    if (isLate(record!.check_in_at)) return { symbol: '●', className: 'attendance-cell--late', title: 'Đi muộn' };
    if (isEarlyCheckout(record!.check_out_at)) return { symbol: '◔', className: 'attendance-cell--early', title: 'Về sớm' };
    return { symbol: '✓', className: 'attendance-cell--present', title: 'Có mặt' };
  }

  function openAttendanceModal(userId: string) {
    const emp = employees.find(e => e.user_id === userId);
    if (emp) {
      setSelectedEmployee(emp);
      setShowAttendanceModal(true);
    }
  }

  function openPayrollModal(userId: string) {
    const emp = employees.find(e => e.user_id === userId);
    if (emp) {
      setSelectedEmployee(emp);
      setShowPayrollModal(true);
    }
  }

  async function saveEmployeeDay(userId: string, workDate: string, checkIn: string, checkOut: string) {
    const emp = employees.find(e => e.user_id === userId);
    if (!emp) return;
    const salaryValue = (document.getElementById(`employee-salary-${userId}`) as HTMLInputElement)?.value;

    const payload = {
      user_id: emp.user_id,
      user_name: emp.user_name,
      work_date: workDate,
      salary: salaryValue ? parseFloat(salaryValue) : null,
      check_in_at: toVietnamIso(checkIn),
      check_out_at: toVietnamIso(checkOut),
      check_in_source: null,
      check_out_source: null
    };

    try {
      await fetch(`${SUPABASE_URL}/rest/v1/attendance?on_conflict=user_id,work_date`, {
        method: 'POST',
        headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=representation' },
        body: JSON.stringify(payload),
      });
      loadAttendance();
      if (selectedEmployee) setSelectedEmployee({ ...selectedEmployee, records: { ...selectedEmployee.records, [workDate]: { ...selectedEmployee.records[workDate], check_in_at: toVietnamIso(checkIn), check_out_at: toVietnamIso(checkOut) } as AttendanceRecord } });
    } catch (err) {
      alert(`Không lưu được dữ liệu: ${(err as Error).message}`);
    }
  }

  function showPayrollQR(userId: string) {
    const emp = employees.find(e => e.user_id === userId);
    if (!emp) return;
    const payroll = getEmployeePayroll(emp, days);
    const advance = getEmployeeAdvance(emp);
    const takeHome = Math.max(0, payroll.totalSalary - advance);
    if (takeHome <= 0) {
      alert('Lương thực nhận bằng 0, không cần tạo QR.');
      return;
    }
    const bankInfo = getEmployeeBankInfo(emp);
    const addInfo = `Luong ${monthValue} ${emp.user_name}`.slice(0, 50);
    const amount = Math.round(takeHome || 0);
    const qrUrl = `https://img.vietqr.io/image/${bankInfo.bank_code}-${bankInfo.bank_account}-compact2.png?amount=${amount}&addInfo=${encodeURIComponent(addInfo)}&accountName=${encodeURIComponent(bankInfo.bank_holder)}`;
    setQrModal({ url: qrUrl, employeeName: emp.user_name, amount, bankCode: bankInfo.bank_code, bankAccount: bankInfo.bank_account, bankHolder: bankInfo.bank_holder, type: 'salary' });
  }

  async function saveAdvanceAndShowQR(userId: string, amount: number) {
    const emp = employees.find(e => e.user_id === userId);
    if (!emp) return false;
    if (!amount || amount <= 0) {
      alert('Vui lòng nhập số tiền ứng lương hợp lệ.');
      return false;
    }

    const bankInfo = getEmployeeBankInfo(emp);
    const addInfo = `Ung luong ${monthValue} ${emp.user_name}`.slice(0, 50);
    const qrUrl = `https://img.vietqr.io/image/${bankInfo.bank_code}-${bankInfo.bank_account}-compact2.png?amount=${amount}&addInfo=${encodeURIComponent(addInfo)}&accountName=${encodeURIComponent(bankInfo.bank_holder)}`;

    try {
      const workDate = `${monthValue}-01`;
      const response = await fetch(`${SUPABASE_URL}/rest/v1/attendance?on_conflict=user_id,work_date`, {
        method: 'POST',
        headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=representation' },
        body: JSON.stringify({
          user_id: emp.user_id,
          user_name: emp.user_name,
          work_date: workDate,
          ung_tien: amount,
          salary: getEmployeeSalary(emp) || null,
        }),
      });
      if (!response.ok) {
        const message = await response.text();
        throw new Error(message || `Supabase error ${response.status}`);
      }

      const existingRecord = emp.records[workDate];
      const updatedRecord = {
        ...(existingRecord || {}),
        user_id: emp.user_id,
        user_name: emp.user_name,
        work_date: workDate,
        ung_tien: amount,
        salary: getEmployeeSalary(emp) || null,
      } as AttendanceRecord;
      const updatedEmployee = {
        ...emp,
        records: {
          ...emp.records,
          [workDate]: updatedRecord,
        },
      };

      setEmployees(current => current.map(employee => employee.user_id === userId ? updatedEmployee : employee));
      setSelectedEmployee(current => current?.user_id === userId ? updatedEmployee : current);
      setQrModal({ url: qrUrl, employeeName: emp.user_name, amount, bankCode: bankInfo.bank_code, bankAccount: bankInfo.bank_account, bankHolder: bankInfo.bank_holder, type: 'advance' });
      loadAttendance();
      return true;
    } catch (err) {
      console.error('Failed to save advance:', err);
      alert(`Không lưu được tiền ứng lương: ${(err as Error).message}`);
      return false;
    }
  }

  function openAdvanceAmountModal(employee: Employee) {
    const currentAdvance = getEmployeeAdvance(employee);
    setAdvanceModalEmployee(employee);
    setAdvanceDraftAmount(currentAdvance ? formatMoneyInput(currentAdvance) : '');
    setAdvanceError('');
  }

  function closeAdvanceAmountModal() {
    if (savingAdvance) return;
    setAdvanceModalEmployee(null);
    setAdvanceDraftAmount('');
    setAdvanceError('');
  }

  function updateAdvanceDraftAmount(value: string) {
    setAdvanceDraftAmount(formatMoneyInput(value));
    setAdvanceError('');
  }

  async function submitAdvanceAmount() {
    if (!advanceModalEmployee) return;
    const amount = parseMoneyInput(advanceDraftAmount);
    if (!amount || amount <= 0) {
      setAdvanceError('Vui lòng nhập số tiền ứng lương hợp lệ.');
      return;
    }

    setSavingAdvance(true);
    const saved = await saveAdvanceAndShowQR(advanceModalEmployee.user_id, amount);
    setSavingAdvance(false);
    if (saved) {
      closeAdvanceAmountModal();
    }
  }

  function formatVietnamDateLabel(dayKey: string) {
    const [year, month, day] = dayKey.split('-');
    const date = new Date(Number(year), Number(month) - 1, Number(day));
    return `${day}/${month}/${year} (${WEEKDAY_LABELS[date.getDay()]})`;
  }

  const editableDays = days.filter(d => !isFutureDay(d.key));

  return (
    <div className="container attendance-page">
      <div className="app-shell">
        <Navigation />

        <div className="attendance-header-card attendance-header-card--compact">
          <div className="attendance-toolbar">
            <div className="attendance-toolbar-group">
              <label htmlFor="monthPicker">Tháng</label>
              <input type="month" id="monthPicker" value={monthValue} onChange={e => setMonthValue(e.target.value)} />
            </div>
            <div className="attendance-toolbar-group">
              <label htmlFor="keyword">Nhân viên</label>
              <input type="text" id="keyword" value={keyword} onChange={e => setKeyword(e.target.value)} placeholder="Tìm theo tên hoặc mã nhân viên" />
            </div>
            <button className="btn btn-primary attendance-refresh-btn" onClick={() => loadAttendance()}>Cập nhật</button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="attendance-tabbar">
          <button
            onClick={() => setActiveTab('attendance')}
            className={`btn attendance-tab ${activeTab === 'attendance' ? 'btn-primary' : 'btn-secondary'}`}
          >
            Bảng chấm công
          </button>
          <button
            onClick={() => setActiveTab('payroll')}
            className={`btn attendance-tab ${activeTab === 'payroll' ? 'btn-primary' : 'btn-secondary'}`}
          >
            Bảng lương
          </button>
        </div>

        {/* Attendance Board Tab */}
        {activeTab === 'attendance' && (
          <div className="attendance-board-card" style={{
            animation: 'fade-in-up 0.4s ease-out',
          }}>
            <div className="attendance-board-head">
            </div>
            <div className="attendance-board-scroll">
              <table className="attendance-board-table">
                <thead>
                  <tr>
                    <th className="attendance-col-employee">Thông tin nhân viên</th>
                    {days.map(day => (
                      <th key={day.key} className={day.isOffday ? 'attendance-col-weekend' : ''}>
                        <span className="attendance-day-number">{day.day}</span>
                        <span className="attendance-day-label">{day.weekday}</span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr><td colSpan={days.length + 1} className="attendance-empty">Đang tải...</td></tr>
                  ) : employees.length === 0 ? (
                    <tr><td colSpan={days.length + 1} className="attendance-empty">Không có dữ liệu phù hợp</td></tr>
                  ) : (
                    employees.map(emp => (
                      <tr key={emp.user_id} className="attendance-row-clickable" onClick={() => openAttendanceModal(emp.user_id)}>
                        <td className="attendance-employee-cell">
                          <div className="attendance-avatar">{emp.user_name.charAt(0).toUpperCase()}</div>
                          <div>
                            <div className="attendance-employee-name">{escapeHtml(emp.user_name)}</div>
                            <div className="attendance-employee-id">{escapeHtml(emp.user_id)}</div>
                          </div>
                        </td>
                        {days.map(day => {
                          const status = getCellStatus(emp.records[day.key], day);
                          return (
                            <td key={day.key} className={`attendance-cell ${status.className}`} title={status.title}>
                              {status.symbol}
                            </td>
                          );
                        })}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Payroll Tab */}
        {activeTab === 'payroll' && (
          <div className="attendance-board-card" style={{
            animation: 'fade-in-up 0.4s ease-out',
          }}>
            <div className="attendance-board-head">
              <div>
                <strong>Bảng lương theo nhân viên</strong>
                <div className="attendance-board-meta">Tổng hợp ngày công, mức lương và lương tạm tính theo tháng đang chọn.</div>
              </div>
              <div className="attendance-board-meta">{payrollMeta}</div>
            </div>
            <div className="attendance-board-scroll">
              <table className="attendance-board-table attendance-payroll-table">
                <thead>
                  <tr>
                    <th className="attendance-col-employee">Nhân viên</th>
                    <th>Mức lương</th>
                    <th>Công chuẩn</th>
                    <th>Ngày công</th>
                    <th>Đi muộn</th>
                    <th>Về sớm</th>
                    <th>Chưa chấm ra</th>
                    <th>Tạm tính</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr><td colSpan={8} className="attendance-empty">Đang tải...</td></tr>
                  ) : employees.length === 0 ? (
                    <tr><td colSpan={8} className="attendance-empty">Không có dữ liệu phù hợp</td></tr>
                  ) : (
                    employees.map(emp => {
                      const payroll = getEmployeePayroll(emp, days);
                      return (
                        <tr key={emp.user_id} className="attendance-row-clickable" onClick={() => openPayrollModal(emp.user_id)}>
                          <td className="attendance-employee-cell">
                            <div className="attendance-avatar">{emp.user_name.charAt(0).toUpperCase()}</div>
                            <div>
                              <div className="attendance-employee-name">{escapeHtml(emp.user_name)}</div>
                              <div className="attendance-employee-id">{escapeHtml(emp.user_id)}</div>
                            </div>
                          </td>
                          <td>{formatCurrency(payroll.salaryRate)}</td>
                          <td>{payroll.standardWorkingDays}</td>
                          <td>{payroll.workedDays}</td>
                          <td>{payroll.lateCount}</td>
                          <td>{payroll.earlyCount}</td>
                          <td>{payroll.pendingCount}</td>
                          <td className="attendance-payroll-amount">{formatCurrency(payroll.totalSalary)}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {showAttendanceModal && selectedEmployee && (
        <div className="modal show" onClick={() => setShowAttendanceModal(false)}>
          <div className="modal-content attendance-modal-content" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h2>{selectedEmployee.user_name}</h2>
                <p className="attendance-modal-subtitle">Mã nhân viên: {selectedEmployee.user_id}</p>
              </div>
              <button className="modal-close" onClick={() => setShowAttendanceModal(false)}>×</button>
            </div>
            <div className="attendance-modal-body">
              <div className="attendance-edit-card">
                <div className="attendance-edit-head">
                  <div>
                    <strong>Mức lương tháng</strong>
                    <span>Nhập lương tháng hiện tại.</span>
                  </div>
                </div>
                <div className="form-row attendance-edit-grid">
                  <div className="form-group">
                    <label>Mức lương</label>
                    <input type="number" id={`employee-salary-${selectedEmployee.user_id}`} defaultValue={getEmployeeSalary(selectedEmployee) || ''} min="0" step="1000" placeholder="VD: 9000000" />
                  </div>
                </div>
              </div>
              {editableDays.map(day => {
                const record = selectedEmployee.records[day.key] || {};
                const disabled = day.isOffday ? 'disabled' : '';
                const note = day.isOffday ? 'Chủ nhật nghỉ' : getCellStatus(record, day).title;
                return (
                  <div key={day.key} className="attendance-edit-card">
                    <div className="attendance-edit-head">
                      <div>
                        <strong>{formatVietnamDateLabel(day.key)}</strong>
                        <span>{note}</span>
                      </div>
                      <button className="btn btn-primary btn-sm" disabled={!!disabled} onClick={() => {
                        const checkIn = (document.getElementById(`checkin-${selectedEmployee.user_id}-${day.key}`) as HTMLInputElement)?.value;
                        const checkOut = (document.getElementById(`checkout-${selectedEmployee.user_id}-${day.key}`) as HTMLInputElement)?.value;
                        saveEmployeeDay(selectedEmployee.user_id, day.key, checkIn, checkOut);
                      }}>Lưu</button>
                    </div>
                    <div className="form-row attendance-edit-grid">
                      <div className="form-group">
                        <label>Giờ vào làm</label>
                        <input type="datetime-local" id={`checkin-${selectedEmployee.user_id}-${day.key}`} defaultValue={formatDateTimeLocalInput(record.check_in_at)} disabled={!!disabled} />
                      </div>
                      <div className="form-group">
                        <label>Giờ tan làm</label>
                        <input type="datetime-local" id={`checkout-${selectedEmployee.user_id}-${day.key}`} defaultValue={formatDateTimeLocalInput(record.check_out_at)} disabled={!!disabled} />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {showPayrollModal && selectedEmployee && (
        <div className="modal show" onClick={() => setShowPayrollModal(false)}>
          <div className="modal-content attendance-modal-content" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h2>Bảng lương: {selectedEmployee.user_name}</h2>
                <p className="attendance-modal-subtitle">Mã nhân viên: {selectedEmployee.user_id}</p>
              </div>
              <button className="modal-close" onClick={() => setShowPayrollModal(false)}>×</button>
            </div>
            <div className="attendance-modal-body">
              {(() => {
                const payroll = getEmployeePayroll(selectedEmployee, days);
                const advance = getEmployeeAdvance(selectedEmployee);
                const takeHome = Math.max(0, payroll.totalSalary - advance);
                const dailySalary = payroll.standardWorkingDays ? payroll.salaryRate / payroll.standardWorkingDays : 0;
                const hourlySalary = dailySalary / 9;
                const bankInfo = getEmployeeBankInfo(selectedEmployee);
                return (
                  <div className="attendance-payroll-summary-card">
                    <div className="attendance-payroll-summary-head attendance-payroll-summary-head--actions">
                      <strong>Kết quả chi tiết</strong>
                      <div style={{ display: 'flex', gap: 8 }}>
                        <button className="btn btn-secondary" onClick={() => openAdvanceAmountModal(selectedEmployee)}>Tạo QR ứng lương</button>
                        <button className="btn btn-primary" onClick={() => showPayrollQR(selectedEmployee.user_id)}>Tạo QR chuyển lương</button>
                      </div>
                    </div>
                    <div className="attendance-payroll-summary-grid">
                      <div className="attendance-payroll-summary-item attendance-payroll-summary-item--wide">
                        <span>Ngày công thực tế:</span>
                        <strong>{payroll.workedDays.toFixed(1)} ngày</strong>
                      </div>
                      <div className="attendance-payroll-summary-item">
                        <span>Lương 1 ngày (9h):</span>
                        <strong>{formatCurrency(roundUpToTenThousand(dailySalary))}</strong>
                      </div>
                      <div className="attendance-payroll-summary-item">
                        <span>Lương 1 giờ:</span>
                        <strong>{formatCurrency(Math.round(hourlySalary))}</strong>
                      </div>
                      <div className="attendance-payroll-summary-item">
                        <span>Tăng ca (x1.5):</span>
                        <strong className="attendance-calc-green">{payroll.overtimeHours.toFixed(1)} giờ</strong>
                      </div>
                    </div>
                    <div className="attendance-payroll-summary-divider"></div>
                    <div className="attendance-payroll-total-list">
                      <div className="attendance-payroll-total-row">
                        <span>Lương tháng:</span>
                        <strong>{formatCurrency(roundUpToTenThousand(payroll.salaryRate))}</strong>
                      </div>
                      <div className="attendance-payroll-total-row">
                        <span>Trừ thiếu công ({payroll.deductedHours.toFixed(1)}h):</span>
                        <strong className="attendance-payroll-negative">({formatCurrency(roundUpToTenThousand(payroll.deductedHours * hourlySalary))})</strong>
                      </div>
                      <div className="attendance-payroll-total-row">
                        <span>Tiền tăng ca:</span>
                        <strong className="attendance-calc-green">{formatCurrency(payroll.overtimePay)}</strong>
                      </div>
                      <div className="attendance-payroll-total-row attendance-payroll-total-row--bold">
                        <span>Tổng thu nhập:</span>
                        <strong>{formatCurrency(payroll.totalSalary)}</strong>
                      </div>
                    </div>
                    <div className="attendance-payroll-advance-box">
                      <label>Tiền tạm ứng</label>
                      <div className="attendance-payroll-advance-value">({formatCurrency(advance)})</div>
                    </div>
                    <div className="attendance-payroll-final-box">
                      <span>Lương thực nhận:</span>
                      <strong>{formatCurrency(takeHome)}</strong>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {advanceModalEmployee && (
        <div className="modal show" onClick={closeAdvanceAmountModal}>
          <form
            className="modal-content attendance-advance-modal"
            onClick={e => e.stopPropagation()}
            onSubmit={e => {
              e.preventDefault();
              submitAdvanceAmount();
            }}
          >
            <div className="modal-header">
              <div>
                <h2>Ứng lương</h2>
                <p className="attendance-modal-subtitle">{advanceModalEmployee.user_name}</p>
              </div>
              <button type="button" className="modal-close" onClick={closeAdvanceAmountModal} disabled={savingAdvance}>×</button>
            </div>
            <div className="attendance-modal-body">
              <div className="form-group">
                <label htmlFor="advanceAmount">Số tiền ứng</label>
                <input
                  id="advanceAmount"
                  inputMode="numeric"
                  autoFocus
                  value={advanceDraftAmount}
                  onChange={e => updateAdvanceDraftAmount(e.target.value)}
                  placeholder="VD: 5.000.000"
                />
                {advanceError && <div className="attendance-advance-error">{advanceError}</div>}
              </div>
              <div className="attendance-advance-actions">
                <button type="button" className="btn btn-secondary" onClick={closeAdvanceAmountModal} disabled={savingAdvance}>Hủy</button>
                <button type="submit" className="btn btn-primary" disabled={savingAdvance}>
                  {savingAdvance ? 'Đang tạo...' : 'Tạo QR'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {qrModal && (
        <div className="modal show" onClick={() => setQrModal(null)}>
          <div className="modal-content" style={{ maxWidth: 420, textAlign: 'center' }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h2>{qrModal.type === 'advance' ? 'QR ứng lương' : 'QR chuyển lương'}</h2>
                <p className="attendance-modal-subtitle">{qrModal.employeeName} — {qrModal.amount.toLocaleString('vi-VN')} đ</p>
              </div>
              <button className="modal-close" onClick={() => setQrModal(null)}>×</button>
            </div>
            <div className="attendance-modal-body" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
              <div className="qr-info-box">
                <div className="qr-info-row"><span>Ngân hàng:</span><strong style={{ textTransform: 'capitalize' }}>{qrModal.bankCode}</strong></div>
                <div className="qr-info-row"><span>Số tài khoản:</span><strong>{qrModal.bankAccount}</strong></div>
                <div className="qr-info-row"><span>Số tiền:</span><strong className="qr-amount">{qrModal.amount.toLocaleString('vi-VN')} đ</strong></div>
              </div>
              <img src={qrModal.url} alt="QR chuyển lương" style={{ width: 280, borderRadius: 12, border: '1px solid #e2e8f0', background: '#fff' }} />
              <p style={{ fontSize: 13, color: '#6b7280', margin: 0 }}>
                {qrModal.type === 'advance' ? 'Quét mã QR bằng app ngân hàng để ứng lương' : 'Quét mã QR bằng app ngân hàng để chuyển lương'}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
