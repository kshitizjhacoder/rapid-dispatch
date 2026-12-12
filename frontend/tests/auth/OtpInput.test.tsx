import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { OtpInput } from '@/components/auth/OtpInput';

function Harness() {
  const [value, setValue] = useState('');
  return (
    <>
      <OtpInput value={value} onChange={setValue} />
      <output data-testid="value">{value}</output>
    </>
  );
}

describe('OtpInput', () => {
  it('moves to the next box while typing and ignores letters', async () => {
    render(<Harness />);
    await userEvent.click(screen.getByLabelText('Digit 1'));
    await userEvent.keyboard('12a3');
    expect(screen.getByTestId('value')).toHaveTextContent('123');
    expect(screen.getByLabelText('Digit 4')).toHaveFocus();
  });

  it('fills every box from a pasted code', async () => {
    render(<Harness />);
    await userEvent.click(screen.getByLabelText('Digit 1'));
    await userEvent.paste('Your code: 391 118');
    expect(screen.getByTestId('value')).toHaveTextContent('391118');
  });

  it('backspace on an empty box clears the previous one', async () => {
    render(<Harness />);
    await userEvent.click(screen.getByLabelText('Digit 1'));
    await userEvent.keyboard('12');
    await userEvent.keyboard('{Backspace}');
    expect(screen.getByTestId('value')).toHaveTextContent('1');
    expect(screen.getByLabelText('Digit 2')).toHaveFocus();
  });
});
