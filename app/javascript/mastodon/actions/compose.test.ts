import { fromJS } from 'immutable';

const { request } = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock('mastodon/api', () => ({ default: () => ({ request }) }));

describe('scheduling a compose', () => {
  beforeEach(() => {
    request.mockReset();
  });

  it('sends the selected time and does not treat a reservation as a published status', async () => {
    const { submitCompose } = await import('./compose');
    const scheduledAt = new Date(Date.now() + 3_600_000).toISOString();
    const state = fromJS({
      compose: {
        id: null,
        text: 'Later',
        account_id: '2',
        scheduled_at: scheduledAt,
        media_attachments: [],
        idempotencyKey: 'key',
      },
    });
    request.mockResolvedValue({
      data: { id: '123', scheduled_at: scheduledAt, params: { text: 'Later' } },
    });
    const dispatch = vi.fn();
    const onSuccess = vi.fn();

    await submitCompose(onSuccess)(dispatch, () => state);

    expect(request.mock.calls[0]?.[0]).toMatchObject({
      data: { scheduled_at: scheduledAt, account_id: '2' },
    });
    expect(dispatch).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'compose/schedule_success' }),
    );
    expect(dispatch).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: 'COMPOSE_SUBMIT_SUCCESS' }),
    );
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it('does not submit an expired reservation or discard its contents', async () => {
    const { submitCompose } = await import('./compose');
    const state = fromJS({
      compose: {
        id: null,
        text: 'Later',
        scheduled_at: '2000-01-01T00:00:00Z',
        media_attachments: [],
      },
    });
    const dispatch = vi.fn();

    await submitCompose()(dispatch, () => state);

    expect(request).not.toHaveBeenCalled();
    expect(dispatch).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'alerts/show' }),
    );
    expect(dispatch).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: 'compose/schedule_success' }),
    );
  });
});
