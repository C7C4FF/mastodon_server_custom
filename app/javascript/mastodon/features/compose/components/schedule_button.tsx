import { useCallback } from 'react';

import { FormattedMessage, useIntl } from 'react-intl';

import { changeComposeSchedule } from '@/mastodon/actions/compose_typed';
import { openModal } from '@/mastodon/actions/modal';
import { IconButton } from '@/mastodon/components/icon_button';
import { useAppDispatch, useAppSelector } from '@/mastodon/store';
import CloseIcon from '@/material-icons/400-24px/close.svg?react';
import ScheduleIcon from '@/material-icons/400-24px/history.svg?react';

import classes from './schedule.module.scss';

export const ScheduleButton = () => {
  const intl = useIntl();
  const dispatch = useAppDispatch();
  const disabled = useAppSelector(
    (state) =>
      state.compose.get('id') !== null ||
      Boolean(state.compose.get('is_submitting')),
  );
  const scheduledAt = useAppSelector(
    (state) => state.compose.get('scheduled_at') as string | null,
  );
  const handleOpen = useCallback(
    () =>
      dispatch(openModal({ modalType: 'COMPOSE_SCHEDULE', modalProps: {} })),
    [dispatch],
  );

  return (
    <IconButton
      icon='clock'
      iconComponent={ScheduleIcon}
      title={intl.formatMessage({
        id: 'compose.schedule.title',
        defaultMessage: 'Schedule a post',
      })}
      disabled={disabled}
      active={!!scheduledAt}
      inverted
      onClick={handleOpen}
    />
  );
};

export const ScheduleSummary = () => {
  const intl = useIntl();
  const dispatch = useAppDispatch();
  const scheduledAt = useAppSelector(
    (state) => state.compose.get('scheduled_at') as string | null,
  );
  const submitting = useAppSelector((state) =>
    Boolean(state.compose.get('is_submitting')),
  );
  const handleClear = useCallback(
    () => dispatch(changeComposeSchedule(null)),
    [dispatch],
  );

  if (!scheduledAt) return null;

  return (
    <div className={classes.summary} role='status'>
      <IconButton
        icon='close'
        iconComponent={CloseIcon}
        disabled={submitting}
        onClick={handleClear}
        title={intl.formatMessage({
          id: 'compose.schedule.clear',
          defaultMessage: 'Remove time',
        })}
      />
      <FormattedMessage
        id='compose.schedule.summary'
        defaultMessage='Scheduled for {time}'
        values={{
          time: intl.formatDate(scheduledAt, {
            dateStyle: 'medium',
            timeStyle: 'short',
            timeZone: 'Asia/Seoul',
          }),
        }}
      />
    </div>
  );
};
