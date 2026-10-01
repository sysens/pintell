import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { FunderMark, sourceLogoUrl } from './funder-mark';

/** Radix loads the logo through `new Image()`; its `src` setter is where the request starts. */
function watchImageRequests() {
  return vi.spyOn(HTMLImageElement.prototype, 'src', 'set');
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('FunderMark', () => {
  it('asks the API for the bank’s stored logo', () => {
    expect(sourceLogoUrl('adb')).toBe('http://localhost:4000/v1/sources/adb/logo');
    const requests = watchImageRequests();
    render(<FunderMark source="adb" />);
    expect(requests).toHaveBeenCalledWith('http://localhost:4000/v1/sources/adb/logo');
  });

  it('shows the abbreviation until a logo has loaded, hidden from assistive technology', () => {
    const { container } = render(<FunderMark source="ebrd" size="badge" />);
    expect(screen.getByText('EBRD').textContent).toBe('EBRD');
    expect(container.firstElementChild?.getAttribute('aria-hidden')).toBe('true');
  });

  it('marks a funder Pintell does not sync with its initials and asks for no logo', () => {
    const requests = watchImageRequests();
    render(<FunderMark source="other" funderName="United Nations Development Programme" />);
    expect(screen.getByText('UNDP')).toBeTruthy();
    expect(requests).not.toHaveBeenCalled();
  });

  it('falls back to a generic icon when the other funder has no name', () => {
    const requests = watchImageRequests();
    const { container } = render(<FunderMark source="other" />);
    expect(container.querySelector('svg')).not.toBeNull();
    expect(container.textContent).toBe('');
    expect(requests).not.toHaveBeenCalled();
  });
});
