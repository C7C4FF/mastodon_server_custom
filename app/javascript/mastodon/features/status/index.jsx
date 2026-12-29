import { Fragment } from 'react';

import PropTypes from 'prop-types';

import { defineMessages } from 'react-intl';

import classNames from 'classnames';
import { Helmet } from '@unhead/react/helmet';
import { withRouter } from 'react-router-dom';
import { difference } from 'lodash';

import ImmutablePropTypes from 'react-immutable-proptypes';
import ImmutablePureComponent from 'react-immutable-pure-component';
import { connect } from 'react-redux';

import VisibilityIcon from '@/material-icons/400-24px/visibility.svg?react';
import VisibilityOffIcon from '@/material-icons/400-24px/visibility_off.svg?react';
import EditIcon from '@/material-icons/400-24px/edit.svg?react';
import { Avatar } from 'mastodon/components/avatar';
import { Hotkeys }  from 'mastodon/components/hotkeys';
import { Icon }  from 'mastodon/components/icon';
import { injectIntl } from '@/mastodon/components/intl';
import { LoadingIndicator } from 'mastodon/components/loading_indicator';
import { ScrollContainer } from 'mastodon/containers/scroll_container';
import BundleColumnError from 'mastodon/features/ui/components/bundle_column_error';
import { identityContextPropShape, withIdentity } from 'mastodon/identity_context';
import { WithRouterPropTypes } from 'mastodon/utils/react_router';

import {
  unblockAccount,
  unmuteAccount,
} from '../../actions/accounts';
import { initBlockModal } from '../../actions/blocks';
import {
  replyCompose,
  mentionCompose,
  directCompose,
} from '../../actions/compose';
import { updateConversationTitle } from '../../actions/conversations';
import {
  initDomainBlockModal,
  unblockDomain,
} from '../../actions/domain_blocks';
import {
  toggleFavourite,
  bookmark,
  unbookmark,
  toggleReblog,
  pin,
  unpin,
} from '../../actions/interactions';
import { openModal } from '../../actions/modal';
import { initMuteModal } from '../../actions/mutes';
import { initReport } from '../../actions/reports';
import {
  fetchStatus,
  muteStatus,
  unmuteStatus,
  deleteStatus,
  editStatus,
  hideStatus,
  revealStatus,
  translateStatus,
  undoStatusTranslation,
} from '../../actions/statuses';
import { setStatusQuotePolicy } from '../../actions/statuses_typed';
import ColumnHeader from '../../components/column_header';
import { textForScreenReader, defaultMediaVisibility } from '../../components/status';
import { StatusQuoteManager } from '../../components/status_quoted';
import { deleteModal } from '../../initial_state';
import { makeGetStatus, makeGetPictureInPicture } from '../../selectors';
import { getAncestorsIds, getDescendantsIds } from 'mastodon/selectors/contexts';
import Column from '../ui/components/column';
import { attachFullscreenListener, detachFullscreenListener, isFullscreen } from '../ui/util/fullscreen';

import ActionBar from './components/action_bar';
import { DetailedStatus } from './components/detailed_status';
import { buildDirectMessageRows, DirectReplyComposer, getDirectParticipants } from './components/direct_reply_composer';
import { RefreshController } from './components/refresh_controller';
import { quoteComposeById } from '@/mastodon/actions/compose_typed';
import { FOCUS_TARGET, NavigationFocusTarget } from '@/mastodon/components/navigation_focus_target';

const messages = defineMessages({
  revealAll: { id: 'status.show_more_all', defaultMessage: 'Show more for all' },
  hideAll: { id: 'status.show_less_all', defaultMessage: 'Show less for all' },
  statusTitleWithAttachments: { id: 'status.title.with_attachments', defaultMessage: '{user} posted {attachmentCount, plural, one {an attachment} other {# attachments}}' },
  detailedStatus: { id: 'status.detailed_status', defaultMessage: 'Detailed conversation view' },
  directParticipants: { id: 'direct_conversation.participants', defaultMessage: '{count} participants' },
  editDirectTitle: { id: 'direct_conversation.edit_title', defaultMessage: 'Edit conversation title' },
});

