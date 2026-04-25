'use client';

import { useState, useEffect, useCallback } from 'react';
import Navigation from '@/components/Navigation';
import { SUPABASE_URL, SUPABASE_KEY, fetchJson, getStatusLabel, formatMoney, escapeHtml } from '@/lib/supabase';
import { supabase } from '@/lib/supabase-client';

const PAGE_SIZE = 20;
const FETCH_LIMIT = 1000;

const defaultCategories = [
  { id: 1, code: 'CP01', name: 'Vải chính' },
  { id: 2, code: 'CP02', name: 'Vải lót' },
  { id: 3, code: 'CP03', name: 'Phụ liệu may' },
  { id: 4, code: 'CP04', name: 'Tem nhãn' },
  { id: 5, code: 'CP05', name: 'Bao bì' },
  { id: 6, code: 'CP06', name: 'Gia công cắt' },
  { id: 7, code: 'CP07', name: 'Gia công may' },
  { id: 8, code: 'CP08', name: 'Gia công hoàn thiện' },
  { id: 9, code: 'CP09', name: 'Nhập hàng TP' },
  { id: 10, code: 'CP10', name: 'Ship đầu vào' },
  { id: 11, code: 'CP11', name: 'Lương NV' },
  { id: 12, code: 'CP12', name: 'Hoa hồng CTV' },
  { id: 13, code: 'CP13', name: 'Thuê mặt bằng' },
  { id: 14, code: 'CP14', name: 'Điện nước internet' },
  { id: 15, code: 'CP15', name: 'Quảng cáo' },
  { id: 16, code: 'CP16', name: 'Chụp ảnh/video' },
  { id: 17, code: 'CP17', name: 'Livestream' },
  { id: 18, code: 'CP18', name: 'Ship giao khách' },
  { id: 19, code: 'CP19', name: 'Phí COD/hoàn' },
  { id: 20, code: 'CP20', name: 'Đổi trả/lỗi' },
  { id: 21, code: 'CP21', name: 'Ngân hàng' },
  { id: 22, code: 'CP22', name: 'Phần mềm' },
  { id: 23, code: 'CP23', name: 'Kế toán/HĐĐT' },
  { id: 24, code: 'CP24', name: 'Công cụ dụng cụ' },
  { id: 25, code: 'CP25', name: 'Đi lại/công tác' },
  { id: 26, code: 'CP26', name: 'Chi phí khác' },
];

interface Expense {
  id: number;
  groupKey?: string;
  invoice_number: string | null;
  expense_date: string;
  invoice_date: string | null;
  vendor_name: string | null;
  vendor_tax_code: string | null;
  vendor_address: string | null;
  store_name: string | null;
  branch_name: string | null;
  cost_month: string | null;
  document_number: string | null;
  payment_method: string | null;
  payment_status: string;
  total_amount: number;
  paid_amount: number;
  hasFile?: boolean;
  expense_code?: string;
  expense_codes?: string[];
  category_labels?: string[];
  item_names?: string[];
  descriptions?: string[];
  notes?: string[];
  items?: Expense[];
  category_id?: number | string;
  item_name?: string;
  description?: string;
  note?: string;
  expense_files?: unknown[];
  quantity?: number;
  unit_price?: number;
  unit?: string;
}

interface Filters {
  from: string;
  to: string;
  category: string;
  vendor: string;
  invoice: string;
  status: string;
  store: string;
  month: string;
}

