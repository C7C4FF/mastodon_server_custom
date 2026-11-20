import { useCallback, useState } from 'react';

import { FormattedMessage, useIntl } from 'react-intl';

import { changeComposeSchedule } from '@/mastodon/actions/compose_typed';
import { openModal } from '@/mastodon/actions/modal';
import { Button } from '@/mastodon/components/button';
import { TextInputField } from '@/mastodon/components/form_fields';
import {
  ModalShell,
  ModalShellBody,
  ModalShellActions,
} from '@/mastodon/components/modal_shell';
import { NavigationFocusTarget } from '@/mastodon/components/navigation_focus_target';
import { useAppDispatch, useAppSelector } from '@/mastodon/store';

import { isValidSchedule, toSeoulDateTime } from '../util/scheduling';

export const ScheduleModal = ({ onClose }: { onClose: () => void }) => {
  const intl = useIntl();
  const dispatch = useAppDispatch();
  const scheduledAt = useAppSelector(
    (state) => state.compose.get('scheduled_at') as string | null,
  );
  const accountId = useAppSelector(
    (state) => state.compose.get('account_id') as string | null,
  );
  const [value, setValue] = useState(() =>
    toSeoulDateTime(
      scheduledAt ? new Date(scheduledAt) : new Date(Date.now() + 10 * 60_000),
    ),
  );
  const [invalid, setInvalid] = useState(false);
  const handleChange = useCallback<React.ChangeEventHandler<HTMLInputElement>>(
    (event) => {
      setValue(event.target.value);
      setInvalid(false);
    },
    [],
  );
  const handleList = useCallback(
    () =>
      dispatch(
        openModal({
          modalType: 'SCHEDULED_STATUSES',
          modalProps: { accountId },
        }),
      ),
    [accountId, dispatch],
  );

  const handleConfirm = useCallback<React.FormEventHandler<HTMLFormElement>>(
    (event) => {
      event.preventDefault();
      const scheduledTime = `${value}+09:00`;
      if (!isValidSchedule(scheduledTime)) {
        setInvalid(true);
        return;
      }
      dispatch(changeComposeSchedule(new Date(scheduledTime).toISOString()));
      onClose();
    },
    [dispatch, onClose, value],
  );

  return (
    <ModalShell onSubmit={handleConfirm}>
      <ModalShellBody>
        <NavigationFocusTarget as='h1'>
          <FormattedMessage
            id='compose.schedule.title'
            defaultMessage='Schedule a post'
          />
        </NavigationFocusTarget>
        <TextInputField
          type='datetime-local'
          label={intl.formatMessage({
            id: 'compose.schedule.time',
            defaultMessage: 'Posting time',
          })}
          hint={intl.formatMessage({
            id: 'compose.schedule.hint',
            defaultMessage:
              'Choose a time at least 5 minutes from now. Korean Standard Time applies.',
          })}
          value={value}
          onChange={handleChange}
          required
          status={
            invalid
              ? {
                  variant: 'error',
                  message: intl.formatMessage({
                    id: 'compose.schedule.invalid',
                    defaultMessage:
                      'Choose a time more than 5 minutes from now.',
                  }),
                }
              : undefined
          }
        />
      </ModalShellBody>
      <ModalShellActions>
        <button type='button' className='link-button' onClick={handleList}>
          <FormattedMessage
            id='compose.schedule.list'
            defaultMessage='Scheduled posts'
          />
        </button>
        <button type='button' className='link-button' onClick={onClose}>
          <FormattedMessage
            id='confirmation_modal.cancel'
            defaultMessage='Cancel'
          />
        </button>
        <Button type='submit'>
          <FormattedMessage
            id='compose.schedule.choose'
            defaultMessage='Set time'
          />
        </Button>
      </ModalShellActions>
    </ModalShell>
  );
};
