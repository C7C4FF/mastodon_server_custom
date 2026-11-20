import { IntlProvider } from 'react-intl';

import { fromJS } from 'immutable';

import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { FocusTargetProvider } from '@/mastodon/components/navigation_focus_target';
import { Router } from '@/mastodon/components/router';
import type { RootState } from '@/mastodon/store';
import { useAppSelector } from '@/mastodon/store';

import { ScheduleSummary } from './schedule_button';
import { ScheduleModal } from './schedule_modal';
import { ScheduledStatusesModal } from './scheduled_statuses_modal';

const { dispatch, get, remove } = vi.hoisted(() => ({
  dispatch: vi.fn(),
  get: vi.fn(),
  remove: vi.fn(),
}));
vi.mock('@/mastodon/store', () => ({
  useAppSelector: vi.fn(),
  useAppDispatch: () => dispatch,
}));
vi.mock('@/mastodon/api', () => ({ default: () => ({ get, delete: remove }) }));

const renderModal = (element: React.ReactNode) =>
  render(
    <Router>
      <FocusTargetProvider>
        <IntlProvider locale='en'>{element}</IntlProvider>
      </FocusTargetProvider>
    </Router>,
  );

describe('scheduled compose controls', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useAppSelector).mockImplementation(
      (selector: (state: RootState) => unknown) =>
        selector({
          compose: fromJS({ scheduled_at: null, account_id: '2' }),
        } as unknown as RootState),
    );
  });

  it('only sets the draft time when confirmed, without submitting the post', () => {
    const onClose = vi.fn();
    renderModal(<ScheduleModal onClose={onClose} />);
    expect(dispatch).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Set time' }));

    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(dispatch).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'compose/schedule_change' }),
    );
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps an invalid time open and does not update the draft', () => {
    const onClose = vi.fn();
    renderModal(<ScheduleModal onClose={onClose} />);
    fireEvent.change(screen.getByLabelText(/Posting time/), {
      target: { value: '2000-01-01T09:00' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Set time' }));

    expect(
      screen.getByText('Choose a time more than 5 minutes from now.'),
    ).toBeTruthy();
    expect(dispatch).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('removes only the draft time from the summary', () => {
    vi.mocked(useAppSelector).mockImplementation(
      (selector: (state: RootState) => unknown) =>
        selector({
          compose: fromJS({ scheduled_at: '2026-11-21T00:00:00Z' }),
        } as unknown as RootState),
    );
    renderModal(<ScheduleSummary />);
    fireEvent.click(screen.getByRole('button', { name: 'Remove time' }));
    expect(dispatch).toHaveBeenCalledWith({
      type: 'compose/schedule_change',
      payload: null,
    });
  });

  it('lists the selected account reservations and cancels only after confirmation', async () => {
    get.mockResolvedValue({
      data: [
        {
          id: '123',
          scheduled_at: '2026-11-21T00:00:00Z',
          params: { text: 'Later' },
          media_attachments: [],
        },
      ],
    });
    remove.mockResolvedValue({});
    renderModal(<ScheduledStatusesModal accountId='2' onClose={vi.fn()} />);
    await screen.findByText('Later');
    expect(get.mock.calls[0]?.[1]).toMatchObject({
      params: { account_id: '2' },
    });

    fireEvent.click(
      screen.getByRole('button', { name: 'Cancel scheduled post' }),
    );
    expect(remove).not.toHaveBeenCalled();
    const confirmation = dispatch.mock.calls.at(-1)?.[0] as {
      payload: { modalProps: { onConfirm: () => Promise<void> } };
    };
    await confirmation.payload.modalProps.onConfirm();

    await waitFor(() => {
      expect(screen.queryByText('Later')).toBeNull();
    });
    expect(remove).toHaveBeenCalledWith('/api/v1/scheduled_statuses/123', {
      params: { account_id: '2' },
    });
  });
});