export default function ExpensesPage() {
  const [categories, setCategories] = useState(defaultCategories);
  const [groupedExpenses, setGroupedExpenses] = useState<Expense[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState<Filters>({
    from: '',
    to: '',
    category: '',
    vendor: '',
    invoice: '',
    status: '',
    store: '',
    month: '',
  });
  const [selectedExpense, setSelectedExpense] = useState<Expense | null>(null);
  const [showDetailModal, setShowDetailModal] = useState(false);

  useEffect(() => {
    loadCategories();
  }, []);

  useEffect(() => {
    loadData();
  }, [filters]);

  // Real-time subscription for expenses
  useEffect(() => {
    const channel = supabase
      .channel('expenses-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'expenses' }, () => {
        loadData();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  async function loadCategories() {
    try {
      const res = await fetchJson(`${SUPABASE_URL}/rest/v1/expense_categories?select=*&order=sort_order.asc`);
      if (res.length) setCategories(res);
    } catch (err) {
      console.error('Failed to load categories:', err);
    }
  }

  function getFiltersArray() {
    const arr: string[] = [];
    if (filters.from) arr.push(`expense_date=gte.${filters.from}`);
    if (filters.to) arr.push(`expense_date=lte.${filters.to}`);
    if (filters.category) arr.push(`category_id=eq.${filters.category}`);
    if (filters.vendor) arr.push(`vendor_name=ilike.*${filters.vendor}*`);
    if (filters.invoice) arr.push(`invoice_number=ilike.*${filters.invoice}*`);
    if (filters.status) arr.push(`payment_status=eq.${filters.status}`);
    if (filters.store) arr.push(`store_name=eq.${filters.store}`);
    if (filters.month) {
      arr.push(`cost_month=gte.${filters.month}-01`);
      arr.push(`cost_month=lte.${filters.month}-31`);
    }
    return arr;
  }

  async function loadData() {
    setLoading(true);
    try {
      const filterArr = getFiltersArray();
      const filterStr = filterArr.length ? filterArr.join('&') : '';
      const url = `${SUPABASE_URL}/rest/v1/expenses?select=*${filterStr ? '&' + filterStr : ''}&order=expense_date.desc,id.desc&limit=${FETCH_LIMIT}`;
      const res = await fetchJson(url);
      const grouped = groupExpenses(res);
      setGroupedExpenses(grouped);
      setCurrentPage(1);
    } catch (err) {
      console.error('Failed to load data:', err);
    } finally {
      setLoading(false);
    }
  }

  function groupExpenses(data: Expense[]) {
    const groups = new Map<string, Expense>();
    data.forEach((item) => {
      const key = item.invoice_number || `expense-${item.id}`;
      if (!groups.has(key)) {
        groups.set(key, {
          ...item,
          groupKey: key,
          expense_codes: [],
          category_labels: [],
          item_names: [],
          descriptions: [],
          notes: [],
          items: [],
          total_amount: 0,
          paid_amount: 0,
        });
      }
      const group = groups.get(key)!;
      group.total_amount += Number(item.total_amount) || 0;
      group.paid_amount += Number(item.paid_amount) || 0;
      group.hasFile = group.hasFile || Boolean((item as unknown as { expense_files?: unknown[] }).expense_files?.length);
      if (item.expense_code && group.expense_codes && !group.expense_codes.includes(item.expense_code)) group.expense_codes.push(item.expense_code);
      const cat = categories.find(c => Number(c.id) === Number(item.category_id));
      const catLabel = cat ? `${cat.code} - ${cat.name}` : '-';
      if (catLabel !== '-' && group.category_labels && !group.category_labels.includes(catLabel)) group.category_labels.push(catLabel);
      if (item.item_name && group.item_names && !group.item_names.includes(item.item_name)) group.item_names.push(item.item_name);
      if (item.description && group.descriptions && !group.descriptions.includes(item.description)) group.descriptions.push(item.description);
      if (item.note && group.notes && !group.notes.includes(item.note)) group.notes.push(item.note);
      if (group.payment_status !== item.payment_status) {
        if (group.paid_amount === 0) group.payment_status = 'unpaid';
        else if (group.paid_amount < group.total_amount) group.payment_status = 'partial';
        else group.payment_status = 'paid';
      }
      if (group.items) group.items.push(item);
    });
    return Array.from(groups.values());
  }

  function formatDisplayDate(value: string | null) {
    if (!value) return '-';
    const parts = String(value).split('-');
    if (parts.length !== 3) return escapeHtml(value);
    return `${parts[2]}-${parts[1]}-${parts[0]}`;
  }

  function handleFilterChange(e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) {
    setFilters(prev => ({ ...prev, [e.target.name]: e.target.value }));
  }

  function clearFilters() {
    setFilters({ from: '', to: '', category: '', vendor: '', invoice: '', status: '', store: '', month: '' });
  }

  function viewExpense(groupKey: string) {
    const expense = groupedExpenses.find(e => e.groupKey === groupKey);
    if (expense) {
      setSelectedExpense(expense);
      setShowDetailModal(true);
    }
  }

  const totalPages = Math.max(1, Math.ceil(groupedExpenses.length / PAGE_SIZE));
  const startIndex = (currentPage - 1) * PAGE_SIZE;
  const pageData = groupedExpenses.slice(startIndex, startIndex + PAGE_SIZE);

  return (
    <div className="container">
      <div className="app-shell">
        <Navigation />

        <div className="page-head">
          <div>
            <h1>Danh sách chi phí</h1>
            <p>Xem, lọc và mở chi tiết hóa đơn.</p>
          </div>
        </div>

        <div className="filter-card">
          <div className="section-head">
            <div className="section-intro">
              <h2>Bộ lọc</h2>
            </div>
          </div>
          <div className="filter-row">
            <div className="filter-group">
              <label>Từ ngày</label>
              <input type="date" name="from" value={filters.from} onChange={handleFilterChange} />
            </div>
            <div className="filter-group">
              <label>Đến ngày</label>
              <input type="date" name="to" value={filters.to} onChange={handleFilterChange} />
            </div>
            <div className="filter-group">
              <label>Nhóm chi phí</label>
              <select name="category" value={filters.category} onChange={handleFilterChange}>
                <option value="">--Tất cả--</option>
                {categories.map(c => (
                  <option key={c.id} value={c.id}>{c.code} - {c.name}</option>
                ))}
              </select>
            </div>
            <div className="filter-group">
              <label>Nhà cung cấp</label>
              <input type="text" name="vendor" value={filters.vendor} onChange={handleFilterChange} placeholder="Tìm NCC..." />
            </div>
            <div className="filter-group">
              <label>Số hóa đơn</label>
              <input type="text" name="invoice" value={filters.invoice} onChange={handleFilterChange} placeholder="Tìm số HĐ..." />
            </div>
            <div className="filter-group">
              <label>Trạng thái</label>
              <select name="status" value={filters.status} onChange={handleFilterChange}>
                <option value="">--Tất cả--</option>
                <option value="paid">Đã thanh toán</option>
                <option value="unpaid">Chưa thanh toán</option>
                <option value="partial">Một phần</option>
              </select>
            </div>
            <div className="filter-group">
              <label>Kho/Shop</label>
              <select name="store" value={filters.store} onChange={handleFilterChange}>
                <option value="">--Tất cả--</option>
                <option value="Kho Sài Gòn">Kho Sài Gòn</option>
                <option value="Shop Q12">Shop Q12</option>
                <option value="Showroom">Showroom</option>
              </select>
            </div>
            <div className="filter-group">
              <label>Tháng hạch toán</label>
              <input type="month" name="month" value={filters.month} onChange={handleFilterChange} />
            </div>
            <button className="btn btn-primary" onClick={() => loadData()}>Lọc</button>
            <button className="btn btn-secondary" onClick={clearFilters}>Xóa lọc</button>
          </div>
        </div>

        <div className="table-card">
          <table className="responsive-table expenses-table" style={{ minWidth: 1200 }}>
            <thead>
              <tr>
                <th>Ngày chi</th>
                <th>Số HĐ</th>
                <th>Nhà cung cấp</th>
                <th>Nhóm</th>
                <th>Tên khoản chi</th>
                <th className="amount">Tổng tiền</th>
                <th className="amount">Đã TT</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} className="empty">Đang tải...</td></tr>
              ) : pageData.length === 0 ? (
                <tr><td colSpan={7} className="empty">Không có dữ liệu</td></tr>
              ) : (
                pageData.map((e) => (
                  <tr key={e.groupKey || e.id} className="clickable-row" onClick={() => e.groupKey && viewExpense(e.groupKey)}>
                    <td data-label="Ngày chi">{formatDisplayDate(e.expense_date)}</td>
                    <td data-label="Số HĐ">
                      <span className="invoice-link" onClick={(ev) => { ev.stopPropagation(); e.groupKey && viewExpense(e.groupKey); }}>
                        {e.invoice_number || 'Xem chi tiết'}
                      </span>
                    </td>
                    <td data-label="Nhà cung cấp">{e.vendor_name || ''}</td>
                    <td data-label="Nhóm">{escapeHtml((e.category_labels || []).map(l => l.split(' - ')[0]).join(', ') || '-')}</td>
                    <td data-label="Tên khoản chi">{escapeHtml((e.item_names || []).join(' | ') || '-')}</td>
                    <td data-label="Tổng tiền" className="amount">{(e.total_amount || 0).toLocaleString('vi-VN')}</td>
                    <td data-label="Đã TT" className="amount">{(e.paid_amount || 0).toLocaleString('vi-VN')}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="pagination">
          <button onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1}>←</button>
          Trang {currentPage} / {totalPages}
          <button onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages}>→</button>
        </div>
      </div>

      {showDetailModal && selectedExpense && (
        <div className="modal show" onClick={() => setShowDetailModal(false)}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Chi tiết hóa đơn</h2>
              <button className="modal-close" onClick={() => setShowDetailModal(false)}>×</button>
            </div>
            <div className="detail-grid">
              <div className="detail-item"><strong>Số hóa đơn</strong><span>{selectedExpense.invoice_number || '-'}</span></div>
              <div className="detail-item"><strong>Ngày chi</strong><span>{formatDisplayDate(selectedExpense.expense_date)}</span></div>
              <div className="detail-item"><strong>Ngày hóa đơn</strong><span>{formatDisplayDate(selectedExpense.invoice_date)}</span></div>
              <div className="detail-item"><strong>Nhà cung cấp</strong><span>{selectedExpense.vendor_name || '-'}</span></div>
              <div className="detail-item"><strong>Mã số thuế</strong><span>{selectedExpense.vendor_tax_code || '-'}</span></div>
              <div className="detail-item"><strong>Nhóm chi phí</strong><span>{(selectedExpense.category_labels || []).join(', ')}</span></div>
              <div className="detail-item"><strong>Tên khoản chi</strong><span>{(selectedExpense.item_names || []).join(' | ')}</span></div>
              <div className="detail-item"><strong>Tổng tiền</strong><span>{formatMoney(selectedExpense.total_amount)}</span></div>
              <div className="detail-item"><strong>Đã thanh toán</strong><span>{formatMoney(selectedExpense.paid_amount)}</span></div>
              <div className="detail-item"><strong>Trạng thái</strong><span>{getStatusLabel(selectedExpense.payment_status)}</span></div>
              <div className="detail-item"><strong>Phương thức TT</strong><span>{selectedExpense.payment_method || '-'}</span></div>
              <div className="detail-item"><strong>Kho/Shop</strong><span>{selectedExpense.store_name || '-'}</span></div>
              <div className="detail-item"><strong>Chi nhánh</strong><span>{selectedExpense.branch_name || '-'}</span></div>
              <div className="detail-item"><strong>Tháng hạch toán</strong><span>{formatDisplayDate(selectedExpense.cost_month)}</span></div>
              <div className="detail-item full">
                <strong>Chi tiết khoản chi</strong>
                <span>
                  {(selectedExpense.items || []).map((item, idx) => (
                    <span key={idx}>
                      {idx + 1}. {escapeHtml(item.item_name || '-')} | {escapeHtml((selectedExpense.category_labels || [])[idx] || '-')} | SL: {escapeHtml(String(item.quantity ?? '-'))} | Đơn giá: {formatMoney(item.unit_price)} | Thành tiền: {formatMoney(item.total_amount)}
                      <br />
                    </span>
                  ))}
                </span>
              </div>
              <div className="detail-item full"><strong>Diễn giải</strong><span>{(selectedExpense.descriptions || []).join(' | ') || '-'}</span></div>
              <div className="detail-item full"><strong>Ghi chú</strong><span>{(selectedExpense.notes || []).join(' | ') || '-'}</span></div>
              <div className="detail-item full"><strong>Địa chỉ NCC</strong><span>{selectedExpense.vendor_address || '-'}</span></div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
