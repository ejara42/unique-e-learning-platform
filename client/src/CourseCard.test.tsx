import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { CourseCard } from './components/catalog/CourseCard';
import { ICourse } from './types';

describe('CourseCard Component (Premium Marketplace Redesign)', () => {
  const sampleCourse: ICourse = {
    id: 'course-card-1',
    title: 'Applied Distributed Systems',
    slug: 'applied-distributed-systems',
    tagline: 'Design resilient cloud services with consensus and replication.',
    description: 'Comprehensive systems course.',
    category: 'Computer Science',
    level: 'Advanced',
    language: 'en',
    durationHours: 14,
    instructorId: 'inst-1',
    instructorName: 'Dr. Dawit Alemu',
    thumbnailUrl: '',
    visibility: 'PUBLIC',
    price: 49,
    priceMinor: 4900,
    currency: 'USD',
    currencyMinorUnit: 2,
    rating: 4.8,
    ratingCount: 32,
    enrolledCount: 150,
    isPublished: true,
    learningOutcomes: [],
    modules: [
      { id: 'm1', title: 'Replication', order: 1, lessons: [] },
      { id: 'm2', title: 'Consensus', order: 2, lessons: [] },
    ],
    createdAt: '2027-01-01T00:00:00.000Z',
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders genuine rating, duration, modules, language, price, and wishlist state', () => {
    const onToggleWishlist = vi.fn();
    const onOpen = vi.fn();
    const onPreview = vi.fn();

    render(
      <CourseCard
        course={sampleCourse}
        index={0}
        shouldReduceMotion
        isWishlisted={false}
        onToggleWishlist={onToggleWishlist}
        onOpen={onOpen}
        onPreview={onPreview}
      />
    );

    expect(screen.getByText('Applied Distributed Systems')).toBeInTheDocument();
    expect(screen.getByText('Dr. Dawit Alemu')).toBeInTheDocument();
    expect(screen.getByText('EN')).toBeInTheDocument();
    expect(screen.getByText('14h')).toBeInTheDocument();
    expect(screen.getByText('2 modules')).toBeInTheDocument();
    expect(screen.getByText('4.8')).toBeInTheDocument();
    expect(screen.getByText('(32)')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Add Applied Distributed Systems to wishlist/i }));
    expect(onToggleWishlist).toHaveBeenCalledWith('course-card-1');
    expect(onOpen).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Quick preview syllabus/i }));
    expect(onPreview).toHaveBeenCalledWith(sampleCourse);
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('hides fake ratings and duration when backend values are zero', () => {
    render(
      <CourseCard
        course={{
          ...sampleCourse,
          rating: 0,
          ratingCount: 0,
          durationHours: 0,
          enrolledCount: 0,
          modules: [],
          price: 0,
          priceMinor: 0,
        }}
        index={0}
        shouldReduceMotion
        isWishlisted
        onToggleWishlist={vi.fn()}
        onOpen={vi.fn()}
        onPreview={vi.fn()}
      />
    );

    expect(screen.getByText('Free')).toBeInTheDocument();
    expect(screen.queryByText('12h')).not.toBeInTheDocument();
    expect(screen.queryByText('(0)')).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Remove Applied Distributed Systems from wishlist/i })
    ).toHaveAttribute('aria-pressed', 'true');
  });
});
