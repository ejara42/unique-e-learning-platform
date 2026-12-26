import React from 'react';
import { cn } from '../../lib/utils';

export interface TableProps extends React.TableHTMLAttributes<HTMLTableElement> {
  wrapperClassName?: string;
}

export const Table: React.FC<TableProps> = ({
  children,
  className,
  wrapperClassName,
  ...props
}) => (
  <div
    className={cn(
      'w-full overflow-x-auto rounded-2xl border border-border bg-card shadow-xs',
      wrapperClassName
    )}
  >
    <table className={cn('w-full border-collapse text-sm', className)} {...props}>
      {children}
    </table>
  </div>
);

export const TableHeader: React.FC<React.HTMLAttributes<HTMLTableSectionElement>> = ({
  children,
  className,
  ...props
}) => (
  <thead
    className={cn(
      'border-b border-border bg-surface-subtle text-left text-[11px] font-bold uppercase tracking-wider text-muted-foreground',
      className
    )}
    {...props}
  >
    {children}
  </thead>
);

export const TableBody: React.FC<React.HTMLAttributes<HTMLTableSectionElement>> = ({
  children,
  className,
  ...props
}) => (
  <tbody className={cn('divide-y divide-border', className)} {...props}>
    {children}
  </tbody>
);

export const TableRow: React.FC<React.HTMLAttributes<HTMLTableRowElement>> = ({
  children,
  className,
  ...props
}) => (
  <tr
    className={cn(
      'transition-colors hover:bg-surface-subtle/65',
      className
    )}
    {...props}
  >
    {children}
  </tr>
);

export const TableHead: React.FC<React.ThHTMLAttributes<HTMLTableCellElement>> = ({
  children,
  className,
  ...props
}) => (
  <th className={cn('py-3 px-4 font-bold whitespace-nowrap', className)} {...props}>
    {children}
  </th>
);

export const TableCell: React.FC<React.TdHTMLAttributes<HTMLTableCellElement>> = ({
  children,
  className,
  ...props
}) => (
  <td className={cn('py-3.5 px-4 align-middle text-foreground', className)} {...props}>
    {children}
  </td>
);
