'use client';

import { useEffect, useState, useRef } from 'react';
import { usePathname } from 'next/navigation';

export default function PageTransition({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [isAnimating, setIsAnimating] = useState(false);

  useEffect(() => {
    setIsAnimating(true);
    const timeout = setTimeout(() => setIsAnimating(false), 500);
    return () => clearTimeout(timeout);
  }, [pathname]);

  return (
    <div
      className={`page-transition ${isAnimating ? 'opacity-0' : 'opacity-100'}`}
      style={{
        animation: 'fade-in-up 0.5s ease-out forwards',
      }}
    >
      {children}
    </div>
  );
}

export function AnimatedSection({
  children,
  className = '',
  delay = 0,
  direction = 'up',
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  direction?: 'up' | 'down' | 'left' | 'right' | 'fade';
}) {
  const [isVisible, setIsVisible] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsVisible(true);
          observer.unobserve(entry.target);
        }
      },
      { threshold: 0.1 }
    );

    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  const animations: Record<string, string> = {
    up: 'translateY(30px)',
    down: 'translateY(-20px)',
    left: 'translateX(30px)',
    right: 'translateX(-30px)',
    fade: 'scale(0.95)',
  };

  return (
    <div
      ref={ref}
      className={className}
      style={{
        opacity: isVisible ? 1 : 0,
        transform: isVisible ? 'translate(0) scale(1)' : animations[direction],
        transition: `opacity 0.6s ease-out ${delay}ms, transform 0.6s ease-out ${delay}ms`,
      }}
    >
      {children}
    </div>
  );
}

export function AnimatedCard({
  children,
  className = '',
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  return (
    <AnimatedSection delay={delay} className={className}>
      <div className="hover-lift-glow">{children}</div>
    </AnimatedSection>
  );
}

export function SkeletonLoader({ className = '', variant = 'text' }: { className?: string; variant?: 'text' | 'circular' | 'rectangular' }) {
  const baseClass = 'skeleton';
  const variantClass = {
    text: 'h-4 rounded',
    circular: 'rounded-full',
    rectangular: 'rounded-lg',
  }[variant];

  return <div className={`${baseClass} ${variantClass} ${className}`} />;
}

export function StaggeredList({
  children,
  className = '',
  staggerDelay = 100,
}: {
  children: React.ReactNode;
  className?: string;
  staggerDelay?: number;
}) {
  const [visibleItems, setVisibleItems] = useState<Set<number>>(new Set());
  const containerRef = useRef<HTMLDivElement>(null);

  // Convert children to array
  const childrenArray = Array.isArray(children) ? children : [children];
  const count = childrenArray.length;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          childrenArray.forEach((_, i) => {
            setTimeout(() => {
              setVisibleItems(prev => new Set([...prev, i]));
            }, i * staggerDelay);
          });
          observer.unobserve(container);
        }
      },
      { threshold: 0.1 }
    );

    observer.observe(container);
    return () => observer.disconnect();
  }, [childrenArray, staggerDelay]);

  return (
    <div ref={containerRef} className={className}>
      {childrenArray.map((child, i) => (
        <div
          key={i}
          style={{
            opacity: visibleItems.has(i) ? 1 : 0,
            transform: visibleItems.has(i) ? 'translateY(0)' : 'translateY(20px)',
            transition: `opacity 0.4s ease-out, transform 0.4s ease-out`,
          }}
        >
          {child}
        </div>
      ))}
    </div>
  );
}
