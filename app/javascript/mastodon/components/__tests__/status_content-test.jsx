import { IntlProvider } from 'react-intl';

import { fromJS } from 'immutable';

import { fireEvent, render, screen } from '@testing-library/react';

import { StatusContent } from '../status_content';

vi.mock('mastodon/components/poll', () => ({ Poll: () => null }));
vi.mock('../emoji/html', () => ({ EmojiHTML: () => <div className='status__content__text'>Long post</div> }));

const renderContent = (collapsed = true, expandLongPosts = false) => {
  const onCollapsedToggle = vi.fn();
  const content = (expanded) => (
    <IntlProvider locale='en'>
      <StatusContent
        status={fromJS({ collapsed, visibility: 'public', spoiler_text: '', contentHtml: '<p>Long post</p>' })}
        collapsible
        expandLongPosts={expanded}
        onClick={vi.fn()}
        onCollapsedToggle={onCollapsedToggle}
        intl={{ locale: 'en' }}
        identity={{ signedIn: false }}
        match={{}}
        location={{}}
        history={{}}
      />
    </IntlProvider>
  );
  const result = render(content(expandLongPosts));
  return { ...result, onCollapsedToggle, setPreference: (expanded) => result.rerender(content(expanded)) };
};

describe('long post preference', () => {
  it('keeps Read more and Show less available by default', () => {
    const { container, onCollapsedToggle } = renderContent();
    expect(container.querySelector('.status__content--collapsed')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Read more/ }));
    expect(onCollapsedToggle).toHaveBeenCalledWith(false);
    expect(screen.getByRole('button', { name: /Show less/ })).toBeTruthy();
  });

  it('ignores existing collapsed state and hides both buttons when enabled', () => {
    const { container } = renderContent(true, true);
    expect(container.querySelector('.status__content--collapsed')).toBeNull();
    expect(screen.queryByRole('button', { name: /Read more|Show less/ })).toBeNull();
  });

  it('immediately expands and restores already loaded collapsed posts', () => {
    const { container, setPreference } = renderContent();
    setPreference(true);
    expect(container.querySelector('.status__content--collapsed')).toBeNull();
    expect(screen.queryByRole('button', { name: /Read more/ })).toBeNull();
    setPreference(false);
    expect(container.querySelector('.status__content--collapsed')).not.toBeNull();
  });

  it('measures posts loaded while expanded when the preference is switched off', () => {
    const height = vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(500);
    try {
      const { onCollapsedToggle, setPreference } = renderContent(null, true);
      expect(onCollapsedToggle).not.toHaveBeenCalled();
      setPreference(false);
      expect(onCollapsedToggle).toHaveBeenCalledWith(true);
    } finally {
      height.mockRestore();
    }
  });

  it('does not automatically collapse newly loaded long posts when enabled', () => {
    const height = vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(500);
    try {
      const { onCollapsedToggle } = renderContent(null, true);
      expect(onCollapsedToggle).not.toHaveBeenCalled();
    } finally {
      height.mockRestore();
    }
  });
});
