'use strict';

function parseEmbedSrc(src) {
  if (typeof src !== 'string' || !src.includes('#^')) return null;
  const hash = src.lastIndexOf('#^');
  const id = src.slice(hash + 2).trim();
  if (!id) return null;
  return {
    path: src.slice(0, hash).trim(),
    id,
  };
}

function isInteractiveControl(target, linkEl = null) {
  if (!target || typeof target.closest !== 'function') return false;
  if (target.closest('.cl-embed-edit-btn, .callout-fold, button, .clickable-icon')) {
    return true;
  }
  const anchor = target.closest('a');
  return Boolean(anchor && anchor !== linkEl);
}

function hasTextSelection(titleEl) {
  const win = titleEl?.ownerDocument?.defaultView;
  const sel = win?.getSelection?.();
  if (!sel || sel.isCollapsed || !sel.rangeCount) return false;
  return (
    (sel.anchorNode && titleEl.contains(sel.anchorNode)) ||
    (sel.focusNode && titleEl.contains(sel.focusNode))
  );
}

function attachSourceTitleLink({
  embedEl,
  callout,
  calloutTitle,
  targetPath,
  blockId,
  targetBasename,
  calloutType,
  onNavigate,
  isModEvent = event => Boolean(event?.metaKey || event?.ctrlKey || event?.button === 1),
  clickDelayMs = 200,
}) {
  const titleInner =
    calloutTitle?.querySelector?.(':scope > .callout-title-inner') ||
    calloutTitle?.querySelector?.('.callout-title-inner');
  if (!titleInner) return null;
  if (titleInner._clSourceLinkAttached) return null;

  titleInner._clSourceLinkAttached = true;
  titleInner.setAttribute('role', 'link');
  titleInner.tabIndex = 0;
  titleInner.classList.add('cl-source-title-link', 'interactive-child');
  titleInner.setAttribute('data-callout-source', `${targetPath}#^${blockId}`);

  const labelType = (calloutType || 'callout').toLowerCase();
  const displayName = targetBasename || targetPath;
  const tooltip = `Open ${labelType} in ${displayName}`;
  titleInner.setAttribute('aria-label', tooltip);

  let navTimer = null;
  const cancelNav = () => {
    if (navTimer !== null) {
      clearTimeout(navTimer);
      navTimer = null;
    }
  };

  const onMouseDown = event => {
    if (isInteractiveControl(event.target, titleInner)) return;
    if (event.detail > 1) cancelNav();
  };

  const onDblClick = () => {
    cancelNav();
  };

  const onClick = event => {
    if (isInteractiveControl(event.target, titleInner)) return;
    if (event.button !== 0) return;
    if (callout?.classList?.contains('cl-in-place-editing')) return;
    if (hasTextSelection(titleInner)) return;
    if (event.detail > 1) {
      cancelNav();
      return;
    }

    event.preventDefault();
    event.stopPropagation();

    if (isModEvent(event) || clickDelayMs <= 0) {
      cancelNav();
      void onNavigate(event);
      return;
    }

    cancelNav();
    navTimer = setTimeout(() => {
      navTimer = null;
      if (callout?.classList?.contains('cl-in-place-editing')) return;
      void onNavigate(event);
    }, clickDelayMs);
  };

  const onAuxClick = event => {
    if (event.button !== 1) return;
    if (isInteractiveControl(event.target, titleInner)) return;
    if (callout?.classList?.contains('cl-in-place-editing')) return;
    event.preventDefault();
    event.stopPropagation();
    cancelNav();
    void onNavigate(event);
  };

  const onKeyDown = event => {
    if (event.key !== 'Enter') return;
    if (isInteractiveControl(event.target, titleInner)) return;
    if (callout?.classList?.contains('cl-in-place-editing')) return;
    event.preventDefault();
    event.stopPropagation();
    cancelNav();
    void onNavigate(event);
  };

  titleInner.addEventListener('mousedown', onMouseDown);
  titleInner.addEventListener('click', onClick);
  titleInner.addEventListener('auxclick', onAuxClick);
  titleInner.addEventListener('keydown', onKeyDown);
  embedEl?.addEventListener?.('dblclick', onDblClick, true);

  return () => {
    cancelNav();
    delete titleInner._clSourceLinkAttached;
    titleInner.classList.remove('cl-source-title-link', 'interactive-child');
    titleInner.removeAttribute('role');
    titleInner.removeAttribute('tabindex');
    titleInner.removeAttribute('data-callout-source');
    titleInner.removeAttribute('aria-label');
    titleInner.removeEventListener('mousedown', onMouseDown);
    titleInner.removeEventListener('click', onClick);
    titleInner.removeEventListener('auxclick', onAuxClick);
    titleInner.removeEventListener('keydown', onKeyDown);
    embedEl?.removeEventListener?.('dblclick', onDblClick, true);
  };
}

module.exports = {
  parseEmbedSrc,
  isInteractiveControl,
  attachSourceTitleLink,
};
