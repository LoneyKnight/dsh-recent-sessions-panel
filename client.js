/**
 * Recent Sessions — browser half.
 *
 * Registers exactly one additive seat: a `sidebar.footer.action` entry in the
 * left sidebar. The seat sits in the sidebar foot's flex column above Settings,
 * so this entry renders a persistent, collapsible section that owns real
 * vertical space: expanded by default, with a header toggle that collapses it
 * (the preference survives reloads through browser storage). Collapsing
 * animates the body's height instead of unmounting it, so the section and the
 * rows above it settle smoothly.
 *
 * Session rows come from the slot framework's root `useSessions` selector hook
 * (the Session Controller catalog), so the list follows live activity without a
 * Host call. The root `useWorkspaces` hook supplies the Workspace Controller's
 * archive set, so archived conversations never take a row. Opening a row
 * navigates through the `uiWorkspace` Client service.
 */
window.__ModuleLoader__.load({
  id: '@local/recent-sessions-panel',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    /** Locale namespace owned by this plugin. */
    const NS = 'recent-sessions-panel';

    /** How many conversations the section lists. */
    const MAX_ROWS = 8;

    /** Browser-local collapse preference (the host's own browser behavior persists this way too). */
    const COLLAPSED_KEY = 'dsh.recent-sessions.collapsed';

    /** Stable empty archive set: a selector must not mint a new array on every read. */
    const EMPTY_IDS = [];

    /** Selector kept at module scope so the hook subscription is stable. */
    const SELECT_ALL = (snapshot) => snapshot;

    /** Selector for the archive-set slice of the Workspace snapshot. */
    const SELECT_ARCHIVED = (snapshot) => {
      if (!snapshot || typeof snapshot !== 'object') return EMPTY_IDS;
      const ids = snapshot.archivedSessionIds;
      return Array.isArray(ids) ? ids : EMPTY_IDS;
    };

    /** Selector for the Workspace list lifecycle (the archive set arrives with its baseline). */
    const SELECT_PHASE = (snapshot) => {
      if (!snapshot || typeof snapshot !== 'object') return 'ready';
      return typeof snapshot.phase === 'string' ? snapshot.phase : 'ready';
    };

    /** Glyph shown before a conversation that is currently running (spins via CSS). */
    const RUNNING_BADGE = '⏳';

    /** Simplified Chinese copy (the key-set source of truth). */
    const zh = {
      'panel.title': '最近会话',
      'panel.list': '最近会话列表',
      'panel.empty': '暂无最近会话',
      'panel.loading': '正在加载会话…',
      'panel.untitled': '未命名会话',
      'panel.expand': '展开最近会话',
      'panel.collapse': '折叠最近会话',
      'state.running': '正在运行',
      'time.now': '刚刚',
      'time.minutes': '{n} 分钟前',
      'time.hours': '{n} 小时前',
      'time.days': '{n} 天前',
      'time.date': '{month}月{day}日',
    };

    /** English copy, checked complete against the zh key set. */
    const en = {
      'panel.title': 'Recent',
      'panel.list': 'Recent sessions',
      'panel.empty': 'No recent sessions yet',
      'panel.loading': 'Loading sessions…',
      'panel.untitled': 'Untitled session',
      'panel.expand': 'Expand recent sessions',
      'panel.collapse': 'Collapse recent sessions',
      'state.running': 'Running',
      'time.now': 'just now',
      'time.minutes': '{n} min ago',
      'time.hours': '{n} hr ago',
      'time.days': '{n} d ago',
      'time.date': '{month}/{day}',
    };

    /**
     * Component-local stylesheet. Colors come from `--dsw-alias-*` theme tokens
     * (plus the sidebar shell's own interactive token, with a palette fallback),
     * so the section follows light and dark themes.
     *
     * The fold animates `grid-template-rows` between `1fr` and `0fr`: the body
     * keeps its natural height, so no measurement or fixed max-height is
     * needed, and the transition still runs for a list whose height changes as
     * sessions come and go. The inner clip box keeps the collapsed content
     * inert to pointer and layout while it is still mounted for the animation.
     */
    const STYLES = `
.dsh-recent-section{display:flex;flex-direction:column;flex:1 1 auto;min-width:0;align-self:stretch;border-top:1px solid var(--dsw-alias-border-l1);padding-top:4px;margin-top:2px}
.dsh-recent-head{display:flex;align-items:center;gap:6px;width:100%;height:28px;padding:0 6px 0 4px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:1;text-align:left;cursor:pointer;flex:none}
.dsh-recent-head:hover{background:var(--dsw-alias-interactive-bg-hover,var(--dsw-alias-bg-layer-2));color:var(--dsw-alias-label-primary)}
.dsh-recent-head:focus-visible,.dsh-recent-row:focus-visible,.dsh-recent-rail-btn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px}
.dsh-recent-head-icon{display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;flex:none}
.dsh-recent-title{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600}
.dsh-recent-count{flex:none;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:1}
.dsh-recent-chevron{display:inline-flex;align-items:center;justify-content:center;width:12px;height:12px;flex:none;transition:transform .22s cubic-bezier(.22,.61,.36,1)}
.dsh-recent-chevron.is-collapsed{transform:rotate(-90deg)}
.dsh-recent-fold{display:grid;flex:none;grid-template-rows:1fr;min-height:0;opacity:1;transition:grid-template-rows .22s cubic-bezier(.22,.61,.36,1),opacity .18s ease}
.dsh-recent-fold.is-collapsed{grid-template-rows:0fr;opacity:0}
.dsh-recent-fold-body{min-height:0;overflow:hidden}
.dsh-recent-list{display:flex;flex-direction:column;gap:1px;min-height:0;max-height:224px;overflow-y:auto;overscroll-behavior:contain;padding:2px 0 4px}
.dsh-recent-row{display:flex;align-items:center;gap:8px;width:100%;padding:5px 6px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:18px;text-align:left;cursor:pointer}
.dsh-recent-row:hover{background:var(--dsw-alias-interactive-bg-hover,var(--dsw-alias-bg-layer-2))}
.dsh-recent-running{flex:none;display:inline-flex;align-items:center;justify-content:center;width:14px;height:18px;font-size:12px;line-height:1;transform-origin:50% 50%;animation:dsh-recent-spin 1.1s linear infinite}
@keyframes dsh-recent-spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}
.dsh-recent-label{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dsh-recent-time{flex:none;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:1}
.dsh-recent-empty{padding:10px 6px 12px;color:var(--dsw-alias-label-secondary);font-size:12px;text-align:center}
.dsh-recent-rail{display:inline-flex;align-items:center;justify-content:center}
.dsh-recent-rail-btn{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;padding:0;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer}
.dsh-recent-rail-btn:hover{background:var(--dsw-alias-interactive-bg-hover,var(--dsw-alias-bg-layer-2));color:var(--dsw-alias-label-primary)}
@media (prefers-reduced-motion:reduce){.dsh-recent-fold{transition:none}.dsh-recent-chevron{transition:none}.dsh-recent-running{animation:none}}
`;

    /** Section glyph: an original clock mark drawn with `currentColor`. */
    const HISTORY_ICON = h(
      'svg',
      {
        viewBox: '0 0 16 16',
        width: 14,
        height: 14,
        'aria-hidden': true,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.4,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
      },
      h('circle', { cx: 8, cy: 8, r: 6 }),
      h('path', { d: 'M8 4.6V8l2.5 1.6' }),
    );

    /** Collapse chevron (points down when expanded). */
    const CHEVRON_ICON = h(
      'svg',
      {
        viewBox: '0 0 12 12',
        width: 10,
        height: 10,
        'aria-hidden': true,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.5,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
      },
      h('path', { d: 'M2.5 4.5 6 8l3.5-3.5' }),
    );

    /**
     * Last path segment of a directory path (either separator).
     * @param path - absolute or relative directory path.
     * @returns the final segment, or an empty string when absent.
     */
    function basename(path) {
      if (typeof path !== 'string') return '';
      const trimmed = path.replace(/[\\/]+$/, '');
      if (trimmed === '') return '';
      const index = Math.max(trimmed.lastIndexOf('/'), trimmed.lastIndexOf('\\'));
      return index === -1 ? trimmed : trimmed.slice(index + 1);
    }

    /**
     * Normalize a catalog timestamp to epoch milliseconds. Session list
     * timestamps are epoch ms; the guard also accepts second-based values so a
     * unit change degrades to a roughly correct relative time instead of a
     * 1970 date.
     * @param value - raw timestamp from the catalog row.
     * @returns epoch milliseconds, or zero when unknown.
     */
    function toEpochMs(value) {
      if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return 0;
      return value < 1e12 ? value * 1000 : value;
    }

    /**
     * Render a compact relative timestamp with this plugin's locale copy.
     * @param t - locale-bound translate function.
     * @param updatedAt - catalog timestamp.
     * @param now - current epoch milliseconds.
     * @returns display text, or an empty string when the timestamp is unknown.
     */
    function formatRelative(t, updatedAt, now) {
      const time = toEpochMs(updatedAt);
      if (time === 0) return '';
      const minute = 60000;
      const diff = Math.max(0, now - time);
      if (diff < minute) return t('time.now');
      if (diff < 60 * minute) return t('time.minutes', { n: Math.floor(diff / minute) });
      if (diff < 24 * 60 * minute) return t('time.hours', { n: Math.floor(diff / (60 * minute)) });
      if (diff < 7 * 24 * 60 * minute) return t('time.days', { n: Math.floor(diff / (24 * 60 * minute)) });
      const date = new Date(time);
      return t('time.date', { month: date.getMonth() + 1, day: date.getDate() });
    }

    /**
     * Select ordinary conversations that already started a turn, newest first.
     * Subagent rows (`origin`, `parentId`), never-prompted blank Sessions, rows
     * without an identity, and archived Sessions are excluded: "recently
     * interacted" means the user actually talked to it and can still open it.
     * The archive set arrives with the Workspace baseline, so the list waits for
     * it once instead of rendering rows it would immediately drop.
     * @param snapshot - Session catalog snapshot from the root `useSessions` hook.
     * @param archivedIds - registry-global archived Session ids, or undefined.
     * @param workspacePhase - Workspace list lifecycle (`pending` until its baseline).
     * @returns readiness plus the bounded recent rows.
     */
    function recentRows(snapshot, archivedIds, workspacePhase) {
      if (!snapshot || typeof snapshot !== 'object') return { ready: false, rows: [] };
      if (snapshot.phase === 'pending') return { ready: false, rows: [] };
      if (workspacePhase === 'pending') return { ready: false, rows: [] };
      const ids = Array.isArray(snapshot.ids) ? snapshot.ids : [];
      const byId = snapshot.byId && typeof snapshot.byId === 'object' ? snapshot.byId : {};
      const archived = new Set(Array.isArray(archivedIds) ? archivedIds : []);
      const rows = [];
      for (const id of ids) {
        const row = byId[id];
        if (!row || typeof row !== 'object') continue;
        if (row.origin === 'subagent') continue;
        if (row.parentId !== undefined) continue;
        if (row.blank === true) continue;
        const sessionId = row.id === undefined ? id : row.id;
        if (archived.has(sessionId)) continue;
        const title = typeof row.title === 'string' && row.title.trim() !== '' ? row.title.trim() : '';
        rows.push({
          id: sessionId,
          title,
          folder: basename(row.cwd),
          updatedAt: toEpochMs(row.updatedAt),
          running: row.running === true,
        });
      }
      rows.sort((left, right) => right.updatedAt - left.updatedAt);
      return { ready: true, rows: rows.slice(0, MAX_ROWS) };
    }

    /** Read the persisted collapse preference; unavailable storage means expanded. */
    function readCollapsed() {
      try {
        return window.localStorage.getItem(COLLAPSED_KEY) === '1';
      } catch (error) {
        return false;
      }
    }

    /** Persist the collapse preference; failures are ignored (private-mode storage). */
    function writeCollapsed(collapsed) {
      try {
        window.localStorage.setItem(COLLAPSED_KEY, collapsed ? '1' : '0');
      } catch (error) {
        // Storage is a convenience only; the in-memory state still toggles.
      }
    }

    /**
     * Persistent recent-sessions section in the sidebar foot.
     * @param props - the seat's `wide` owner flag, the root standard
     *   `useSessions` / `useWorkspaces` hooks, the locale-bound `t`, and
     *   injected `openSession` / `expandSidebar` callbacks.
     * @returns the collapsible section, or one rail icon while the sidebar is
     *   collapsed.
     */
    function RecentSessionsSection(props) {
      const wide = props.wide === true;
      const t = typeof props.t === 'function' ? props.t : (key) => key;
      const useSessions = typeof props.useSessions === 'function' ? props.useSessions : null;
      const useWorkspaces = typeof props.useWorkspaces === 'function' ? props.useWorkspaces : null;
      const openSession = typeof props.openSession === 'function' ? props.openSession : null;
      const expandSidebar = typeof props.expandSidebar === 'function' ? props.expandSidebar : null;

      // Both hooks exist on every root-scoped seat in this Harness build; the
      // null guards only keep a reduced composition rendering the section.
      const snapshot = useSessions === null ? undefined : useSessions(SELECT_ALL);
      const archivedIds = useWorkspaces === null ? undefined : useWorkspaces(SELECT_ARCHIVED);
      const workspacePhase = useWorkspaces === null ? undefined : useWorkspaces(SELECT_PHASE);
      const derived = React.useMemo(
        () => recentRows(snapshot, archivedIds, workspacePhase),
        [snapshot, archivedIds, workspacePhase],
      );

      const [collapsed, setCollapsed] = React.useState(readCollapsed);
      const [now, setNow] = React.useState(() => Date.now());

      // Keep the relative timestamps honest while the section is on screen.
      React.useEffect(() => {
        const timer = window.setInterval(() => setNow(Date.now()), 60000);
        return () => window.clearInterval(timer);
      }, []);

      const expand = () => {
        setCollapsed(false);
        writeCollapsed(false);
        if (!wide && expandSidebar !== null) expandSidebar();
      };

      const toggle = () => {
        const next = !collapsed;
        setCollapsed(next);
        writeCollapsed(next);
      };

      if (!wide) {
        // 56px rail: one icon that expands the column and reveals the section.
        return h(
          'div',
          { className: 'dsh-recent-rail' },
          h('style', { key: 'styles' }, STYLES),
          h(
            'button',
            {
              key: 'rail',
              type: 'button',
              className: 'dsh-recent-rail-btn',
              'aria-label': t('panel.expand'),
              title: t('panel.expand'),
              onClick: expand,
            },
            HISTORY_ICON,
          ),
        );
      }

      const listId = 'dsh-recent-sessions-list';
      const foldClass = collapsed ? 'dsh-recent-fold is-collapsed' : 'dsh-recent-fold';
      const children = [
        h('style', { key: 'styles' }, STYLES),
        h(
          'button',
          {
            key: 'head',
            type: 'button',
            className: 'dsh-recent-head',
            'aria-expanded': !collapsed,
            'aria-controls': listId,
            title: collapsed ? t('panel.expand') : t('panel.collapse'),
            onClick: toggle,
          },
          h('span', { key: 'icon', className: 'dsh-recent-head-icon' }, HISTORY_ICON),
          h('span', { key: 'title', className: 'dsh-recent-title' }, t('panel.title')),
          derived.rows.length > 0 ? h('span', { key: 'count', className: 'dsh-recent-count' }, String(derived.rows.length)) : null,
          h('span', {
            key: 'chevron',
            className: collapsed ? 'dsh-recent-chevron is-collapsed' : 'dsh-recent-chevron',
          }, CHEVRON_ICON),
        ),
      ];

      const body =
        derived.rows.length === 0
          ? [h('div', { key: 'empty', className: 'dsh-recent-empty' }, derived.ready ? t('panel.empty') : t('panel.loading'))]
          : derived.rows.map((row) =>
              h(
                'button',
                {
                  key: row.id,
                  type: 'button',
                  className: 'dsh-recent-row',
                  // Collapsed rows stay mounted for the height transition but
                  // leave the tab order; the fold is also aria-hidden.
                  tabIndex: collapsed ? -1 : undefined,
                  title: row.title === '' ? t('panel.untitled') : row.title,
                  onClick: () => {
                    if (openSession !== null) openSession(row.id);
                  },
                },
                row.running
                  ? h(
                      'span',
                      {
                        key: 'running',
                        className: 'dsh-recent-running',
                        role: 'img',
                        'aria-label': t('state.running'),
                        title: t('state.running'),
                      },
                      RUNNING_BADGE,
                    )
                  : null,
                h(
                  'span',
                  { key: 'label', className: 'dsh-recent-label' },
                  row.title === '' ? row.folder || t('panel.untitled') : row.title,
                ),
                h('span', { key: 'time', className: 'dsh-recent-time' }, formatRelative(t, row.updatedAt, now)),
              ),
            );

      children.push(
        h(
          'div',
          {
            key: 'fold',
            className: foldClass,
            'aria-hidden': collapsed ? 'true' : undefined,
          },
          h(
            'div',
            { key: 'body', className: 'dsh-recent-fold-body' },
            h('div', { key: 'list', id: listId, className: 'dsh-recent-list' }, body),
          ),
        ),
      );

      return h('section', { className: 'dsh-recent-section', 'aria-label': t('panel.list') }, children);
    }

    /**
     * Load the plugin: dictionaries, then the sidebar-foot seat.
     * @param ctx - Client Cordis context.
     */
    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'recent-sessions-panel: dictionaries');

      const openSession = (sessionId) => {
        const navigation = ctx.get('uiWorkspace');
        if (!navigation || typeof navigation.openSession !== 'function') {
          console.error('recent-sessions-panel: uiWorkspace navigation is unavailable');
          return;
        }
        try {
          navigation.openSession(sessionId);
        } catch (error) {
          console.error('recent-sessions-panel: opening the session failed', error);
        }
      };

      const expandSidebar = () => {
        const layout = ctx.get('layout');
        if (!layout || typeof layout.toggleSidebar !== 'function') return;
        try {
          layout.toggleSidebar();
        } catch (error) {
          console.error('recent-sessions-panel: expanding the sidebar failed', error);
        }
      };

      ctx.slots.inject('sidebar.footer.action', () =>
        ctx.slots.register(
          {
            name: 'sidebar.footer.action',
            id: 'recent-sessions-panel',
            order: 10,
            locale: NS,
            inject: () => ({ openSession, expandSidebar }),
          },
          RecentSessionsSection,
        ),
      );
    }

    return {
      inject: ['slots', 'locale'],
      apply,
    };
  },
});