const makeMapStateToProps = () => {
  const getStatus = makeGetStatus();
  const getPictureInPicture = makeGetPictureInPicture();

  const mapStateToProps = (state, props) => {
    const status = getStatus(state, { id: props.params.statusId, contextType: 'detailed' });

    let ancestorsIds   = [];
    let descendantsIds = [];

    if (status) {
      ancestorsIds   = getAncestorsIds(state, status.get('in_reply_to_id'));
      descendantsIds = getDescendantsIds(state, status.get('id'));
    }

    const directMessageIds = status?.get('visibility') === 'direct' ? (state.contexts.directMessages[props.params.statusId] ?? []) : [];
    const directMessages = directMessageIds.length > 0 ? directMessageIds : [props.params.statusId];
    const directParticipants = status?.get('visibility') === 'direct' ? getDirectParticipants(
      state,
      directMessages,
      state.getIn(['meta', 'me']),
    ) : [];
    const directMessageDates = status?.get('visibility') === 'direct' ? Object.fromEntries(
      directMessages.map(id => [id, state.getIn(['statuses', id, 'created_at'])]),
    ) : {};
    const directMessageAuthors = status?.get('visibility') === 'direct' ? Object.fromEntries(
      directMessages.map(id => [id, state.getIn(['statuses', id, 'account'])]),
    ) : {};
    const directMessageEvents = status?.get('visibility') === 'direct' ? Object.fromEntries(
      directMessages.map(id => [id, state.getIn(['statuses', id, 'conversation_event', 'text'])]),
    ) : {};

    return {
      isLoading: state.getIn(['statuses', props.params.statusId, 'isLoading']),
      status,
      ancestorsIds,
      descendantsIds,
      directMessageIds,
      directMessageDates,
      directMessageAuthors,
      directMessageEvents,
      directParticipants,
      askReplyConfirmation: state.getIn(['compose', 'text']).trim().length !== 0,
      domain: state.getIn(['meta', 'domain']),
      pictureInPicture: getPictureInPicture(state, { id: props.params.statusId }),
    };
  };

  return mapStateToProps;
};

const truncate = (str, num) => {
  const arr = Array.from(str);
  if (arr.length > num) {
    return arr.slice(0, num).join('') + '…';
  } else {
    return str;
  }
};

const titleFromStatus = (intl, status) => {
  const displayName = status.getIn(['account', 'display_name']);
  const username = status.getIn(['account', 'username']);
  const user = displayName.trim().length === 0 ? username : displayName;
  const text = status.get('search_index');
  const attachmentCount = status.get('media_attachments').size;

  return text ? `${user}: "${truncate(text, 30)}"` : intl.formatMessage(messages.statusTitleWithAttachments, { user, attachmentCount });
};

export class Status extends ImmutablePureComponent {
  static propTypes = {
    identity: identityContextPropShape,
    params: PropTypes.object.isRequired,
    dispatch: PropTypes.func.isRequired,
    status: ImmutablePropTypes.map,
    isLoading: PropTypes.bool,
    ancestorsIds: PropTypes.arrayOf(PropTypes.string).isRequired,
    descendantsIds: PropTypes.arrayOf(PropTypes.string).isRequired,
    directMessageIds: PropTypes.arrayOf(PropTypes.string).isRequired,
    directMessageDates: PropTypes.objectOf(PropTypes.string).isRequired,
    directMessageAuthors: PropTypes.objectOf(PropTypes.string).isRequired,
    directMessageEvents: PropTypes.objectOf(PropTypes.string).isRequired,
    directParticipants: PropTypes.arrayOf(ImmutablePropTypes.map).isRequired,
    intl: PropTypes.object.isRequired,
    askReplyConfirmation: PropTypes.bool,
    multiColumn: PropTypes.bool,
    domain: PropTypes.string.isRequired,
    pictureInPicture: ImmutablePropTypes.contains({
      inUse: PropTypes.bool,
      available: PropTypes.bool,
    }),
    ...WithRouterPropTypes
  };

  state = {
    fullscreen: false,
    showMedia: defaultMediaVisibility(this.props.status),
    loadedStatusId: undefined,
    /**
     * Holds the ids of newly added replies, excluding the initial load.
     * Used to highlight newly added replies in the UI
     */
    newRepliesIds: [],
    editingConversationTitle: false,
    conversationTitleDraft: '',
  };

  componentDidMount() {
    this.props.dispatch(fetchStatus(this.props.params.statusId, { forceFetch: true }));
    attachFullscreenListener(this.onFullScreenChange);
  }

