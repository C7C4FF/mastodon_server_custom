import { Children } from 'react';

import { fromJS } from 'immutable';

import { vi } from 'vitest';

import { LoadingIndicator } from 'mastodon/components/loading_indicator';

import { Status } from '../index';
import { DirectReplyComposer } from '../components/direct_reply_composer';

describe('direct conversation refresh', () => {
  const createView = status => new Status({
    status,
    isLoading: true,
    ancestorsIds: [],
    descendantsIds: [],
    directMessageIds: [],
    directMessageDates: {},
    directParticipants: [],
    intl: { formatMessage: message => message.defaultMessage },
  });

  it('keeps the composer mounted while refreshing an existing conversation', () => {
    const view = createView(fromJS({
      id: 'status-1',
      visibility: 'direct',
      account: { id: '2', acct: 'friend', username: 'friend', display_name: 'Friend' },
      media_attachments: [],
    }));
    view.renderChildren = vi.fn(() => null);

    const children = Children.toArray(view.render().props.children);
    expect(children.some(child => child.type === DirectReplyComposer)).toBe(true);
    expect(children.some(child => child.type === LoadingIndicator)).toBe(false);
  });

  it('shows loading when the conversation has not loaded yet', () => {
    expect(createView(null).render().props.children.type).toBe(LoadingIndicator);
  });
});
