export const SUPABASE_URL = 'https://gjwsuwyiwsksgxdrmzrk.supabase.co';
export const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imdqd3N1d3lpd3Nrc2d4ZHJtenJrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njg4OTI2MTMsImV4cCI6MjA4NDQ2ODYxM30.7mlIvu3ENe96m_VP815GJslB9s-bZzcTIoF-2CrXaY0';

export async function fetchJson(url: string) {
  const res = await fetch(url, {
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` }
  });
  if (!res.ok) {
    const message = await res.text();
    throw new Error(`Supabase error ${res.status}: ${message}`);
  }
  return res.json();
}

export function formatLocalDate(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getStatusLabel(status: string | null | undefined) {
  return ({
    paid: 'Đã thanh toán',
    unpaid: 'Chưa thanh toán',
    partial: 'Thanh toán một phần'
  })[status || ''] || status || '-';
}

export function formatMoney(value: number | string | null | undefined) {
  return (Number(value) || 0).toLocaleString('vi-VN') + ' đ';
}

export function escapeHtml(value: string | number | null | undefined): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
