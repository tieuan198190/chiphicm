'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';

const navLinks = [
  { href: '/', label: 'Dashboard' },
  { href: '/expense-form', label: 'Nhập chi phí' },
  { href: '/expenses', label: 'Danh sách' },
  { href: '/attendance', label: 'Chấm công' },
];

export default function Navigation() {
  const pathname = usePathname();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const currentLink = navLinks.find((link) => pathname === link.href);

  return (
    <div className={`topbar ${isMenuOpen ? 'menu-open' : ''}`}>
      <div className="brand">
        <div className="brand-mark">CM</div>
        <div className="brand-copy">
          <strong>CM Fashion Finance</strong>
          <span>Expense control system</span>
        </div>
      </div>
      <button
        type="button"
        className="menu-toggle"
        aria-expanded={isMenuOpen}
        aria-controls="primary-navigation"
        onClick={() => setIsMenuOpen((open) => !open)}
      >
        <span>{currentLink?.label || 'Menu'}</span>
        <span className="menu-toggle-icon" aria-hidden="true"></span>
      </button>
      <nav id="primary-navigation" className="nav">
        {navLinks.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className={pathname === link.href ? 'active' : ''}
            onClick={() => setIsMenuOpen(false)}
          >
            {link.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
