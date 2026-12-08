const DASHBOARD_STYLE = String.raw`
  :host {
    all: initial;
    position: fixed;
    inset: 0;
    z-index: 2147483600;
    font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
    color: #f4f1ea;
    -webkit-font-smoothing: antialiased;
  }
  *, *::before, *::after { box-sizing: border-box; }
  button, input, select, textarea { font: inherit; color: inherit; }
  button { cursor: pointer; }
  button:focus-visible, input:focus-visible, select:focus-visible, textarea:focus-visible {
    outline: 2px solid #d4af6a;
    outline-offset: 2px;
  }

  .backdrop {
    position: fixed;
    inset: 0;
    background: rgba(6, 8, 12, 0.72);
    backdrop-filter: blur(6px);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
  }

  .dialog {
    width: min(960px, 100%);
    height: min(680px, calc(100vh - 32px));
    background: #0d0f13;
    border: 1px solid rgba(255, 255, 255, 0.11);
    border-radius: 14px;
    box-shadow: 0 28px 80px rgba(0, 0, 0, 0.75), 0 0 0 1px rgba(212, 175, 106, 0.08);
    display: grid;
    grid-template-columns: 230px 1fr;
    grid-template-rows: 1fr auto;
    overflow: hidden;
  }

  .sidebar {
    grid-row: 1 / 3;
    background: #11141a;
    border-right: 1px solid rgba(255, 255, 255, 0.08);
    display: flex;
    flex-direction: column;
    padding: 16px 12px;
    gap: 14px;
    overflow-y: auto;
  }

  .brand {
    position: relative;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 8px 12px;
    border-radius: 11px;
    overflow: hidden;
    border: 1px solid rgba(212, 175, 106, 0.22);
    background: #14171f;
  }
  .brand-hero-bg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    opacity: 0.34;
    pointer-events: none;
    mask-image: linear-gradient(180deg, rgba(0, 0, 0, 0.9), rgba(0, 0, 0, 0.15));
  }
  .brand-seal {
    position: relative;
    width: 36px;
    height: 36px;
    border-radius: 50%;
    background: linear-gradient(135deg, #2a2419, #17140f);
    border: 1px solid rgba(212, 175, 106, 0.5);
    display: grid;
    place-items: center;
    color: #d4af6a;
    font-weight: 800;
    font-size: 14px;
    flex-shrink: 0;
    overflow: hidden;
  }
  .brand-seal img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .brand-text { position: relative; min-width: 0; }
  .brand-name { font-size: 13px; font-weight: 700; letter-spacing: -0.01em; color: #f7f3ea; }
  .brand-meta { font-size: 11px; color: #b6bfd0; margin-top: 1px; }

  .char-pill {
    background: #171b23;
    border: 1px solid rgba(255, 255, 255, 0.07);
    border-radius: 10px;
    padding: 10px;
  }
  .char-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
  .char-name { font-size: 12px; font-weight: 700; color: #f4f1ea; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .badge {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: 10px;
    font-weight: 700;
    padding: 2px 7px;
    border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.12);
    background: rgba(255, 255, 255, 0.05);
    color: #cbd5e1;
    white-space: nowrap;
  }
  .badge.on { color: #34d399; border-color: rgba(52, 211, 153, 0.35); background: rgba(52, 211, 153, 0.12); }
  .badge.warn { color: #fbbf24; border-color: rgba(251, 191, 36, 0.35); background: rgba(251, 191, 36, 0.12); }
  .badge.gold { color: #e5c486; border-color: rgba(212, 175, 106, 0.35); background: rgba(212, 175, 106, 0.12); }
  .char-sub { font-size: 11px; color: #94a0b2; margin-top: 4px; }

  .nav { display: flex; flex-direction: column; gap: 4px; }
  .nav-btn {
    display: flex;
    align-items: center;
    gap: 9px;
    width: 100%;
    text-align: left;
    padding: 9px 10px;
    border-radius: 8px;
    border: 1px solid transparent;
    background: transparent;
    color: #9aa5b5;
    font-size: 12.5px;
    font-weight: 600;
    transition: background 0.12s, color 0.12s, border-color 0.12s;
  }
  .nav-btn:hover { background: rgba(255, 255, 255, 0.04); color: #f4f1ea; }
  .nav-btn.active {
    background: rgba(212, 175, 106, 0.13);
    border-color: rgba(212, 175, 106, 0.32);
    color: #f3d9a7;
  }
  .nav-ico { width: 18px; height: 18px; flex: 0 0 18px; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
  .welcome { position: relative; overflow: hidden; min-height: 126px; margin-bottom: 14px; border: 1px solid rgba(212,175,106,.28); border-radius: 12px; background: #211715; display: flex; align-items: center; }
  .welcome-art { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: center; }
  .welcome::after { content: ''; position: absolute; inset: 0; background: linear-gradient(90deg, rgba(13,11,12,.94), rgba(13,11,12,.48) 66%, rgba(13,11,12,.2)); }
  .welcome-copy { position: relative; z-index: 1; padding: 18px; max-width: 75%; }
  .welcome-eyebrow { color: #e6c27b; font-size: 10px; font-weight: 800; letter-spacing: .12em; }
  .welcome-title { color: #fff8e9; margin-top: 6px; font-size: 18px; font-weight: 750; line-height: 1.2; }
  .welcome-sub { color: #ddd4c6; margin-top: 5px; font-size: 12px; line-height: 1.4; }

  .sidebar-foot {
    margin-top: auto;
    padding-top: 10px;
    border-top: 1px solid rgba(255, 255, 255, 0.07);
    font-size: 10.5px;
    color: #7c8798;
    line-height: 1.45;
  }

  .main {
    display: flex;
    flex-direction: column;
    overflow: hidden;
    background: #0d0f13;
  }

  .main-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 15px 20px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    background: rgba(17, 20, 26, 0.6);
  }
  .main-title { font-size: 15px; font-weight: 700; color: #f7f3ea; letter-spacing: -0.01em; }
  .main-desc { font-size: 12px; color: #94a0b2; margin-top: 2px; }
  .close-btn {
    width: 30px;
    height: 30px;
    border-radius: 8px;
    border: 1px solid rgba(255, 255, 255, 0.1);
    background: rgba(255, 255, 255, 0.04);
    color: #cbd5e1;
    display: grid;
    place-items: center;
    font-size: 16px;
  }
  .close-btn:hover { background: rgba(255, 255, 255, 0.09); color: #fff; }

  .scroll {
    flex: 1;
    overflow-y: auto;
    padding: 18px 20px 24px;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .kpi-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 10px;
  }
  .kpi {
    background: #14171e;
    border: 1px solid rgba(255, 255, 255, 0.08);
    border-radius: 10px;
    padding: 11px 12px;
  }
  .kpi-label { font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.07em; color: #8c97a8; font-weight: 700; }
  .kpi-val { font-size: 16px; font-weight: 750; color: #f7f3ea; margin-top: 4px; }
  .kpi-sub { font-size: 11px; color: #9aa5b5; margin-top: 2px; }

  .card {
    background: #14171e;
    border: 1px solid rgba(255, 255, 255, 0.08);
    border-radius: 11px;
    padding: 14px 15px;
    display: flex;
    flex-direction: column;
    gap: 11px;
  }
  .card-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }
  .card-title { font-size: 13px; font-weight: 700; color: #f4f1ea; }
  .card-sub { font-size: 11.5px; color: #8f99a8; margin-top: 2px; }

  .switch-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 8px 0;
  }
  .switch-row + .switch-row { border-top: 1px solid rgba(255, 255, 255, 0.06); }
  .module-icon { display: grid; place-items: center; flex: 0 0 34px; width: 34px; height: 34px; color: #e0bc79; background: rgba(212,175,106,.09); border: 1px solid rgba(212,175,106,.16); border-radius: 10px; }
  .switch-text { flex: 1; min-width: 0; }
  .switch-text b { display: block; font-size: 12.5px; font-weight: 600; color: #f3efe6; }
  .switch-text small { display: block; font-size: 11px; color: #8e98a8; line-height: 1.4; margin-top: 2px; }

  .switch {
    position: relative;
    width: 38px;
    height: 22px;
    flex-shrink: 0;
  }
  .switch input { opacity: 0; width: 0; height: 0; position: absolute; }
  .switch input:focus-visible + .slider { outline: 2px solid #e8c682; outline-offset: 3px; }
  .slider {
    position: absolute;
    inset: 0;
    border-radius: 999px;
    background: #252a34;
    border: 1px solid rgba(255, 255, 255, 0.12);
    transition: background 0.15s, border-color 0.15s;
    cursor: pointer;
  }
  .slider::before {
    content: "";
    position: absolute;
    width: 16px;
    height: 16px;
    left: 2px;
    top: 2px;
    border-radius: 50%;
    background: #cbd5e1;
    transition: transform 0.15s, background 0.15s;
  }
  .switch input:checked + .slider {
    background: #c89b54;
    border-color: #d9b272;
  }
  .switch input:checked + .slider::before {
    transform: translateX(16px);
    background: #14100a;
  }

  .field-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }
  .field { display: flex; flex-direction: column; gap: 5px; }
  .field label { font-size: 11.5px; font-weight: 600; color: #cbd5e1; }
  .input, .select, .textarea {
    width: 100%;
    background: #0d1015;
    border: 1px solid rgba(255, 255, 255, 0.13);
    border-radius: 8px;
    padding: 8px 10px;
    font-size: 12.5px;
    color: #f4f1ea;
  }
  .textarea { min-height: 78px; resize: vertical; line-height: 1.45; }
  .inline-row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }

  .gallery {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 9px;
  }
  .dungeon-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 9px;
  }
  .pick-card {
    text-align: left;
    background: #0f1218;
    border: 1px solid rgba(255, 255, 255, 0.09);
    border-radius: 10px;
    padding: 8px;
    display: flex;
    flex-direction: column;
    gap: 6px;
    transition: border-color 0.12s, background 0.12s;
  }
  .pick-card:hover { border-color: rgba(212, 175, 106, 0.45); background: #161a22; }
  .pick-card.selected {
    border-color: #d4af6a;
    background: rgba(212, 175, 106, 0.12);
    box-shadow: inset 0 0 0 1px rgba(212, 175, 106, 0.35);
  }
  .thumb-wrap {
    position: relative;
    width: 100%;
    aspect-ratio: 4 / 3;
    border-radius: 7px;
    overflow: hidden;
    background: #1b2029;
  }
  .thumb-wrap img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
  .thumb-pos {
    position: absolute;
    top: 5px;
    left: 5px;
    font-size: 10px;
    font-weight: 800;
    background: rgba(10, 12, 16, 0.84);
    color: #f3d9a7;
    padding: 2px 6px;
    border-radius: 999px;
    border: 1px solid rgba(212, 175, 106, 0.35);
  }
  .thumb-boss {
    position: absolute;
    top: 5px;
    right: 5px;
    font-size: 9.5px;
    font-weight: 800;
    background: rgba(154, 73, 56, 0.92);
    color: #fff3eb;
    padding: 2px 6px;
    border-radius: 999px;
  }
  .pick-title { font-size: 12px; font-weight: 700; color: #f4f1ea; line-height: 1.25; }
  .pick-meta { font-size: 10.5px; color: #8f9aa9; }

  .d-card {
    flex-direction: row;
    align-items: center;
    gap: 10px;
  }
  .d-thumb {
    width: 56px;
    height: 56px;
    border-radius: 8px;
    overflow: hidden;
    background: #1b2029;
    flex-shrink: 0;
  }
  .d-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }

  .btn {
    border: 1px solid rgba(255, 255, 255, 0.13);
    background: rgba(255, 255, 255, 0.05);
    color: #e9e4d9;
    border-radius: 8px;
    padding: 8px 12px;
    font-size: 12px;
    font-weight: 650;
    transition: filter 0.12s, background 0.12s;
  }
  .btn:hover { background: rgba(255, 255, 255, 0.09); }
  .btn.primary {
    background: #cfa761;
    border-color: #d9b676;
    color: #17120c;
  }
  .btn.primary:hover { filter: brightness(1.06); }
  .btn.danger {
    border-color: rgba(239, 68, 68, 0.35);
    color: #fca5a5;
    background: rgba(239, 68, 68, 0.08);
  }

  .alert {
    padding: 9px 12px;
    border-radius: 9px;
    font-size: 12px;
    line-height: 1.4;
    border: 1px solid rgba(251, 191, 36, 0.35);
    background: rgba(251, 191, 36, 0.1);
    color: #fde68a;
  }
  .alert.error {
    border-color: rgba(248, 113, 113, 0.45);
    background: rgba(239, 68, 68, 0.12);
    color: #fecaca;
  }
  .alert.ok {
    border-color: rgba(52, 211, 153, 0.4);
    background: rgba(16, 185, 129, 0.12);
    color: #a7f3d0;
  }

  .footer {
    grid-column: 2;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 12px 20px;
    border-top: 1px solid rgba(255, 255, 255, 0.08);
    background: #11141a;
  }
  .footer-note { font-size: 11.5px; color: #94a0b2; display: flex; align-items: center; gap: 8px; }
  .footer-actions { display: flex; gap: 8px; }
  .muted { font-size: 11.5px; color: #8f99a8; line-height: 1.45; }

  .cd-strip { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
  .cd-pill { background: #0f1218; border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 8px; padding: 8px 10px; }
  .cd-pill small { display: block; font-size: 10px; text-transform: uppercase; letter-spacing: 0.06em; color: #8f99a8; }
  .cd-pill b { display: block; font-size: 12px; color: #f4f1ea; margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

  .log-list { display: flex; flex-direction: column; gap: 5px; }
  .log-row { display: grid; grid-template-columns: 46px 1fr; gap: 8px; font-size: 11.5px; padding: 6px 8px; border-radius: 7px; background: #0f1218; border: 1px solid rgba(255, 255, 255, 0.05); }
  .log-time { color: #b89860; font-family: ui-monospace, monospace; font-size: 11px; }
  .log-msg { color: #dce2ec; }

  .event-card { background: #0f1218; border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 9px; padding: 10px 12px; display: flex; flex-direction: column; gap: 6px; }
  .event-card.live { border-color: rgba(52, 211, 153, 0.4); background: rgba(16, 185, 129, 0.07); }
  .event-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; }
  .event-dates { font-size: 11.5px; font-weight: 700; color: #f3d9a7; }
  .event-bonuses { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 3px; font-size: 12px; color: #dce2ec; }
  .link-list { display: flex; flex-direction: column; gap: 6px; }
  .link-item { display: flex; justify-content: space-between; gap: 10px; padding: 7px 10px; border-radius: 8px; background: #0f1218; border: 1px solid rgba(255, 255, 255, 0.07); color: #e2e8f0; text-decoration: none; font-size: 12px; }
  .link-item:hover { border-color: rgba(212, 175, 106, 0.45); color: #f3d9a7; }

  .rival-row { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 8px 10px; border-radius: 8px; background: #0f1218; border: 1px solid rgba(255, 255, 255, 0.07); }
  .rival-name { font-size: 12.5px; font-weight: 700; color: #f4f1ea; }
  .rival-meta { font-size: 11px; color: #8f99a8; margin-top: 2px; }
  .rival-stats { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }

  @media (max-width: 780px) {
    .dialog { grid-template-columns: 1fr; grid-template-rows: auto 1fr auto; height: calc(100vh - 20px); }
    .sidebar { grid-row: auto; border-right: 0; border-bottom: 1px solid rgba(255, 255, 255, 0.08); padding: 10px 12px; }
    .nav { flex-direction: row; flex-wrap: nowrap; overflow-x: auto; padding-bottom: 4px; }
    .nav-btn { width: auto; min-height: 40px; flex: 0 0 auto; padding: 7px 10px; white-space: nowrap; }
    .sidebar-foot { display: none; }
    .char-pill { padding: 7px 10px; }
    .welcome { min-height: 110px; }
    .welcome-copy { max-width: 85%; padding: 14px; }
    .footer { grid-column: 1; }
    .kpi-grid, .cd-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .gallery { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .dungeon-grid, .field-grid { grid-template-columns: 1fr; }
  }
  .nav-art { display:block; width:27px; height:27px; flex-basis:27px; background-size:400% 200%; background-repeat:no-repeat; border-radius:7px; }
  .module-art { background-size:400% 200%; background-repeat:no-repeat; flex-basis:42px; width:42px; height:42px; }
  .mode-groups { display:flex; flex-wrap:wrap; gap:8px; }
  .mode-group { border:1px solid #ffffff24; background:#141514; color:#deded8; border-radius:999px; padding:7px 12px; font-size:12px; }
  .mode-group:hover { background:#30312f; }
  .mode-group.active { background:#e2c287; color:#211b12; border-color:#e2c287; }
  /* Interfaz serena y jerarquía clara, con acentos cálidos. */
  .dialog { background:#151615; border-radius:20px; border-color:#ffffff20; box-shadow:0 30px 90px #000b; }
  .sidebar { background:#171817; border-color:#ffffff12; padding:18px 14px; }
  .brand { background:#20211f; border-color:#ffffff12; border-radius:14px; }
  .brand-hero-bg { opacity:.2; }
  .char-pill, .kpi, .card { background:#20211f; border-color:#ffffff12; border-radius:14px; }
  .nav-btn { border-radius:10px; min-height:40px; color:#bdbfb9; }
  .nav-btn.active { color:#f2ede1; background:#ffffff12; border-color:#ffffff12; }
  .main { background:#151615; }
  .main-head { background:#151615; padding:18px 22px; }
  .main-title { font-size:17px; letter-spacing:-.025em; }
  .scroll { padding:20px 22px 26px; }
  .welcome { min-height:155px; border-radius:16px; border-color:#ffffff18; background:#191816; }
  .welcome::after { background:linear-gradient(90deg,#121210f5 0%,#121210c7 42%,#12121012 100%); }
  .welcome-copy { max-width:65%; padding:22px; }
  .welcome-title { font-size:21px; letter-spacing:-.03em; }
  .kpi { padding:14px; }.kpi-val { font-size:18px; }
  .card { padding:16px; }.switch-row { padding:10px 0; }
  @media(max-width:640px) { .scroll { padding:14px; }.main-head { padding:14px; }.welcome { min-height:130px; }.welcome-copy { max-width:75%; padding:16px; }.welcome-title { font-size:18px; } }
`;
