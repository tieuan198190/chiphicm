'use client';

import { useState, useEffect } from 'react';
import Navigation from '@/components/Navigation';
import { SUPABASE_URL, SUPABASE_KEY, fetchJson, escapeHtml } from '@/lib/supabase';
import { supabase } from '@/lib/supabase-client';

interface ExpenseFile {
  id: number;
  file_name: string;
  file_url: string;
  file_type: string | null;
  file_size: number;
  uploaded_at: string;
  expense_id?: number;
  expenses?: {
    item_name?: string | null;
    expense_date?: string | null;
    vendor_name?: string | null;
  } | null;
}

interface Filters {
  from: string;
  to: string;
  name: string;
}

export default function FilesPage() {
  const [files, setFiles] = useState<ExpenseFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState<Filters>({ from: '', to: '', name: '' });
  const [modalImg, setModalImg] = useState<string | null>(null);

  useEffect(() => {
    loadFiles();
  }, []);

  // Real-time subscription for files
  useEffect(() => {
    const channel = supabase
      .channel('files-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'expense_files' }, () => {
        loadFiles();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  async function loadFiles() {
    setLoading(true);
    try {
      const filterArr: string[] = [];
      if (filters.from) filterArr.push(`expenses.expense_date=gte.${filters.from}`);
      if (filters.to) filterArr.push(`expenses.expense_date=lte.${filters.to}`);
      if (filters.name) filterArr.push(`expenses.item_name=ilike.*${filters.name}*`);

      let filterStr = 'select=*,expenses:expense_id(item_name,expense_date,vendor_name)';
      if (filterArr.length) filterStr += '&' + filterArr.join('&');

      const data = await fetchJson(`${SUPABASE_URL}/rest/v1/expense_files?${filterStr}&order=uploaded_at.desc`);
      setFiles(data);
    } catch (err) {
      console.error('Failed to load files:', err);
    } finally {
      setLoading(false);
    }
  }

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    setFilters(prev => ({ ...prev, [e.target.name]: e.target.value }));
  }

  function clearFilters() {
    setFilters({ from: '', to: '', name: '' });
  }

  function showModal(url: string) {
    setModalImg(url);
  }

  function closeModal() {
    setModalImg(null);
  }

  async function deleteFile(id: number) {
    if (!confirm('Xóa file này?')) return;
    try {
      await fetch(`${SUPABASE_URL}/rest/v1/expense_files?id=eq.${id}`, {
        method: 'DELETE',
        headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
      });
      loadFiles();
    } catch (err) {
      console.error('Failed to delete file:', err);
    }
  }

  function formatDate(dateStr: string | null | undefined) {
    if (!dateStr) return '';
    return new Date(dateStr).toLocaleDateString('vi-VN');
  }

  return (
    <div className="container">
      <div className="app-shell">
        <Navigation />

        <div className="page-head">
          <div>
            <h1>File hóa đơn</h1>
            <p>Danh sách file đính kèm theo khoản chi.</p>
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
              <input type="date" name="from" value={filters.from} onChange={handleChange} />
            </div>
            <div className="filter-group">
              <label>Đến ngày</label>
              <input type="date" name="to" value={filters.to} onChange={handleChange} />
            </div>
            <div className="filter-group">
              <label>Tên khoản chi</label>
              <input type="text" name="name" value={filters.name} onChange={handleChange} placeholder="Tìm..." />
            </div>
            <button className="btn btn-primary" onClick={loadFiles}>Lọc</button>
            <button className="btn btn-secondary" onClick={clearFilters}>Xóa</button>
          </div>
        </div>

        {loading ? (
          <div className="empty">Đang tải...</div>
        ) : files.length === 0 ? (
          <div className="empty">Không có file nào</div>
        ) : (
          <div className="file-grid">
            {files.map(f => {
              const isImage = f.file_type && f.file_type.startsWith('image');
              const exp = f.expenses || {};
              return (
                <div key={f.id} className="file-card">
                  <div
                    className={`file-preview ${isImage ? '' : 'pdf-icon'}`}
                    onClick={() => isImage ? showModal(f.file_url) : window.open(f.file_url, '_blank')}
                  >
                    {isImage ? (
                      <img src={f.file_url} alt={f.file_name} loading="lazy" />
                    ) : (
                      '📄'
                    )}
                  </div>
                  <div className="file-info">
                    <div className="name">{escapeHtml(f.file_name)}</div>
                    <div className="meta">
                      {formatDate(exp.expense_date)} • {(f.file_size / 1024).toFixed(1)} KB
                    </div>
                    <div className="expense">{exp.item_name || 'N/A'}</div>
                    <div className="expense" style={{ color: '#888' }}>{exp.vendor_name || ''}</div>
                    <div className="actions">
                      <a href={f.file_url} target="_blank" rel="noopener noreferrer">Xem</a>
                      <a href="javascript:void(0)" className="delete" onClick={() => deleteFile(f.id)}>Xóa</a>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {modalImg && (
        <div className="modal show" onClick={closeModal}>
          <button className="modal-close" style={{ position: 'absolute', top: 20, right: 20 }} onClick={closeModal}>×</button>
          <img src={modalImg} alt="" onClick={e => e.stopPropagation()} />
        </div>
      )}
    </div>
  );
}
