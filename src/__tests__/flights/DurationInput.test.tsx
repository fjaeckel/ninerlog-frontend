import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { DurationInput } from '@/components/flights/DurationInput';
import type { DecimalSeparator, TimeDisplayFormat } from '@/lib/duration';

afterEach(cleanup);

function Controlled({ entryFormat, separator = 'dot', initial, onChange, onEmpty }: {
  entryFormat?: TimeDisplayFormat; separator?: DecimalSeparator; initial?: number;
  onChange: (minutes: number) => void; onEmpty?: () => void;
}) {
  const [value, setValue] = useState<number | undefined>(initial);
  return (
    <DurationInput id="duration" value={value} entryFormat={entryFormat} decimalSeparator={separator}
      onChange={(minutes) => { setValue(minutes); onChange(minutes); }}
      onEmpty={onEmpty ? () => { setValue(undefined); onEmpty(); } : undefined} />
  );
}

const input = () => screen.getByRole('textbox', { hidden: true }) as HTMLInputElement;
const type = (value: string) => fireEvent.change(document.getElementById('duration')!, { target: { value } });

describe('legacy input (no entry format)', () => {
  it('reads h:mm, decimal hours and minutes on blur', () => {
    const onChange = vi.fn();
    render(<DurationInput id="duration" value={0} onChange={onChange} />);
    fireEvent.focus(input()); type('1:30'); fireEvent.blur(input());
    expect(onChange).toHaveBeenLastCalledWith(90);
    fireEvent.focus(input()); type('1.5'); fireEvent.blur(input());
    expect(onChange).toHaveBeenLastCalledWith(90);
  });

  it('reverts unparseable text without a change', () => {
    const onChange = vi.fn();
    render(<DurationInput id="duration" value={45} displayFormat="hm" onChange={onChange} />);
    fireEvent.focus(input()); type('abc'); fireEvent.blur(input());
    expect(onChange).not.toHaveBeenCalled();
    expect(input()).toHaveValue('0h 45m');
  });

  it('reports zero for an emptied field', () => {
    const onChange = vi.fn();
    render(<DurationInput id="duration" value={45} onChange={onChange} />);
    fireEvent.focus(input()); type(''); fireEvent.blur(input());
    expect(onChange).toHaveBeenCalledWith(0);
  });
});

describe('decimal entry', () => {
  it('reads dot and comma decimal hours as minutes', () => {
    const onChange = vi.fn();
    render(<Controlled entryFormat="decimal" separator="comma" onChange={onChange} />);
    fireEvent.focus(input()); type('1,5');
    expect(onChange).toHaveBeenLastCalledWith(90);
    type('.4');
    expect(onChange).toHaveBeenLastCalledWith(24);
  });

  it('shows the value with the preferred separator', () => {
    render(<Controlled entryFormat="decimal" separator="comma" initial={90} onChange={vi.fn()} />);
    expect(input()).toHaveValue('1,5');
  });

  it('uses a translated placeholder that follows the separator', () => {
    const { unmount } = render(<Controlled entryFormat="decimal" separator="comma" onChange={vi.fn()} />);
    expect(input()).toHaveAttribute('placeholder', 'e.g. 1,5');
    unmount();
    render(<Controlled entryFormat="decimal" separator="dot" onChange={vi.fn()} />);
    expect(input()).toHaveAttribute('placeholder', 'e.g. 1.5');
  });

  it('flags text that is not decimal hours with one translated message', () => {
    const onChange = vi.fn();
    render(<Controlled entryFormat="decimal" onChange={onChange} />);
    fireEvent.focus(input()); type('abc');
    expect(onChange).toHaveBeenLastCalledWith(Number.NaN);
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(screen.getByRole('alert')).toHaveTextContent('Enter decimal hours, for example 1.5 or .5.');
    expect(input()).toHaveAttribute('aria-invalid', 'true');
    fireEvent.blur(input());
    expect(input()).toHaveValue('abc');
  });

  it('an emptied field calls onEmpty', () => {
    const onEmpty = vi.fn();
    render(<Controlled entryFormat="decimal" initial={90} onChange={vi.fn()} onEmpty={onEmpty} />);
    fireEvent.focus(input()); type('');
    expect(onEmpty).toHaveBeenCalledOnce();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('minute entry', () => {
  const minutes = () => document.getElementById('duration') as HTMLInputElement;

  it('reads whole minutes', () => {
    const onChange = vi.fn();
    render(<Controlled entryFormat="hm" onChange={onChange} />);
    type('90');
    expect(onChange).toHaveBeenLastCalledWith(90);
    expect(minutes().type).toBe('number');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('flags a fractional value with one translated message', () => {
    render(<Controlled entryFormat="hm" onChange={vi.fn()} />);
    type('1.5');
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(screen.getByRole('alert')).toHaveTextContent('Enter whole minutes, for example 90.');
    expect(minutes()).toHaveAttribute('aria-invalid', 'true');
  });

  it('an emptied field calls onEmpty', () => {
    const onEmpty = vi.fn();
    render(<Controlled entryFormat="hm" initial={90} onChange={vi.fn()} onEmpty={onEmpty} />);
    type('');
    expect(onEmpty).toHaveBeenCalledOnce();
  });
});