  handleToggleMediaVisibility = () => {
    this.setState({ showMedia: !this.state.showMedia });
  };

  handleEditConversationTitle = () => {
    const { status } = this.props;

    this.setState({
      editingConversationTitle: true,
      conversationTitleDraft: status.get('conversation_title') || '',
    });
  };

  handleConversationTitleChange = ({ target }) => {
    this.setState({ conversationTitleDraft: target.value });
  };

  handleConversationTitleBlur = () => {
    const { dispatch, status } = this.props;
    const title = this.state.conversationTitleDraft.trim();

    this.setState({ editingConversationTitle: false });

    if (title !== (status.get('conversation_title') || '')) {
      dispatch(updateConversationTitle(status.get('conversation_id'), title))
        .then(() => dispatch(fetchStatus(status.get('id'), { forceFetch: true })));
    }
  };

  handleConversationTitleKeyDown = (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      event.currentTarget.blur();
    } else if (event.key === 'Escape') {
      this.setState({ editingConversationTitle: false });
    }
  };

  handleFavouriteClick = (status) => {
    const { dispatch } = this.props;
    const { signedIn } = this.props.identity;

    if (signedIn) {
      dispatch(toggleFavourite(status.get('id')));
    } else {
      dispatch(openModal({
        modalType: 'INTERACTION',
        modalProps: {
          intent: 'favourite',
          accountId: status.getIn(['account', 'id']),
          url: status.get('uri'),
        },
      }));
    }
  };

  handlePin = (status) => {
    if (status.get('pinned')) {
      this.props.dispatch(unpin(status));
    } else {
      this.props.dispatch(pin(status));
    }
  };

  handleReplyClick = (status) => {
    const { askReplyConfirmation, dispatch } = this.props;
    const { signedIn } = this.props.identity;

    if (signedIn) {
      if (askReplyConfirmation) {
        dispatch(openModal({ modalType: 'CONFIRM_REPLY', modalProps: { status } }));
      } else {
        dispatch(replyCompose(status));
      }
    } else {
      dispatch(openModal({
        modalType: 'INTERACTION',
        modalProps: {
          intent: 'reply',
          accountId: status.getIn(['account', 'id']),
          url: status.get('uri'),
        },
      }));
    }
  };

  handleReblogClick = (status, e) => {
    const { dispatch } = this.props;
    const { signedIn } = this.props.identity;

    if (signedIn) {
      dispatch(toggleReblog(status.get('id'), e && e.shiftKey));
    } else {
      dispatch(openModal({
        modalType: 'INTERACTION',
        modalProps: {
          intent: 'reblog',
          accountId: status.getIn(['account', 'id']),
          url: status.get('uri'),
        },
      }));
    }
  };

  handleBookmarkClick = (status) => {
    if (status.get('bookmarked')) {
      this.props.dispatch(unbookmark(status));
    } else {
      this.props.dispatch(bookmark(status));
    }
  };

  handleDeleteClick = (status, withRedraft = false) => {
    const { dispatch, history } = this.props;

    const handleDeleteSuccess = () => {
      history.push('/', {
        // Preventing the default "scroll to right" on
        // location change in advanced UI to avoid conflict
        // with the composer being focused
        preventMultiColumnAutoScroll: true
      });
    };

    if (!deleteModal) {
      dispatch(deleteStatus(status.get('id'), withRedraft))
        .then(() => {
          if (!withRedraft) {
            handleDeleteSuccess();
          }
        })
        .catch(() => {
          // Error handling - could show error message
        });
    } else {
      dispatch(openModal({
        modalType: 'CONFIRM_DELETE_STATUS',
        modalProps: {
          statusId: status.get('id'),
          withRedraft,
          onDeleteSuccess: handleDeleteSuccess
        }
      }));
    }
  };

  handleRevokeQuoteClick = (status) => {
    const { dispatch } = this.props;

    dispatch(openModal({ modalType: 'CONFIRM_REVOKE_QUOTE', modalProps: { statusId: status.get('id'), quotedStatusId: status.getIn(['quote', 'quoted_status']) }}));
  };

  handleQuotePolicyChange = (status) => {
    const statusId = status.get('id');
    const { dispatch } = this.props;
    const handleChange = (_, quotePolicy) => {
      dispatch(
        setStatusQuotePolicy({ policy: quotePolicy, statusId }),
      );
    }
    dispatch(openModal({ modalType: 'COMPOSE_PRIVACY', modalProps: { statusId, onChange: handleChange } }));
  };

  handleQuote = (status) => {
    const { dispatch } = this.props;

    dispatch(quoteComposeById(status.get('id')));
  };

  handleEditClick = (status) => {
    const { dispatch, askReplyConfirmation } = this.props;

    if (askReplyConfirmation) {
      dispatch(openModal({ modalType: 'CONFIRM_EDIT_STATUS', modalProps: { statusId: status.get('id') } }));
    } else {
      dispatch(editStatus(status.get('id')));
    }
  };

  handleDirectClick = (account) => {
    this.props.dispatch(directCompose(account));
  };

  handleMentionClick = (account) => {
    this.props.dispatch(mentionCompose(account));
  };

  handleOpenMedia = (media, index, lang) => {
    this.props.dispatch(openModal({
      modalType: 'MEDIA',
      modalProps: { statusId: this.props.status.get('id'), media, index, lang },
    }));
  };

  handleOpenVideo = (media, lang, options) => {
    this.props.dispatch(openModal({
      modalType: 'VIDEO',
      modalProps: { statusId: this.props.status.get('id'), media, lang, options },
    }));
  };

  handleHotkeyOpenMedia = e => {
    const { status } = this.props;

    e.preventDefault();

    if (status.get('media_attachments').size > 0) {
      if (status.getIn(['media_attachments', 0, 'type']) === 'video') {
        this.handleOpenVideo(status.getIn(['media_attachments', 0]), { startTime: 0 });
      } else {
        this.handleOpenMedia(status.get('media_attachments'), 0);
      }
    }
  };

  handleMuteClick = (account) => {
    this.props.dispatch(initMuteModal(account));
  };

  handleConversationMuteClick = (status) => {
    if (status.get('muted')) {
      this.props.dispatch(unmuteStatus(status.get('id')));
    } else {
      this.props.dispatch(muteStatus(status.get('id')));
    }
  };

  handleToggleHidden = (status) => {
    if (status.get('hidden')) {
      this.props.dispatch(revealStatus(status.get('id')));
    } else {
      this.props.dispatch(hideStatus(status.get('id')));
    }
  };

  handleToggleAll = () => {
    const { status, ancestorsIds, descendantsIds } = this.props;
    const statusIds = [status.get('id')].concat(ancestorsIds, descendantsIds);

    if (status.get('hidden')) {
      this.props.dispatch(revealStatus(statusIds));
    } else {
      this.props.dispatch(hideStatus(statusIds));
    }
  };

  handleTranslate = status => {
    const { dispatch } = this.props;

    if (status.get('translation')) {
      dispatch(undoStatusTranslation(status.get('id'), status.get('poll')));
    } else {
      dispatch(translateStatus(status.get('id')));
    }
  };

  handleBlockClick = (status) => {
    const { dispatch } = this.props;
    const account = status.get('account');
    dispatch(initBlockModal(account));
  };

  handleReport = (status) => {
    this.props.dispatch(initReport(status.get('account'), status));
  };

  handleEmbed = (status) => {
    this.props.dispatch(openModal({
      modalType: 'EMBED',
      modalProps: { id: status.get('id') },
    }));
  };

  handleUnmuteClick = account => {
    this.props.dispatch(unmuteAccount(account.get('id')));
  };

  handleUnblockClick = account => {
    this.props.dispatch(unblockAccount(account.get('id')));
  };

  handleBlockDomainClick = account => {
    this.props.dispatch(initDomainBlockModal(account));
  };

  handleUnblockDomainClick = domain => {
    this.props.dispatch(unblockDomain(domain));
  };

  handleHotkeyReply = e => {
    e.preventDefault();
    this.handleReplyClick(this.props.status);
  };

  handleHotkeyFavourite = () => {
    this.handleFavouriteClick(this.props.status);
  };

  handleHotkeyBoost = () => {
    this.handleReblogClick(this.props.status);
  };

  handleHotkeyQuote = () => {
    this.props.dispatch(quoteComposeById(this.props.status.get('id')));
  };

  handleHotkeyMention = e => {
    e.preventDefault();
    this.handleMentionClick(this.props.status.get('account'));
  };

  handleHotkeyOpenProfile = () => {
    this.props.history.push(`/@${this.props.status.getIn(['account', 'acct'])}`);
  };

  handleHotkeyToggleHidden = () => {
    this.handleToggleHidden(this.props.status);
  };

  handleHotkeyToggleSensitive = () => {
    this.handleToggleMediaVisibility();
  };

  handleHotkeyTranslate = () => {
    this.handleTranslate(this.props.status);
  };

  renderChildren (list, ancestors, dates) {
    const { directMessageAuthors, directMessageEvents, intl, params: { statusId } } = this.props;
    const rows = dates ? buildDirectMessageRows(
      list,
      dates,
      timestamp => intl.formatDate(timestamp, { year: 'numeric', month: 'long', day: 'numeric' }),
      directMessageAuthors,
      directMessageEvents,
    ) : list.map(id => ({ id }));

    return rows.map(({ id, createdAt, date, event, showAvatar, showTime }, i) => (
      <Fragment key={id}>
        {date && (
          <div className='direct-conversation-date'>
            <time dateTime={createdAt}>{date}</time>
          </div>
        )}

        {event ? (
          <div className='direct-conversation-date direct-conversation-event'>
            <span>{event}</span>
          </div>
        ) : (
          <StatusQuoteManager
            id={id}
            contextType='thread'
            previousId={i > 0 ? rows[i - 1].id : undefined}
            nextId={rows[i + 1]?.id || (ancestors && statusId)}
            rootId={statusId}
            showDirectAvatar={showAvatar}
            showDirectTime={showTime}
            shouldHighlightOnMount={this.state.newRepliesIds.includes(id)}
          />
        )}
      </Fragment>
    ));
  }

  setContainerRef = c => {
    this.node = c;
  };

  setStatusRef = c => {
    this.statusNode = c;
  };

  componentDidUpdate(prevProps) {
    const { status, ancestorsIds, descendantsIds, directMessageIds, params } = this.props;

    const isSameStatus = status && (prevProps.status?.get('id') === status.get('id'));
    const isDirect = status?.get('visibility') === 'direct';
    const previousReplyIds = status?.get('visibility') === 'direct' ? prevProps.directMessageIds : prevProps.descendantsIds;
    const currentReplyIds = status?.get('visibility') === 'direct' ? directMessageIds : descendantsIds;
    const previousContextIds = isDirect ? prevProps.directMessageIds : prevProps.ancestorsIds.concat(prevProps.descendantsIds);
    const currentContextIds = isDirect ? directMessageIds : ancestorsIds.concat(descendantsIds);

    // Only highlight replies after the initial load
    if (previousReplyIds.length && isSameStatus) {
      const newRepliesIds = difference(currentReplyIds, previousReplyIds);

      if (newRepliesIds.length) {
        this.setState({newRepliesIds});
      }
    }

    if (this.node && (
      (!prevProps.status && status) ||
      (isSameStatus && previousContextIds.length === 0 && currentContextIds.length > 0)
    )) {
      this.node.scrollTop = isDirect ? this.node.scrollHeight : (this.statusNode?.offsetTop ?? 0);
    }

    if (params.statusId && prevProps.params.statusId !== params.statusId) {
      this.props.dispatch(fetchStatus(params.statusId, { forceFetch: true }));
    }

    if (status && status.get('id') !== this.state.loadedStatusId) {
      this.setState({ showMedia: defaultMediaVisibility(this.props.status), loadedStatusId: status.get('id') });
    }
  }

  componentWillUnmount () {
    detachFullscreenListener(this.onFullScreenChange);
  }

  onFullScreenChange = () => {
    this.setState({ fullscreen: isFullscreen() });
  };

  shouldUpdateScroll = (prevLocation, location) => {
    // Do not change scroll when opening a modal
    if (location.state?.mastodonModalKey !== prevLocation?.state?.mastodonModalKey) {
      return false;
    }

    if (this.props.status?.get('visibility') === 'direct' && this.node) {
      return [0, this.node.scrollHeight];
    }

    // Scroll to focused post if it is loaded
    if (this.statusNode) {
      return [0, this.statusNode.offsetTop];
    }

    // Do not scroll otherwise, `componentDidUpdate` will take care of that
    return false;
  };

  render () {
    let ancestors, descendants, remoteHint;
    const { isLoading, status, ancestorsIds, descendantsIds, directMessageIds, directMessageDates, directParticipants, refresh, intl, domain, multiColumn, pictureInPicture } = this.props;
    const { fullscreen } = this.state;

    if (isLoading && !status) {
      return (
        <Column>
          <LoadingIndicator />
        </Column>
      );
    }

    if (status === null) {
      return (
        <BundleColumnError multiColumn={multiColumn} errorType='routing' />
      );
    }

    if (ancestorsIds && ancestorsIds.length > 0) {
      ancestors = <>{this.renderChildren(ancestorsIds, true)}</>;
    }

    if (descendantsIds && descendantsIds.length > 0) {
      descendants = <>{this.renderChildren(descendantsIds)}</>;
    }

    const isLocal = status.getIn(['account', 'acct'], '').indexOf('@') === -1;
    const isIndexable = !status.getIn(['account', 'noindex']);

    const handlers = {
      reply: this.handleHotkeyReply,
      favourite: this.handleHotkeyFavourite,
      boost: this.handleHotkeyBoost,
      quote: this.handleHotkeyQuote,
      mention: this.handleHotkeyMention,
      openProfile: this.handleHotkeyOpenProfile,
      toggleHidden: this.handleHotkeyToggleHidden,
      toggleSensitive: this.handleHotkeyToggleSensitive,
      openMedia: this.handleHotkeyOpenMedia,
      onTranslate: this.handleHotkeyTranslate,
    };

    if (status.get('visibility') === 'direct') {
      const directMessages = directMessageIds.length > 0 ? directMessageIds : [status.get('id')];
      const isGroupDirectMessage = directParticipants.length > 1;
      const { editingConversationTitle, conversationTitleDraft } = this.state;
      const headerAccount = directParticipants[0] || status.get('account');
      const headerNames = (directParticipants.length > 0 ? directParticipants : [headerAccount])
        .map(account => account.get('display_name')?.trim() || account.get('username') || account.get('acct'))
        .join(', ');

      return (
        <Column bindToDocument={!multiColumn} label={intl.formatMessage(messages.detailedStatus)}>
          <ColumnHeader
            showBackButton
            multiColumn={multiColumn}
            onClick={isGroupDirectMessage ? undefined : () => this.props.history.push(`/@${headerAccount.get('acct')}`)}
            title={(
              <span className='direct-conversation-header'>
                <Avatar account={headerAccount} size={36} className='direct-conversation-header__avatar' />
                <span className='direct-conversation-header__text'>
                  <span className='direct-conversation-header__name'>
                    {editingConversationTitle ? (
                      <input
                        aria-label={intl.formatMessage(messages.editDirectTitle)}
                        autoFocus
                        maxLength={100}
                        onBlur={this.handleConversationTitleBlur}
                        onChange={this.handleConversationTitleChange}
                        onKeyDown={this.handleConversationTitleKeyDown}
                        value={conversationTitleDraft}
                      />
                    ) : (
                      <strong>{status.get('conversation_title') || headerNames}</strong>
                    )}
                    {isGroupDirectMessage && !editingConversationTitle && (
                      <button
                        aria-label={intl.formatMessage(messages.editDirectTitle)}
                        className='direct-conversation-header__edit'
                        onClick={this.handleEditConversationTitle}
                        title={intl.formatMessage(messages.editDirectTitle)}
                        type='button'
                      >
                        <EditIcon />
                      </button>
                    )}
                  </span>
                  <span>
                    {isGroupDirectMessage
                      ? intl.formatMessage(messages.directParticipants, { count: directParticipants.length + 1 })
                      : `@${headerAccount.get('acct')}`}
                  </span>
                </span>
              </span>
            )}
          />

          <ScrollContainer scrollKey='thread' shouldUpdateScroll={this.shouldUpdateScroll} childRef={this.setContainerRef}>
            <div className={classNames('item-list scrollable scrollable--flex direct-conversation-thread', { fullscreen, 'direct-conversation-thread--group': isGroupDirectMessage })} ref={this.setContainerRef}>
              {this.renderChildren(directMessages, false, directMessageDates)}

              <RefreshController
                isLocal={isLocal}
                statusId={status.get('id')}
                statusCreatedAt={status.get('created_at')}
              />
            </div>
          </ScrollContainer>

          <DirectReplyComposer status={status} recipientAccounts={directParticipants} />

          <Helmet>
            <title>{titleFromStatus(intl, status)}</title>
            <meta name='robots' content={(isLocal && isIndexable) ? 'all' : 'noindex'} />
            <link rel='canonical' href={status.get('url')} />
          </Helmet>
        </Column>
      );
    }

    return (
      <Column bindToDocument={!multiColumn} label={intl.formatMessage(messages.detailedStatus)}>
        <ColumnHeader
          showBackButton
          multiColumn={multiColumn}
          extraButton={(
            <button type='button' className='column-header__button' title={intl.formatMessage(status.get('hidden') ? messages.revealAll : messages.hideAll)} aria-label={intl.formatMessage(status.get('hidden') ? messages.revealAll : messages.hideAll)} onClick={this.handleToggleAll}><Icon id={status.get('hidden') ? 'eye' : 'eye-slash'} icon={status.get('hidden') ? VisibilityIcon : VisibilityOffIcon} /></button>
          )}
        />

        <ScrollContainer scrollKey='thread' shouldUpdateScroll={this.shouldUpdateScroll} childRef={this.setContainerRef}>
          <div className={classNames('item-list scrollable scrollable--flex', { fullscreen, 'direct-conversation-thread': status.get('visibility') === 'direct' })} ref={this.setContainerRef}>
            {ancestors}

            <Hotkeys handlers={handlers}>
              <NavigationFocusTarget
                as='div'
                focusTargetName={FOCUS_TARGET.POST}
                className={classNames('focusable', 'detailed-status__wrapper', `detailed-status__wrapper-${status.get('visibility')}`, { 'detailed-status__wrapper-own': status.getIn(['account', 'id']) === this.props.identity.accountId })}
                tabIndex={0}
                aria-label={textForScreenReader({intl, status})} ref={this.setStatusRef}
              >
                <DetailedStatus
                  key={`details-${status.get('id')}`}
                  status={status}
                  onOpenVideo={this.handleOpenVideo}
                  onOpenMedia={this.handleOpenMedia}
                  onToggleHidden={this.handleToggleHidden}
                  onTranslate={this.handleTranslate}
                  domain={domain}
                  showMedia={this.state.showMedia}
                  onToggleMediaVisibility={this.handleToggleMediaVisibility}
                  pictureInPicture={pictureInPicture}
                  ancestors={this.props.ancestorsIds.length}
                  multiColumn={multiColumn}
                />

                <ActionBar
                  key={`action-bar-${status.get('id')}`}
                  status={status}
                  onReply={this.handleReplyClick}
                  onFavourite={this.handleFavouriteClick}
                  onReblog={this.handleReblogClick}
                  onBookmark={this.handleBookmarkClick}
                  onDelete={this.handleDeleteClick}
                  onRevokeQuote={this.handleRevokeQuoteClick}
                  onQuotePolicyChange={this.handleQuotePolicyChange}
                  onQuote={this.handleQuote}
                  onEdit={this.handleEditClick}
                  onDirect={this.handleDirectClick}
                  onMention={this.handleMentionClick}
                  onMute={this.handleMuteClick}
                  onUnmute={this.handleUnmuteClick}
                  onMuteConversation={this.handleConversationMuteClick}
                  onBlock={this.handleBlockClick}
                  onUnblock={this.handleUnblockClick}
                  onBlockDomain={this.handleBlockDomainClick}
                  onUnblockDomain={this.handleUnblockDomainClick}
                  onReport={this.handleReport}
                  onPin={this.handlePin}
                  onEmbed={this.handleEmbed}
                />
              </NavigationFocusTarget>
            </Hotkeys>

            {descendants}

            <RefreshController
              isLocal={isLocal}
              statusId={status.get('id')}
              statusCreatedAt={status.get('created_at')}
            />
          </div>
        </ScrollContainer>

        {status.get('visibility') === 'direct' && <DirectReplyComposer status={status} />}

        <Helmet>
          <title>{titleFromStatus(intl, status)}</title>
          <meta name='robots' content={(isLocal && isIndexable) ? 'all' : 'noindex'} />
          <link rel='canonical' href={status.get('url')} />
        </Helmet>
      </Column>
    );
  }

}

export default withRouter(injectIntl(connect(makeMapStateToProps)(withIdentity(Status))));
