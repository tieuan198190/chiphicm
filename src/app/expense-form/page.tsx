'use client';

import { useState, useEffect, useRef } from 'react';
import Navigation from '@/components/Navigation';
import { SUPABASE_URL, SUPABASE_KEY, fetchJson } from '@/lib/supabase';

const categories = [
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

interface FormData {
  expense_date: string;
  invoice_date: string;
  invoice_number: string;
  document_number: string;
  expense_code: string;
  vendor_name: string;
  vendor_tax_code: string;
  vendor_phone: string;
  vendor_address: string;
  category_id: string;
  item_name: string;
  description: string;
  quantity: number;
  unit: string;
  unit_price: number;
  subtotal: number;
  vat_amount: number;
  other_amount: number;
  total_amount: number;
  payment_method: string;
  payment_status: string;
  paid_amount: number;
  paid_at: string;
  store_name: string;
  branch_name: string;
  cost_month: string;
  is_business_expense: boolean;
  s2c_eligible: boolean;
  note: string;
}

export default function ExpenseFormPage() {
  const [formData, setFormData] = useState<FormData>({
    expense_date: '',
    invoice_date: '',
    invoice_number: '',
    document_number: '',
    expense_code: '',
    vendor_name: '',
    vendor_tax_code: '',
    vendor_phone: '',
    vendor_address: '',
    category_id: '',
    item_name: '',
    description: '',
    quantity: 1,
    unit: '',
    unit_price: 0,
    subtotal: 0,
    vat_amount: 0,
    other_amount: 0,
    total_amount: 0,
    payment_method: 'cash',
    payment_status: 'paid',
    paid_amount: 0,
    paid_at: '',
    store_name: '',
    branch_name: '',
    cost_month: '',
    is_business_expense: true,
    s2c_eligible: true,
    note: '',
  });

  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const today = new Date();
    setFormData(prev => ({
      ...prev,
      expense_date: today.toISOString().split('T')[0],
      cost_month: `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`,
    }));
  }, []);

  const calc = () => {
    const qty = formData.quantity || 0;
    const price = formData.unit_price || 0;
    const vat = formData.vat_amount || 0;
    const other = formData.other_amount || 0;
    const subtotal = qty * price;
    const total = subtotal + vat + other;
    setFormData(prev => ({ ...prev, subtotal, total_amount: total }));
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value, type } = e.target;
    const checked = (e.target as HTMLInputElement).checked;
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : type === 'number' ? parseFloat(value) || 0 : value,
    }));
    if (name === 'quantity' || name === 'unit_price' || name === 'vat_amount' || name === 'other_amount') {
      setTimeout(calc, 0);
    }
  };

  const setCostMonth = () => {
    if (formData.expense_date) {
      const date = new Date(formData.expense_date);
      setFormData(prev => ({
        ...prev,
        cost_month: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`,
      }));
    }
  };

  const onStatusChange = () => {
    const { payment_status, total_amount } = formData;
    if (payment_status === 'paid') {
      setFormData(prev => ({
        ...prev,
        paid_amount: total_amount,
        paid_at: new Date().toISOString().slice(0, 16),
      }));
    } else if (payment_status === 'unpaid') {
      setFormData(prev => ({ ...prev, paid_amount: 0 }));
    }
  };

  const generateCode = () => {
    const d = formData.expense_date || new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const code = `CP-${d.replace(/-/g, '')}-${String(Math.floor(Math.random() * 999) + 1).padStart(3, '0')}`;
    setFormData(prev => ({ ...prev, expense_code: code }));
  };

  const previewFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      setFiles(Array.from(e.target.files));
    }
  };

  const removeFile = (index: number) => {
    const newFiles = files.filter((_, i) => i !== index);
    setFiles(newFiles);
    if (fileInputRef.current) {
      const dt = new DataTransfer();
      newFiles.forEach(f => dt.items.add(f));
      fileInputRef.current.files = dt.files;
    }
  };

  const resetForm = () => {
    setFormData({
      expense_date: new Date().toISOString().split('T')[0],
      invoice_date: '',
      invoice_number: '',
      document_number: '',
      expense_code: '',
      vendor_name: '',
      vendor_tax_code: '',
      vendor_phone: '',
      vendor_address: '',
      category_id: '',
      item_name: '',
      description: '',
      quantity: 1,
      unit: '',
      unit_price: 0,
      subtotal: 0,
      vat_amount: 0,
      other_amount: 0,
      total_amount: 0,
      payment_method: 'cash',
      payment_status: 'paid',
      paid_amount: 0,
      paid_at: '',
      store_name: '',
      branch_name: '',
      cost_month: formData.cost_month,
      is_business_expense: true,
      s2c_eligible: true,
      note: '',
    });
    setFiles([]);
  };

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const data = { ...formData };
    data.subtotal = (data.quantity || 0) * (data.unit_price || 0);
    data.total_amount = data.subtotal + (data.vat_amount || 0) + (data.other_amount || 0);
    if (data.cost_month) data.cost_month = `${data.cost_month}-01`;

    try {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/expenses`, {
        method: 'POST',
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${SUPABASE_KEY}`,
          'Content-Type': 'application/json',
          Prefer: 'return=representation',
        },
        body: JSON.stringify(data),
      });
      if (res.ok) {
        showToast('Lưu thành công!');
        setTimeout(resetForm, 1500);
      } else {
        const err = await res.text();
        showToast('Lỗi: ' + err.substring(0, 100), 'error');
      }
    } catch (err) {
      showToast('Lỗi kết nối: ' + (err as Error).message, 'error');
    }
  };

  return (
    <div className="container">
      <div className="app-shell">
        <Navigation />

        <div className="page-head">
          <div>
            <h1>Nhập chi phí</h1>
            <p>Tạo chứng từ chi phí mới.</p>
          </div>
        </div>

        <form className="form-card" onSubmit={handleSubmit}>
          <div className="section-title">A. Thông tin chứng từ</div>
          <div className="form-row">
            <div className="form-group">
              <label>Ngày chi <span className="req">*</span></label>
              <input
                type="date"
                name="expense_date"
                value={formData.expense_date}
                onChange={handleChange}
                onBlur={setCostMonth}
                required
              />
            </div>
            <div className="form-group">
              <label>Ngày hóa đơn</label>
              <input type="date" name="invoice_date" value={formData.invoice_date} onChange={handleChange} />
            </div>
            <div className="form-group">
              <label>Số hóa đơn</label>
              <input type="text" name="invoice_number" value={formData.invoice_number} onChange={handleChange} placeholder="VD: 00012345" />
            </div>
            <div className="form-group">
              <label>Số chứng từ</label>
              <input type="text" name="document_number" value={formData.document_number} onChange={handleChange} placeholder="VD: PC-20260404-01" />
            </div>
            <div className="form-group">
              <label>Mã chi phí</label>
              <div className="inline-field">
                <input type="text" name="expense_code" value={formData.expense_code} onChange={handleChange} placeholder="VD: CP-20260404-001" />
                <button type="button" className="btn btn-secondary" onClick={generateCode}>Tạo mã</button>
              </div>
            </div>
          </div>

          <div className="section-title">B. Nhà cung cấp</div>
          <div className="form-row">
            <div className="form-group">
              <label>Nhà cung cấp</label>
              <input type="text" name="vendor_name" value={formData.vendor_name} onChange={handleChange} />
            </div>
            <div className="form-group">
              <label>Mã số thuế</label>
              <input type="text" name="vendor_tax_code" value={formData.vendor_tax_code} onChange={handleChange} />
            </div>
            <div className="form-group">
              <label>Số điện thoại</label>
              <input type="text" name="vendor_phone" value={formData.vendor_phone} onChange={handleChange} />
            </div>
            <div className="form-group full">
              <label>Địa chỉ</label>
              <input type="text" name="vendor_address" value={formData.vendor_address} onChange={handleChange} />
            </div>
          </div>

          <div className="section-title">C. Nội dung chi phí</div>
          <div className="form-row">
            <div className="form-group">
              <label>Nhóm chi phí <span className="req">*</span></label>
              <select name="category_id" value={formData.category_id} onChange={handleChange} required>
                <option value="">--Chọn--</option>
                {categories.map(c => (
                  <option key={c.id} value={c.id}>{c.code} - {c.name}</option>
                ))}
              </select>
            </div>
            <div className="form-group full">
              <label>Tên khoản chi <span className="req">*</span></label>
              <input type="text" name="item_name" value={formData.item_name} onChange={handleChange} required placeholder="VD: Vải lụa may đầm A701" />
            </div>
            <div className="form-group full">
              <label>Diễn giải</label>
              <textarea name="description" value={formData.description} onChange={handleChange} placeholder="VD: Nhập vải cho đợt may tháng 4" />
            </div>
            <div className="form-group">
              <label>Số lượng <span className="req">*</span></label>
              <input type="number" name="quantity" value={formData.quantity} onChange={handleChange} min="0" step="0.01" required />
            </div>
            <div className="form-group">
              <label>Đơn vị</label>
              <select name="unit" value={formData.unit} onChange={handleChange}>
                <option value="">--Chọn--</option>
                <option value="mét">mét</option>
                <option value="cái">cái</option>
                <option value="bộ">bộ</option>
                <option value="đơn">đơn</option>
                <option value="kg">kg</option>
                <option value="tháng">tháng</option>
                <option value="lần">lần</option>
              </select>
            </div>
            <div className="form-group">
              <label>Đơn giá <span className="req">*</span></label>
              <input type="number" name="unit_price" value={formData.unit_price} onChange={handleChange} min="0" step="1" required />
            </div>
            <div className="form-group">
              <label>Thành tiền</label>
              <input type="number" value={formData.subtotal} readOnly />
            </div>
          </div>

          <div className="section-title">D. Thanh toán</div>
          <div className="form-row">
            <div className="form-group">
              <label>VAT</label>
              <input type="number" name="vat_amount" value={formData.vat_amount} onChange={handleChange} min="0" step="1" />
            </div>
            <div className="form-group">
              <label>Chi phí khác</label>
              <input type="number" name="other_amount" value={formData.other_amount} onChange={handleChange} min="0" step="1" />
            </div>
            <div className="form-group">
              <label>Tổng tiền</label>
              <input type="number" value={formData.total_amount} readOnly />
            </div>
            <div className="form-group">
              <label>Phương thức TT <span className="req">*</span></label>
              <select name="payment_method" value={formData.payment_method} onChange={handleChange} required>
                <option value="cash">Tiền mặt</option>
                <option value="bank_transfer">Chuyển khoản</option>
                <option value="cod">COD</option>
                <option value="ewallet">Ví điện tử</option>
                <option value="other">Khác</option>
              </select>
            </div>
            <div className="form-group">
              <label>Trạng thái TT <span className="req">*</span></label>
              <select name="payment_status" value={formData.payment_status} onChange={handleChange} onBlur={onStatusChange} required>
                <option value="paid">Đã thanh toán</option>
                <option value="unpaid">Chưa thanh toán</option>
                <option value="partial">Thanh toán một phần</option>
              </select>
            </div>
            <div className="form-group">
              <label>Đã thanh toán</label>
              <input type="number" name="paid_amount" value={formData.paid_amount} onChange={handleChange} min="0" step="1" />
            </div>
            <div className="form-group">
              <label>Thời gian TT</label>
              <input type="datetime-local" name="paid_at" value={formData.paid_at} onChange={handleChange} />
            </div>
          </div>

          <div className="section-title">E. Quản lý nội bộ</div>
          <div className="form-row">
            <div className="form-group">
              <label>Kho / Shop</label>
              <select name="store_name" value={formData.store_name} onChange={handleChange}>
                <option value="">--Chọn--</option>
                <option value="Kho Sài Gòn">Kho Sài Gòn</option>
                <option value="Shop Q12">Shop Q12</option>
                <option value="Showroom">Showroom</option>
              </select>
            </div>
            <div className="form-group">
              <label>Chi nhánh</label>
              <input type="text" name="branch_name" value={formData.branch_name} onChange={handleChange} />
            </div>
            <div className="form-group">
              <label>Tháng hạch toán</label>
              <input type="month" name="cost_month" value={formData.cost_month} onChange={handleChange} />
            </div>
            <div className="form-group" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <input type="checkbox" name="is_business_expense" checked={formData.is_business_expense} onChange={handleChange} id="is_business_expense" />
              <label style={{ margin: 0 }} htmlFor="is_business_expense">Chi phí kinh doanh</label>
            </div>
            <div className="form-group" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <input type="checkbox" name="s2c_eligible" checked={formData.s2c_eligible} onChange={handleChange} id="s2c_eligible" />
              <label style={{ margin: 0 }} htmlFor="s2c_eligible">Đưa vào S2c</label>
            </div>
            <div className="form-group full">
              <label>Ghi chú</label>
              <textarea name="note" value={formData.note} onChange={handleChange} />
            </div>
          </div>

          <div className="section-title">F. File đính kèm</div>
          <div className="form-group full">
            <input type="file" ref={fileInputRef} accept="image/*,.pdf" multiple onChange={previewFiles} />
            <div className="file-preview-list">
              {files.map((f, i) => (
                <div key={i} className="file-item">
                  <span>{f.name}</span>
                  <button type="button" onClick={() => removeFile(i)}>×</button>
                </div>
              ))}
            </div>
          </div>

          <div className="btn-row">
            <button type="button" className="btn btn-secondary" onClick={resetForm}>Xóa</button>
            <button type="submit" className="btn btn-primary">Lưu chi phí</button>
          </div>
        </form>
      </div>

      {toast && (
        <div className={`toast ${toast.type} show`}>{toast.message}</div>
      )}
    </div>
  );
}
