'use client';

import { useState, useEffect } from 'react';
import Navigation from '@/components/Navigation';
import { SUPABASE_URL, SUPABASE_KEY, fetchJson, escapeHtml } from '@/lib/supabase';
import { supabase } from '@/lib/supabase-client';

interface Category {
  id: number;
  code: string;
  name: string;
  description: string | null;
  sort_order: number;
  is_active: boolean;
}

export default function CategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [formData, setFormData] = useState({ code: '', name: '', description: '' });
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  useEffect(() => {
    loadCategories();
  }, []);

  // Real-time subscription for categories
  useEffect(() => {
    const channel = supabase
      .channel('categories-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'expense_categories' }, () => {
        loadCategories();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  async function loadCategories() {
    setLoading(true);
    try {
      const data = await fetchJson(`${SUPABASE_URL}/rest/v1/expense_categories?select=*&order=sort_order.asc`);
      setCategories(data);
    } catch (err) {
      showToast('Lỗi: ' + (err as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  }

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    setFormData(prev => ({ ...prev, [e.target.name]: e.target.value }));
  }

  function editCategory(cat: Category) {
    setEditingId(cat.id);
    setFormData({ code: cat.code, name: cat.name, description: cat.description || '' });
  }

  async function saveCategory() {
    const { code, name, description } = formData;
    if (!code || !name) {
      showToast('Mã và tên bắt buộc!', 'error');
      return;
    }

    const body = { code, name, description, sort_order: 0, is_active: true };

    try {
      if (editingId) {
        await fetch(`${SUPABASE_URL}/rest/v1/expense_categories?id=eq.${editingId}`, {
          method: 'PATCH',
          headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        showToast('Cập nhật thành công!');
      } else {
        await fetch(`${SUPABASE_URL}/rest/v1/expense_categories`, {
          method: 'POST',
          headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        showToast('Thêm mới thành công!');
      }
      setEditingId(null);
      setFormData({ code: '', name: '', description: '' });
      loadCategories();
    } catch (err) {
      showToast('Lỗi: ' + (err as Error).message, 'error');
    }
  }

  async function toggleCategory(id: number, isActive: boolean) {
    try {
      await fetch(`${SUPABASE_URL}/rest/v1/expense_categories?id=eq.${id}`, {
        method: 'PATCH',
        headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: isActive }),
      });
      loadCategories();
    } catch (err) {
      showToast('Lỗi: ' + (err as Error).message, 'error');
    }
  }

  function showToast(message: string, type: 'success' | 'error' = 'success') {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  }

  return (
    <div className="container">
      <div className="app-shell">
        <Navigation />

        <div className="page-head">
          <div>
            <h1>Danh mục chi phí</h1>
            <p>Quản lý nhóm chi phí dùng trong hệ thống.</p>
          </div>
        </div>

        <div className="card">
          <div className="section-head">
            <div className="section-intro">
              <h2>Thêm hoặc chỉnh sửa nhóm chi phí</h2>
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label>Mã nhóm</label>
              <input type="text" name="code" value={formData.code} onChange={handleChange} placeholder="VD: CP01" />
            </div>
            <div className="form-group">
              <label>Tên nhóm</label>
              <input type="text" name="name" value={formData.name} onChange={handleChange} placeholder="VD: Vải chính" />
            </div>
            <div className="form-group">
              <label>Mô tả</label>
              <input type="text" name="description" value={formData.description} onChange={handleChange} placeholder="Mô tả nhóm..." />
            </div>
            <div className="form-group">
              <button className="btn btn-primary" onClick={saveCategory}>
                {editingId ? 'Cập nhật' : 'Lưu'}
              </button>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="section-head">
            <div className="section-intro">
              <h2>Toàn bộ nhóm chi phí</h2>
            </div>
          </div>
          {loading ? (
            <p>Đang tải...</p>
          ) : categories.length === 0 ? (
            <p>Không có dữ liệu</p>
          ) : (
            <table className="responsive-table categories-table">
              <thead>
                <tr>
                  <th>Mã</th>
                  <th>Tên nhóm</th>
                  <th>Mô tả</th>
                  <th>Thứ tự</th>
                  <th>Trạng thái</th>
                  <th>Hành động</th>
                </tr>
              </thead>
              <tbody>
                {categories.map(cat => (
                  <tr key={cat.id}>
                    <td data-label="Mã"><strong>{escapeHtml(cat.code)}</strong></td>
                    <td data-label="Tên nhóm">{escapeHtml(cat.name)}</td>
                    <td data-label="Mô tả">{escapeHtml(cat.description || '')}</td>
                    <td data-label="Thứ tự">{cat.sort_order}</td>
                    <td data-label="Trạng thái">
                      <span className={`badge ${cat.is_active ? 'active' : 'inactive'}`}>
                        {cat.is_active ? 'Hoạt động' : 'Tắt'}
                      </span>
                    </td>
                    <td data-label="Hành động">
                      <a href="javascript:void(0)" onClick={() => editCategory(cat)}>Sửa</a>
                      <a href="javascript:void(0)" className="delete" onClick={() => toggleCategory(cat.id, !cat.is_active)}>
                        {cat.is_active ? 'Ẩn' : 'Hiện'}
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {toast && <div className={`toast ${toast.type} show`}>{toast.message}</div>}
    </div>
  );
}
