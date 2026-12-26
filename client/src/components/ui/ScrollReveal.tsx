import React from 'react';
import { motion } from 'framer-motion';
import { cn } from '../../lib/utils';
import { useSafeReducedMotion } from '../../lib/motion';

const EDUSPHERE_EASE = [0.22, 1, 0.36, 1] as const;

export type RevealDirection = 'up' | 'left' | 'right' | 'alternate';

const supportsIntersectionObserver = () =>
  typeof window !== 'undefined' && typeof window.IntersectionObserver !== 'undefined';

function getInitialOffset(direction: RevealDirection, index: number, distance: number, yOffset: number) {
  const effectiveDirection =
    direction === 'alternate' ? (index % 2 === 0 ? 'left' : 'right') : direction;

  switch (effectiveDirection) {
    case 'left':
      return { x: -distance, y: 8 };
    case 'right':
      return { x: distance, y: 8 };
    case 'up':
    default:
      return { x: 0, y: yOffset };
  }
}

export interface ScrollRevealProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  duration?: number;
  yOffset?: number;
  direction?: RevealDirection;
  index?: number;
  distance?: number;
  once?: boolean;
}

/**
 * Bidirectional viewport scroll reveal (re-triggers smoothly when scrolling down or up)
 * with reduced-motion and non-IntersectionObserver safety fallbacks.
 */
export const ScrollReveal: React.FC<ScrollRevealProps> = ({
  children,
  className,
  delay = 0,
  duration = 1.25,
  yOffset = 18,
  direction = 'up',
  index = 0,
  distance = 40,
  once = false,
}) => {
  const shouldReduceMotion = useSafeReducedMotion();
  const canAnimate = !shouldReduceMotion && supportsIntersectionObserver();

  if (!canAnimate) {
    return <div className={className}>{children}</div>;
  }

  const offset = getInitialOffset(direction, index, distance, yOffset);

  return (
    <motion.div
      initial={{ opacity: 0, x: offset.x, y: offset.y }}
      whileInView={{ opacity: 1, x: 0, y: 0 }}
      viewport={{ once, amount: 0.03 }}
      transition={{ duration, delay, ease: EDUSPHERE_EASE }}
      className={cn(className)}
    >
      {children}
    </motion.div>
  );
};

export interface DirectionalRevealProps {
  children: React.ReactNode;
  className?: string;
  direction?: RevealDirection;
  index?: number;
  distance?: number;
  delay?: number;
  duration?: number;
  once?: boolean;
}

/**
 * Directional card / visual panel reveal (1.35s, 40px horizontal slide)
 * active on both downward and upward scroll passes.
 */
export const DirectionalReveal: React.FC<DirectionalRevealProps> = ({
  children,
  className,
  direction = 'alternate',
  index = 0,
  distance = 40,
  delay = 0,
  duration = 1.35,
  once = false,
}) => {
  return (
    <ScrollReveal
      direction={direction}
      index={index}
      distance={distance}
      delay={delay}
      duration={duration}
      once={once}
      className={className}
    >
      {children}
    </ScrollReveal>
  );
};

export interface TextRevealProps {
  text?: string;
  children?: React.ReactNode;
  as?: 'h1' | 'h2' | 'h3' | 'h4' | 'p' | 'div' | 'span';
  className?: string;
  delay?: number;
  duration?: number;
  yOffset?: number;
  mode?: 'block' | 'words';
  wordStagger?: number;
  inView?: boolean;
  once?: boolean;
}

/**
 * Gradual editorial text reveal for headings, titles, subheadings, and descriptions.
 */
