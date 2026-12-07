import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route, Link, useNavigate } from 'react-router-dom';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { ScrollToTop } from './ScrollToTop';

const NavigationHarness: React.FC = () => {
  const navigate = useNavigate();
  return (
    <div>
      <nav>
        <Link to="/">Home</Link>
        <Link to="/institution/register">Institutions</Link>
        <Link to="/verify-certificate">Verify</Link>
        <Link to="/courses/course-1">Course 1</Link>
        <Link to="/courses/course-2">Course 2</Link>
        <Link to="/#course-catalog">Catalog Anchor</Link>
        <button type="button" onClick={() => navigate(-1)}>
          Browser Back
        </button>
        <button type="button" onClick={() => navigate(1)}>
          Browser Forward
        </button>
      </nav>
      <Routes>
        <Route
          path="/"
          element={
            <div>
              <h1>Home Page</h1>
              <section id="course-catalog">Course Catalog Anchor Target</section>
            </div>
          }
        />
        <Route path="/institution/register" element={<h1>Institution Registration</h1>} />
        <Route path="/verify-certificate" element={<h1>Certificate Verification</h1>} />
        <Route path="/courses/:id" element={<h1>Course Detail</h1>} />
      </Routes>
    </div>
  );
};

describe('ScrollToTop global router integration', () => {
  let scrollToSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    scrollToSpy = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  });

  it('resets window scroll to top on initial load and forward route transitions', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <ScrollToTop />
        <NavigationHarness />
      </MemoryRouter>
    );

    expect(scrollToSpy).toHaveBeenCalledWith({ top: 0, left: 0, behavior: 'instant' });
    scrollToSpy.mockClear();

    fireEvent.click(screen.getByRole('link', { name: 'Institutions' }));
    expect(screen.getByRole('heading', { name: 'Institution Registration' })).toBeInTheDocument();
    expect(scrollToSpy).toHaveBeenCalledWith({ top: 0, left: 0, behavior: 'instant' });

    scrollToSpy.mockClear();
    fireEvent.click(screen.getByRole('link', { name: 'Verify' }));
    expect(screen.getByRole('heading', { name: 'Certificate Verification' })).toBeInTheDocument();
    expect(scrollToSpy).toHaveBeenCalledWith({ top: 0, left: 0, behavior: 'instant' });
  });

  it('resets scroll when navigating between dynamic parameterized routes', () => {
    render(
      <MemoryRouter initialEntries={['/courses/course-1']}>
        <ScrollToTop />
        <NavigationHarness />
      </MemoryRouter>
    );

    scrollToSpy.mockClear();
    fireEvent.click(screen.getByRole('link', { name: 'Course 2' }));
    expect(scrollToSpy).toHaveBeenCalledWith({ top: 0, left: 0, behavior: 'instant' });
  });

  it('scrolls to anchor target instead of top when location hash is present', () => {
    const scrollIntoViewMock = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoViewMock;

    render(
      <MemoryRouter initialEntries={['/']}>
        <ScrollToTop />
        <NavigationHarness />
      </MemoryRouter>
    );

    scrollToSpy.mockClear();
    fireEvent.click(screen.getByRole('link', { name: 'Catalog Anchor' }));

    expect(scrollIntoViewMock).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
    expect(scrollToSpy).not.toHaveBeenCalled();
  });

  it('preserves browser Back and Forward (POP) scroll restoration instead of forcing top', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <ScrollToTop />
        <NavigationHarness />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('link', { name: 'Institutions' }));
    expect(screen.getByRole('heading', { name: 'Institution Registration' })).toBeInTheDocument();

    scrollToSpy.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Browser Back' }));
    expect(screen.getByRole('heading', { name: 'Home Page' })).toBeInTheDocument();
    expect(scrollToSpy).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Browser Forward' }));
    expect(screen.getByRole('heading', { name: 'Institution Registration' })).toBeInTheDocument();
    expect(scrollToSpy).not.toHaveBeenCalled();
  });
});
