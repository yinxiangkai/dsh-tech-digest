export const CSS = String.raw`
.dstd-root {
  --dstd-border: var(--dsw-alias-border-l1, rgba(128, 128, 128, 0.22));
  --dstd-border-strong: var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.36));
  --dstd-secondary: color-mix(in srgb, var(--dsw-alias-label-primary, #b7bcc5) 76%, transparent);
  --dstd-muted: color-mix(in srgb, var(--dsw-alias-label-primary, #9a9fa8) 55%, transparent);
  --dstd-accent: var(--dsw-alias-brand-primary, #3f7cf6);
  --dstd-hover: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.12));
  --dstd-card: var(--dsw-alias-bg-layer-2, rgba(128, 128, 128, 0.07));
  --dstd-raised: var(--dsw-alias-bg-overlay, rgba(128, 128, 128, 0.12));
  --dstd-danger: var(--dsw-alias-state-error-primary, #e86a6a);
  --dstd-success: var(--dsw-alias-state-success-primary, #4bb981);
  --dstd-warn: var(--dsw-alias-state-warn-primary, #d8a041);
  --dstd-radius: var(--dsw-radius-md, 10px);
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  height: 100%;
  min-height: 0;
  padding-top: var(--dsh-frame-top-clearance, 0px);
  overflow: hidden;
  background: var(--dsw-alias-bg-layer-1, transparent);
  color: var(--dsw-alias-label-primary, #eceef2);
  font: 14px/1.6 var(--dsw-font-family-body, ui-sans-serif, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif);
}
.dstd-root *, .dstd-root *::before, .dstd-root *::after { box-sizing: border-box; }
.dstd-root :where(button, input, select, textarea) { font: inherit; color: inherit; }
.dstd-root a { color: var(--dstd-accent); text-decoration: none; }
.dstd-root a:hover { text-decoration: underline; }
.dstd-muted { color: var(--dstd-muted); }
.dstd-secondary { color: var(--dstd-secondary); }
.dstd-danger { color: var(--dstd-danger); }
.dstd-push { margin-left: auto; }

/* header */
.dstd-header {
  flex: none;
  display: flex;
  align-items: center;
  gap: 12px;
  height: 54px;
  padding: 0 18px;
  border-bottom: 1px solid var(--dstd-border);
  background: var(--dsw-alias-bg-layer-1, transparent);
}
.dstd-brand { display: flex; align-items: center; gap: 9px; min-width: 0; }
.dstd-brand-mark { color: var(--dstd-accent); display: inline-flex; }
.dstd-brand-text { min-width: 0; }
.dstd-brand-name { font-weight: 650; font-size: 15px; letter-spacing: -0.1px; line-height: 1.25; }
.dstd-brand-sub { color: var(--dstd-muted); font-size: 11.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 340px; }
.dstd-header-actions { display: flex; align-items: center; gap: 8px; }
.dstd-run-state { display: flex; align-items: center; gap: 7px; color: var(--dstd-secondary); font-size: 12px; max-width: 320px; }
.dstd-run-state span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

/* tabs */
.dstd-tabs {
  flex: none;
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 0 12px;
  border-bottom: 1px solid var(--dstd-border);
  overflow-x: auto;
  scrollbar-width: none;
}
.dstd-tabs::-webkit-scrollbar { display: none; }
.dstd-tab {
  appearance: none;
  border: 0;
  background: transparent;
  color: var(--dstd-muted);
  height: 38px;
  padding: 0 11px;
  font-size: 13px;
  border-radius: 7px 7px 0 0;
  border-bottom: 2px solid transparent;
  cursor: pointer;
  white-space: nowrap;
}
.dstd-tab:hover { color: var(--dsw-alias-label-primary, #eceef2); background: var(--dstd-hover); }
.dstd-tab.is-active { color: var(--dsw-alias-label-primary, #eceef2); border-bottom-color: var(--dstd-accent); font-weight: 600; }
.dstd-tab-dot { display: inline-block; width: 6px; height: 6px; border-radius: 50%; background: var(--dstd-accent); vertical-align: 1px; margin-left: 5px; }

/* content */
.dstd-content { flex: 1 1 auto; min-height: 0; overflow-y: auto; }
.dstd-inner { width: 100%; max-width: 1040px; margin: 0 auto; padding: 20px 20px 56px; }
.dstd-inner.is-narrow { max-width: 820px; }

.dstd-banner {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  padding: 10px 12px;
  margin-bottom: 14px;
  border: 1px solid var(--dstd-border);
  border-radius: var(--dstd-radius);
  background: var(--dstd-card);
  font-size: 13px;
  line-height: 1.5;
}
.dstd-banner.is-warn { border-color: color-mix(in srgb, var(--dstd-warn) 45%, var(--dstd-border)); }
.dstd-banner.is-error { border-color: color-mix(in srgb, var(--dstd-danger) 45%, var(--dstd-border)); }
.dstd-banner.is-info { border-color: color-mix(in srgb, var(--dstd-accent) 40%, var(--dstd-border)); }
.dstd-banner-icon { flex: none; margin-top: 2px; }
.dstd-banner-body { min-width: 0; }
.dstd-banner-title { font-weight: 600; margin-bottom: 2px; }
.dstd-banner-actions { margin-left: auto; display: flex; gap: 6px; flex: none; }

/* buttons */
.dstd-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 30px;
  padding: 0 11px;
  border-radius: 8px;
  border: 1px solid var(--dstd-border);
  background: transparent;
  color: inherit;
  font-size: 13px;
  cursor: pointer;
  white-space: nowrap;
  transition: background 120ms ease, border-color 120ms ease, color 120ms ease;
}
.dstd-btn:hover:not(:disabled) { background: var(--dstd-hover); }
.dstd-btn:disabled { opacity: 0.45; cursor: default; }
.dstd-btn.is-active { background: var(--dstd-hover); border-color: var(--dstd-border-strong); }
.dstd-btn-primary { background: var(--dstd-accent); border-color: transparent; color: #fff; }
.dstd-btn-primary:hover:not(:disabled) { background: var(--dstd-accent); filter: brightness(1.08); }
.dstd-btn-danger { color: var(--dstd-danger); }
.dstd-btn-danger:hover:not(:disabled) { background: color-mix(in srgb, var(--dstd-danger) 14%, transparent); }
.dstd-btn-sm { height: 26px; padding: 0 8px; font-size: 12px; border-radius: 7px; }
.dstd-btn-icon { width: 30px; padding: 0; }
.dstd-btn-icon.dstd-btn-sm { width: 26px; }
.dstd-btn-ghost { border-color: transparent; color: var(--dstd-secondary); }
.dstd-btn-ghost:hover:not(:disabled) { color: var(--dsw-alias-label-primary, #eceef2); }

/* inputs */
.dstd-field { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
.dstd-label { font-size: 12px; font-weight: 600; color: var(--dstd-secondary); }
.dstd-hint { font-size: 11.5px; color: var(--dstd-muted); line-height: 1.45; }
.dstd-input, .dstd-select, .dstd-textarea {
  height: 32px;
  padding: 0 10px;
  border-radius: 8px;
  border: 1px solid var(--dstd-border);
  background: var(--dsw-alias-bg-base, transparent);
  color: var(--dsw-alias-label-primary, #eceef2);
  font-size: 13px;
  min-width: 0;
  outline: none;
}
.dstd-textarea { height: auto; min-height: 68px; padding: 8px 10px; resize: vertical; line-height: 1.5; }
.dstd-input:focus, .dstd-select:focus, .dstd-textarea:focus { border-color: var(--dstd-accent); box-shadow: 0 0 0 2px color-mix(in srgb, var(--dstd-accent) 18%, transparent); }
.dstd-input::placeholder { color: var(--dstd-muted); }
.dstd-check { display: inline-flex; align-items: center; gap: 7px; font-size: 13px; cursor: pointer; user-select: none; }
.dstd-check input { accent-color: var(--dstd-accent); width: 15px; height: 15px; }
.dstd-inline { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }

/* badges */
.dstd-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 20px;
  padding: 0 7px;
  border-radius: 999px;
  border: 1px solid var(--dstd-border);
  background: var(--dstd-card);
  color: var(--dstd-secondary);
  font-size: 11px;
  white-space: nowrap;
}
.dstd-badge.is-score { border-color: color-mix(in srgb, var(--dstd-accent) 40%, var(--dstd-border)); color: var(--dstd-accent); font-weight: 650; }
.dstd-badge.is-ok { color: var(--dstd-success); border-color: color-mix(in srgb, var(--dstd-success) 40%, var(--dstd-border)); }
.dstd-badge.is-warn { color: var(--dstd-warn); border-color: color-mix(in srgb, var(--dstd-warn) 40%, var(--dstd-border)); }
.dstd-badge.is-error { color: var(--dstd-danger); border-color: color-mix(in srgb, var(--dstd-danger) 40%, var(--dstd-border)); }
.dstd-tag { display: inline-flex; height: 20px; align-items: center; padding: 0 7px; border-radius: 5px; background: var(--dstd-card); color: var(--dstd-secondary); font-size: 11px; }
.dstd-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--dstd-muted); flex: none; }
.dstd-dot.is-ok { background: var(--dstd-success); }
.dstd-dot.is-error { background: var(--dstd-danger); }
.dstd-dot.is-warn { background: var(--dstd-warn); }

/* section heading */
.dstd-section-head { display: flex; align-items: baseline; gap: 10px; margin: 0 0 12px; }
.dstd-section-title { font-size: 15px; font-weight: 650; letter-spacing: -0.1px; }
.dstd-section-sub { color: var(--dstd-muted); font-size: 12px; }
.dstd-section-tools { margin-left: auto; display: flex; gap: 8px; align-items: center; }

/* digest */
.dstd-digest-head { display: flex; align-items: flex-start; gap: 14px; margin-bottom: 16px; flex-wrap: wrap; }
.dstd-digest-date { font-size: 20px; font-weight: 700; letter-spacing: -0.3px; line-height: 1.3; }
.dstd-digest-meta { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; color: var(--dstd-muted); font-size: 12px; margin-top: 5px; }
.dstd-digest-actions { margin-left: auto; display: flex; gap: 8px; align-items: center; }

.dstd-item {
  border: 1px solid var(--dstd-border);
  border-radius: 12px;
  background: var(--dstd-card);
  padding: 14px 16px;
  margin-bottom: 12px;
}
.dstd-item-top { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 6px; }
.dstd-item-title { font-size: 15.5px; font-weight: 650; line-height: 1.45; margin: 0; letter-spacing: -0.1px; }
.dstd-item-title a { color: inherit; }
.dstd-item-title a:hover { color: var(--dstd-accent); text-decoration: none; }
.dstd-item-meta { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; color: var(--dstd-muted); font-size: 11.5px; margin: 3px 0 9px; }
.dstd-item-summary { margin: 0 0 9px; line-height: 1.65; color: var(--dsw-alias-label-primary, #eceef2); }
.dstd-points { margin: 0 0 9px; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 3px; }
.dstd-points li { position: relative; padding-left: 14px; font-size: 13px; line-height: 1.55; color: var(--dstd-secondary); }
.dstd-points li::before { content: ''; position: absolute; left: 2px; top: 0.62em; width: 4px; height: 4px; border-radius: 50%; background: var(--dstd-accent); opacity: 0.8; }
.dstd-why { margin: 0 0 10px; padding: 7px 10px; border-left: 2px solid color-mix(in srgb, var(--dstd-accent) 55%, transparent); background: color-mix(in srgb, var(--dstd-accent) 7%, transparent); border-radius: 0 6px 6px 0; font-size: 12.5px; color: var(--dstd-secondary); line-height: 1.55; }
.dstd-item-foot { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.dstd-item-tags { display: flex; gap: 5px; flex-wrap: wrap; }
.dstd-item-actions { margin-left: auto; display: flex; gap: 6px; align-items: center; }
.dstd-saved-note { font-size: 11.5px; color: var(--dstd-success); display: inline-flex; align-items: center; gap: 5px; max-width: 100%; }
.dstd-saved-note span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 360px; }

/* empty */
.dstd-empty { display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 70px 20px; gap: 10px; color: var(--dstd-muted); }
.dstd-empty-icon { color: color-mix(in srgb, var(--dstd-accent) 70%, var(--dstd-muted)); margin-bottom: 4px; }
.dstd-empty-title { font-size: 15px; font-weight: 600; color: var(--dstd-secondary); }
.dstd-empty-text { font-size: 13px; max-width: 460px; line-height: 1.6; }

/* rows (history / saved) */
.dstd-row { display: flex; align-items: center; gap: 12px; padding: 11px 14px; border: 1px solid var(--dstd-border); border-radius: 10px; background: var(--dstd-card); margin-bottom: 8px; }
.dstd-row:hover { border-color: var(--dstd-border-strong); }
.dstd-row-main { min-width: 0; flex: 1 1 auto; }
.dstd-row-title { font-weight: 600; font-size: 13.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dstd-row-sub { color: var(--dstd-muted); font-size: 11.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-top: 1px; }
.dstd-row-actions { display: flex; gap: 6px; align-items: center; flex: none; }
.dstd-row.is-button { width: 100%; text-align: left; cursor: pointer; color: inherit; }
.dstd-row.is-button:hover { background: var(--dstd-raised); }

/* sources */
.dstd-src-row { display: grid; grid-template-columns: 24px minmax(150px, 1.1fr) minmax(180px, 1.6fr) 92px 74px auto; gap: 10px; align-items: center; padding: 9px 12px; border: 1px solid var(--dstd-border); border-radius: 10px; margin-bottom: 8px; background: var(--dstd-card); }
.dstd-src-name { display: flex; align-items: center; gap: 7px; min-width: 0; font-size: 13px; font-weight: 600; }
.dstd-src-name span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dstd-src-url { color: var(--dstd-muted); font-size: 11.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dstd-src-health { display: flex; align-items: center; gap: 6px; font-size: 11.5px; color: var(--dstd-muted); }
.dstd-weight { width: 92px; text-align: center; }
.dstd-type-pill { font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.04em; color: var(--dstd-muted); border: 1px solid var(--dstd-border); border-radius: 4px; padding: 1px 5px; white-space: nowrap; }

/* topics */
.dstd-topic-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 10px; }
.dstd-topic { border: 1px solid var(--dstd-border); border-radius: 10px; background: var(--dstd-card); padding: 12px; display: flex; flex-direction: column; gap: 8px; }
.dstd-topic-head { display: flex; align-items: center; gap: 8px; }
.dstd-topic-name { font-weight: 600; font-size: 13.5px; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dstd-topic-foot { display: flex; align-items: center; gap: 6px; }
.dstd-weight-select { height: 27px; width: 74px; padding: 0 6px; font-size: 12px; }

/* settings */
.dstd-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 14px; }
.dstd-panel { border: 1px solid var(--dstd-border); border-radius: 12px; background: var(--dstd-card); padding: 16px; }
.dstd-panel-title { font-size: 13.5px; font-weight: 650; margin: 0 0 3px; }
.dstd-panel-desc { font-size: 11.5px; color: var(--dstd-muted); margin: 0 0 12px; line-height: 1.5; }
.dstd-kv { display: grid; grid-template-columns: 96px minmax(0, 1fr); gap: 6px 10px; font-size: 12.5px; }
.dstd-kv dt { color: var(--dstd-muted); }
.dstd-kv dd { margin: 0; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dstd-weekdays { display: flex; gap: 5px; flex-wrap: wrap; }

/* progress */
.dstd-spinner { width: 13px; height: 13px; border-radius: 50%; border: 2px solid color-mix(in srgb, var(--dstd-accent) 30%, transparent); border-top-color: var(--dstd-accent); animation: dstd-spin 0.8s linear infinite; flex: none; }
@keyframes dstd-spin { to { transform: rotate(360deg); } }
.dstd-progress { display: flex; align-items: center; gap: 8px; font-size: 12px; color: var(--dstd-secondary); }

/* modal */
.dstd-modal-backdrop { position: fixed; inset: 0; z-index: 1200; background: rgba(0, 0, 0, 0.42); display: flex; align-items: center; justify-content: center; padding: 20px; }
.dstd-modal { width: min(560px, 100%); max-height: min(82vh, 720px); display: flex; flex-direction: column; background: var(--dsw-alias-bg-overlay, var(--dsw-alias-bg-layer-1, #202124)); border: 1px solid var(--dstd-border-strong); border-radius: 14px; box-shadow: 0 18px 60px rgba(0, 0, 0, 0.4); overflow: hidden; }
.dstd-modal-head { display: flex; align-items: center; gap: 10px; padding: 14px 16px; border-bottom: 1px solid var(--dstd-border); }
.dstd-modal-title { font-size: 14px; font-weight: 650; }
.dstd-modal-body { padding: 16px; overflow-y: auto; display: flex; flex-direction: column; gap: 13px; }
.dstd-modal-foot { padding: 12px 16px; border-top: 1px solid var(--dstd-border); display: flex; align-items: center; gap: 8px; }
.dstd-modal-close { margin-left: auto; }

/* toast */
.dstd-toast { position: fixed; left: 50%; bottom: 30px; transform: translateX(-50%); z-index: 1300; background: var(--dsw-alias-bg-overlay, #2a2c30); color: var(--dsw-alias-label-primary, #eceef2); border: 1px solid var(--dstd-border-strong); border-radius: 10px; padding: 9px 14px; font-size: 13px; box-shadow: 0 10px 40px rgba(0, 0, 0, 0.35); max-width: min(560px, 90vw); }

.dstd-code { font-family: var(--dsw-font-family-mono, ui-monospace, SFMono-Regular, Menlo, monospace); font-size: 12px; }
.dstd-chevron.is-open { transform: rotate(180deg); }

@media (max-width: 760px) {
  .dstd-brand-sub { display: none; }
  .dstd-inner { padding: 14px 12px 48px; }
  .dstd-src-row { grid-template-columns: 24px minmax(120px, 1fr) auto; }
  .dstd-src-url, .dstd-src-health, .dstd-weight { display: none; }
  .dstd-item-actions { margin-left: 0; width: 100%; }
  .dstd-item-foot { align-items: flex-start; }
  .dstd-digest-actions { margin-left: 0; }
  .dstd-grid { grid-template-columns: 1fr; }
}
`