export const TextReveal: React.FC<TextRevealProps> = ({
  text,
  children,
  as = 'div',
  className,
  delay = 0,
  duration = 1.15,
  yOffset = 14,
  mode = 'block',
  wordStagger = 0.065,
  inView = true,
  once = false,
}) => {
  const shouldReduceMotion = useSafeReducedMotion();
  const canAnimate = !shouldReduceMotion && (!inView || supportsIntersectionObserver());

  const Tag = as;

  if (!canAnimate) {
    return <Tag className={className}>{text ?? children}</Tag>;
  }

  if (mode === 'words' && text) {
    const words = text.trim().split(/\s+/);
    const MotionTag = motion[as] as React.ComponentType<any>;
    return (
      <MotionTag
        className={cn('inline-block', className)}
        initial="hidden"
        {...(inView
          ? { whileInView: 'visible', viewport: { once, amount: 0.1 } }
          : { animate: 'visible' })}
        variants={{
          hidden: {},
          visible: {
            transition: {
              delayChildren: delay,
              staggerChildren: wordStagger,
            },
          },
        }}
      >
        {words.map((word, idx) => (
          <React.Fragment key={`${word}-${idx}`}>
            <motion.span
              className="inline-block will-change-transform"
              variants={{
                hidden: { opacity: 0, y: yOffset },
                visible: {
                  opacity: 1,
                  y: 0,
                  transition: { duration: Math.max(0.95, duration * 0.9), ease: EDUSPHERE_EASE },
                },
              }}
            >
              {word}
            </motion.span>
            {idx < words.length - 1 ? ' ' : null}
          </React.Fragment>
        ))}
      </MotionTag>
    );
  }

  const MotionTag = motion[as] as React.ComponentType<any>;
  return (
    <MotionTag
      initial={{ opacity: 0, y: yOffset }}
      {...(inView
        ? { whileInView: { opacity: 1, y: 0 }, viewport: { once, amount: 0.08 } }
        : { animate: { opacity: 1, y: 0 } })}
      transition={{ duration, delay, ease: EDUSPHERE_EASE }}
      className={cn(className)}
    >
      {text ?? children}
    </MotionTag>
  );
};

export interface StaggerRevealProps {
  children: React.ReactNode;
  className?: string;
  staggerDelay?: number;
  delayChildren?: number;
  once?: boolean;
}

export const StaggerReveal: React.FC<StaggerRevealProps> = ({
  children,
  className,
}) => {
  return <div className={cn('overflow-x-clip', className)}>{children}</div>;
};

export interface StaggerItemProps {
  children: React.ReactNode;
  className?: string;
  duration?: number;
  direction?: RevealDirection;
  index?: number;
  distance?: number;
  delayStep?: number;
  once?: boolean;
}

export const StaggerItem: React.FC<StaggerItemProps> = ({
  children,
  className,
  duration = 1.35,
  direction,
  index,
  distance = 40,
  delayStep = 0.14,
  once = false,
}) => {
  const shouldReduceMotion = useSafeReducedMotion();
  const canAnimate = !shouldReduceMotion && supportsIntersectionObserver();

  if (!canAnimate) {
    return <div className={className}>{children}</div>;
  }

  const effectiveDirection: RevealDirection =
    direction ?? (typeof index === 'number' ? 'alternate' : 'up');
  const itemIdx = typeof index === 'number' ? index : 0;
  const offset = getInitialOffset(effectiveDirection, itemIdx, distance, 18);
  const staggerDelay = (itemIdx % 4) * delayStep;

  return (
    <motion.div
      initial={{ opacity: 0, x: offset.x, y: offset.y }}
      whileInView={{ opacity: 1, x: 0, y: 0 }}
      viewport={{ once, amount: 0.05 }}
      transition={{ duration, delay: staggerDelay, ease: EDUSPHERE_EASE }}
      className={cn(className)}
    >
      {children}
    </motion.div>
  );
};

export interface FloatSlotProps {
  children: React.ReactNode;
  duration?: string;
  delay?: string;
  className?: string;
}

/**
 * Applies a subtle continuous 7px vertical float without interfering with
 * outer Framer Motion scroll transforms or card hover elevation.
 */
export const FloatSlot: React.FC<FloatSlotProps> = ({
  children,
  duration = '5.6s',
  delay = '0s',
  className,
}) => {
  const shouldReduceMotion = useSafeReducedMotion();

  if (shouldReduceMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <div
      className={cn('animate-float-gentle', className)}
      style={
        {
          '--float-duration': duration,
          '--float-delay': delay,
        } as React.CSSProperties
      }
    >
      {children}
    </div>
  );
};
