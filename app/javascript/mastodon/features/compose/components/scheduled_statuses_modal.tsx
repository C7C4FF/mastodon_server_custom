import { useCallback, useEffect, useState } from 'react';

import { FormattedMessage, useIntl } from 'react-intl';

import { showAlertForError } from '@/mastodon/actions/alerts';
import { openModal } from '@/mastodon/actions/modal';
import api from '@/mastodon/api';
import { Button } from '@/mastodon/components/button';
import {
  ModalShell,
  ModalShellActions,
  ModalShellBody,
} from '@/mastodon/components/modal_shell';
import { NavigationFocusTarget } from '@/mastodon/components/navigation_focus_target';
import { useAppDispatch } from '@/mastodon/store';

import classes from './schedule.module.scss';

interface ScheduledStatus {
  id: string;
  scheduled_at: string;
  params: { text: string; spoiler_text?: string };
  media_attachments: { id: string }[];
}

export const ScheduledStatusesModal = ({
  accountId,
  onClose,
}: {
  accountId: string | null;
  onClose: () => void;
}) => {
  const intl = useIntl();
  const dispatch = useAppDispatch();
  const [posts, setPosts] = useState<ScheduledStatus[]>([]);
  const [loading, setLoading] = useState(false);
  const [more, setMore] = useState(true);
  const [error, setError] = useState(false);
  const [cancelling, setCancelling] = useState<string | null>(null);

  const load = useCallback(
    async (maxId?: string, signal?: AbortSignal) => {
      setLoading(true);
      setError(false);
      try {
        const { data } = await api().get<ScheduledStatus[]>(
          '/api/v1/scheduled_statuses',
          {
            params: { account_id: accountId, limit: 20, max_id: maxId },
            signal,
          },
        );
        setPosts((previous) => (maxId ? [...previous, ...data] : data));
        setMore(data.length === 20);
      } catch (err) {
        if (!signal?.aborted) {
          setError(true);
          dispatch(showAlertForError(err));
        }
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [accountId, dispatch],
  );

  useEffect(() => {
    const controller = new AbortController();
    void load(undefined, controller.signal);
    return () => {
      controller.abort();
    };
  }, [load]);

  const cancel = useCallback(
    async (id: string) => {
      setCancelling(id);
      try {
        await api().delete(`/api/v1/scheduled_statuses/${id}`, {
          params: { account_id: accountId },
        });
        setPosts((previous) => previous.filter((post) => post.id !== id));
      } catch (err) {
        dispatch(showAlertForError(err));
      } finally {
        setCancelling(null);
      }
    },
    [accountId, dispatch],
  );

  const handleLoad = useCallback(() => {
    void load(posts.at(-1)?.id);
  }, [load, posts]);
  const handleCancel = useCallback<React.MouseEventHandler<HTMLButtonElement>>(
    (event) => {
      const id = event.currentTarget.dataset.id;
      if (!id) return;
      dispatch(
        openModal({
          modalType: 'CONFIRM',
          modalProps: {
            title: intl.formatMessage({
              id: 'compose.schedule.cancel',
              defaultMessage: 'Cancel scheduled post',
            }),
            message: intl.formatMessage({
              id: 'compose.schedule.cancel_confirm',
              defaultMessage:
                'This post will be removed from your schedule. This cannot be undone.',
            }),
            confirm: intl.formatMessage({
              id: 'compose.schedule.cancel',
              defaultMessage: 'Cancel scheduled post',
            }),
            onConfirm: () => cancel(id),
          },
        }),
      );
    },
    [cancel, dispatch, intl],
  );

  return (
    <ModalShell as='div'>
      <ModalShellBody>
        <NavigationFocusTarget as='h1'>
          <FormattedMessage
            id='compose.schedule.list'
            defaultMessage='Scheduled posts'
          />
        </NavigationFocusTarget>
        <div className={classes.posts} aria-busy={loading}>
          {!loading && !error && posts.length === 0 && (
            <p>
              <FormattedMessage
                id='compose.schedule.empty'
                defaultMessage='No scheduled posts.'
              />
            </p>
          )}
          {posts.map((post) => (
            <article key={post.id}>
              <div className={classes.postHeader}>
                <time dateTime={post.scheduled_at}>
                  {intl.formatDate(post.scheduled_at, {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                    timeZone: 'Asia/Seoul',
                  })}
                </time>
                <Button
                  secondary
                  className={classes.cancel}
                  disabled={cancelling !== null}
                  data-id={post.id}
                  onClick={handleCancel}
                >
                  <FormattedMessage
                    id='compose.schedule.cancel'
                    defaultMessage='Cancel scheduled post'
                  />
                </Button>
              </div>
              {post.params.spoiler_text && <p>{post.params.spoiler_text}</p>}
              <p>{post.params.text}</p>
              {post.media_attachments.length > 0 && (
                <p>
                  <FormattedMessage
                    id='compose.schedule.attachments'
                    defaultMessage='{count} attachment(s)'
                    values={{ count: post.media_attachments.length }}
                  />
                </p>
              )}
            </article>
          ))}
        </div>
        {(more || error) && (
          <Button loading={loading} onClick={handleLoad}>
            <FormattedMessage
              id='compose.schedule.load'
              defaultMessage='Load posts'
            />
          </Button>
        )}
      </ModalShellBody>
      <ModalShellActions>
        <Button onClick={onClose}>
          <FormattedMessage id='lightbox.close' defaultMessage='Close' />
        </Button>
      </ModalShellActions>
    </ModalShell>
  );
};
